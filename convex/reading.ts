import { v } from "convex/values";
import { query } from "./_generated/server";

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
    // Uses the variety algorithm: group sections by videoStyle, then
    // round-robin across all enabled videos for that style (interleaved
    // across prompts for maximum variety).
    const videoMap: Record<string, string> = {};

    // Cache of flat video URL lists per style string
    const styleUrlCache = new Map<string, string[]>();

    // Helper: build interleaved URL list for a videoStyle string
    async function getStyleUrls(videoStyle: string): Promise<string[]> {
      if (styleUrlCache.has(videoStyle)) return styleUrlCache.get(videoStyle)!;

      const [cat, sty] = videoStyle.includes("/")
        ? videoStyle.split("/", 2)
        : ["", videoStyle];

      let urls: string[] = [];

      if (cat) {
        // Try the new videoStyles table first
        const styleRecord = await ctx.db
          .query("videoStyles")
          .withIndex("by_category_slug", (q) =>
            q.eq("category", cat).eq("slug", sty),
          )
          .first();

        if (styleRecord) {
          // Load all prompts for this style
          const prompts = await ctx.db
            .query("videoPrompts")
            .withIndex("by_style", (q) => q.eq("styleId", styleRecord._id))
            .collect();

          // For each prompt, load enabled videos
          const videosByPrompt: string[][] = [];
          for (const prompt of prompts) {
            const promptVideos = await ctx.db
              .query("videos")
              .withIndex("by_prompt", (q) => q.eq("promptId", prompt._id))
              .collect();
            const enabled = promptVideos
              .filter((vid) => vid.disabled !== true)
              .map((vid) => vid.url);
            if (enabled.length > 0) videosByPrompt.push(enabled);
          }

          // Interleave: prompt0-vid0, prompt1-vid0, prompt2-vid0, prompt0-vid1, ...
          if (videosByPrompt.length > 0) {
            const maxLen = Math.max(...videosByPrompt.map((vids) => vids.length));
            for (let i = 0; i < maxLen; i++) {
              for (const promptVids of videosByPrompt) {
                if (i < promptVids.length) {
                  urls.push(promptVids[i]);
                }
              }
            }
          }
        }

        // Fallback: old by_style index on videos table
        if (urls.length === 0) {
          const styleVideos = await ctx.db
            .query("videos")
            .withIndex("by_style", (q) => q.eq("category", cat).eq("style", sty))
            .collect();
          urls = styleVideos
            .filter((vid) => vid.disabled !== true)
            .map((vid) => vid.url);
        }
      }

      styleUrlCache.set(videoStyle, urls);
      return urls;
    }

    // Group sections by videoStyle
    const styleGroups = new Map<string, typeof sections>();
    const noStyleSections: typeof sections = [];

    for (const section of sections) {
      if (section.videoStyle) {
        const group = styleGroups.get(section.videoStyle) ?? [];
        group.push(section);
        styleGroups.set(section.videoStyle, group);
      } else {
        noStyleSections.push(section);
      }
    }

    // For each style group: round-robin sections across the flat video list
    for (const [videoStyle, group] of styleGroups) {
      const urls = await getStyleUrls(videoStyle);
      if (urls.length > 0) {
        for (let i = 0; i < group.length; i++) {
          videoMap[group[i].sectionKey] = urls[i % urls.length];
        }
      }
    }

    // Sections without videoStyle: round-robin across ALL enabled videos
    if (noStyleSections.length > 0) {
      const allVideos = await ctx.db.query("videos").collect();
      const allUrls = allVideos
        .filter((vid) => vid.disabled !== true)
        .map((vid) => vid.url)
        .sort(); // Sort by URL for stability
      if (allUrls.length > 0) {
        for (let i = 0; i < noStyleSections.length; i++) {
          videoMap[noStyleSections[i].sectionKey] = allUrls[i % allUrls.length];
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
