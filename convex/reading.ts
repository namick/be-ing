import { v } from "convex/values";
import { query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";

export const getChapterReading = query({
  args: { bookSlug: v.string(), chapterSlug: v.string() },
  handler: async (ctx, args) => {
    // 1. Look up the book by slug
    const book = await ctx.db
      .query("books")
      .withIndex("by_slug", (q) => q.eq("slug", args.bookSlug))
      .first();
    if (!book) return null;

    // 2. Look up the chapter by book ID + slug
    const chapter = await ctx.db
      .query("chapters")
      .withIndex("by_book_slug", (q) =>
        q.eq("bookId", book._id).eq("slug", args.chapterSlug),
      )
      .first();
    if (!chapter) return null;

    // 3. Get all sections for the chapter, ordered
    const sections = await ctx.db
      .query("sections")
      .withIndex("by_chapter_order", (q) => q.eq("chapterId", chapter._id))
      .collect();

    // 4. For each section, get all definition occurrences and their definitions
    const content: Record<
      string,
      {
        type: "text" | "image" | "video" | "interactive";
        title: string;
        description: string;
        globalDescription?: string;
        bookDescription?: string;
        inContext?: string;
        src?: string;
        sepUrl?: string;
      }
    > = {};

    for (const section of sections) {
      // Add section itself to content map
      content[section.sectionKey] = {
        type: "text",
        title: section.title ?? "",
        description: section.description ?? "",
      };

      // Get definition occurrences for this section
      const occurrences = await ctx.db
        .query("definitionOccurrences")
        .withIndex("by_section", (q) => q.eq("sectionId", section._id))
        .collect();

      for (const occurrence of occurrences) {
        const definition = await ctx.db.get(occurrence.definitionId);
        if (!definition) continue;

        // Look up book-level definition if one exists
        const bookDef = await ctx.db
          .query("bookDefinitions")
          .withIndex("by_definition_book", (q) =>
            q.eq("definitionId", definition._id).eq("bookId", book._id),
          )
          .first();

        content[occurrence.anchorId] = {
          type: definition.type === "image" ? "image" : "text",
          title: definition.term,
          description: bookDef?.description ?? definition.description,
          globalDescription: definition.description,
          bookDescription: bookDef?.description,
          inContext: occurrence.inContext,
          src: definition.imageSrc,
          sepUrl: definition.sepUrl,
        };
      }
    }

    // 5. Build videoMap: section sectionKey -> video URL
    // Sections reference a style (e.g. "metaphysics/ground-of-being"),
    // and we pick a random video from that style for each section.
    const videoMap: Record<string, string> = {};
    const styleCache = new Map<string, string[]>();

    for (const section of sections) {
      if (section.videoStyle) {
        const [cat, sty] = section.videoStyle.includes("/")
          ? section.videoStyle.split("/", 2)
          : ["", section.videoStyle];

        const cacheKey = section.videoStyle;
        if (!styleCache.has(cacheKey)) {
          const styleVideos = cat
            ? await ctx.db
                .query("videos")
                .withIndex("by_style", (q) => q.eq("category", cat).eq("style", sty))
                .collect()
            : [];
          styleCache.set(cacheKey, styleVideos.map((v) => v.url));
        }

        const urls = styleCache.get(cacheKey)!;
        if (urls.length > 0) {
          // Deterministic pick based on sectionKey hash
          let hash = 0;
          for (let i = 0; i < section.sectionKey.length; i++) {
            hash = hash * 31 + section.sectionKey.charCodeAt(i);
          }
          videoMap[section.sectionKey] = urls[Math.abs(hash) % urls.length];
        }
      }
    }

    // Fallback: for sections with no videoStyle, pick a random video deterministically
    const sectionsNeedingFallback = sections.filter(
      (s) => !videoMap[s.sectionKey],
    );
    if (sectionsNeedingFallback.length > 0) {
      const allVideos = await ctx.db.query("videos").collect();
      if (allVideos.length > 0) {
        const allUrls = allVideos.map((v) => v.url);
        for (const section of sectionsNeedingFallback) {
          let hash = 0;
          for (let i = 0; i < section.sectionKey.length; i++) {
            hash = hash * 31 + section.sectionKey.charCodeAt(i);
          }
          videoMap[section.sectionKey] = allUrls[Math.abs(hash) % allUrls.length];
        }
      }
    }

    // 6. Get all chapters for this book (for chapter nav)
    const allChapters = await ctx.db
      .query("chapters")
      .withIndex("by_book_order", (q) => q.eq("bookId", book._id))
      .collect();

    const chapterList = allChapters.map((ch) => ({
      key: ch.slug,
      title: ch.title,
      hasContent: ch.status === "published",
    }));

    // 7. Build sections array in the format ReadingPane expects (Section type: { id, text })
    const sectionList = sections.map((s) => ({
      id: s.sectionKey,
      text: s.markdownContent,
    }));

    // 8. Build sectionIds map: sectionKey -> Convex section _id
    const sectionIds: Record<string, string> = {};
    for (const s of sections) {
      sectionIds[s.sectionKey] = s._id;
    }

    return {
      book,
      chapter,
      sections: sectionList,
      content,
      videoMap,
      chapters: chapterList,
      currentChapter: chapter.slug,
      sectionIds,
    };
  },
});
