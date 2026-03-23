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

        content[occurrence.anchorId] = {
          type: definition.type === "image" ? "image" : "text",
          title: definition.term,
          description: definition.description,
          globalDescription: definition.description,
          inContext: occurrence.inContext,
          src: definition.imageSrc,
          sepUrl: definition.sepUrl,
        };
      }
    }

    // 5. Build videoMap: section sectionKey -> video URL
    //
    // Rules:
    // - Never assign the same video URL twice within a chapter
    // - For sections with a videoStyle, pick from that style first
    // - For sections without a videoStyle (or when the style is exhausted),
    //   pick from any unused video, preferring styles not yet used
    // - All selection is deterministic via hash of sectionKey, but results
    //   may change when videos are added or the algorithm is updated
    const videoMap: Record<string, string> = {};

    // Deterministic hash for a string -> unsigned 32-bit integer
    function hash(str: string): number {
      let h = 0x811c9dc5; // FNV offset basis
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 0x01000193); // FNV prime
      }
      return h >>> 0;
    }

    // Deterministic pick: hash selects an index, then we use that to pick
    // from a shuffled-by-hash ordering so it feels random but is stable
    function hashPick<T>(items: T[], seed: string): T {
      return items[hash(seed) % items.length];
    }

    // Load all enabled videos grouped by style string (category/slug)
    // Each entry: { url, style }
    type VideoEntry = { url: string; style: string };
    const allVideoEntries: VideoEntry[] = [];
    const videosByStyle = new Map<string, VideoEntry[]>();

    // Load via videoStyles -> videoPrompts -> videos (new schema)
    const allStyles = await ctx.db.query("videoStyles").collect();
    for (const styleRecord of allStyles) {
      const styleKey = `${styleRecord.category}/${styleRecord.slug}`;
      const prompts = await ctx.db
        .query("videoPrompts")
        .withIndex("by_style", (q) => q.eq("styleId", styleRecord._id))
        .collect();

      for (const prompt of prompts) {
        const promptVideos = await ctx.db
          .query("videos")
          .withIndex("by_prompt", (q) => q.eq("promptId", prompt._id))
          .collect();
        for (const vid of promptVideos) {
          if (vid.disabled === true) continue;
          const entry: VideoEntry = { url: vid.url, style: styleKey };
          allVideoEntries.push(entry);
          const group = videosByStyle.get(styleKey) ?? [];
          group.push(entry);
          videosByStyle.set(styleKey, group);
        }
      }
    }

    // Also pick up any legacy videos not linked through the new schema
    const allVideosRaw = await ctx.db.query("videos").collect();
    const knownUrls = new Set(allVideoEntries.map((e) => e.url));
    for (const vid of allVideosRaw) {
      if (vid.disabled === true || knownUrls.has(vid.url)) continue;
      const styleKey =
        vid.category && vid.style ? `${vid.category}/${vid.style}` : "_legacy";
      const entry: VideoEntry = { url: vid.url, style: styleKey };
      allVideoEntries.push(entry);
      const group = videosByStyle.get(styleKey) ?? [];
      group.push(entry);
      videosByStyle.set(styleKey, group);
    }

    // Track which URLs have been used in this chapter
    const usedUrls = new Set<string>();
    // Track how many times each style has been used (for variety on fallback)
    const styleUsageCount = new Map<string, number>();

    for (const section of sections) {
      const sectionSeed = section.sectionKey;
      let chosen: VideoEntry | null = null;

      // Step 1: If section has a videoStyle, try to pick from that style
      if (section.videoStyle) {
        const styleEntries = videosByStyle.get(section.videoStyle) ?? [];
        const unused = styleEntries.filter((e) => !usedUrls.has(e.url));
        if (unused.length > 0) {
          chosen = hashPick(unused, sectionSeed);
        }
      }

      // Step 2: Fallback — pick from any unused video, preferring styles
      // that have been used least (for maximum visual variety)
      if (!chosen) {
        const unused = allVideoEntries.filter((e) => !usedUrls.has(e.url));
        if (unused.length > 0) {
          // Sort candidates by style usage count (ascending), then hash for
          // deterministic tie-breaking within the least-used tier
          const minUsage = Math.min(
            ...new Set(unused.map((e) => styleUsageCount.get(e.style) ?? 0)),
          );
          const leastUsed = unused.filter(
            (e) => (styleUsageCount.get(e.style) ?? 0) === minUsage,
          );
          chosen = hashPick(leastUsed, sectionSeed);
        }
      }

      // Step 3: All videos exhausted — allow reuse, hash-pick from full pool
      // (only happens when sections outnumber total available videos)
      if (!chosen && allVideoEntries.length > 0) {
        // Reset: pick from the full pool but try to avoid the most recent
        chosen = hashPick(allVideoEntries, sectionSeed);
      }

      if (chosen) {
        videoMap[section.sectionKey] = chosen.url;
        usedUrls.add(chosen.url);
        styleUsageCount.set(
          chosen.style,
          (styleUsageCount.get(chosen.style) ?? 0) + 1,
        );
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
