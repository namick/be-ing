import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

/**
 * Public queries and mutations used by the local CLI tool
 * for chapter processing. No auth required — CLI runs locally.
 */

export const getChapterForProcessing = query({
  args: { chapterId: v.id("chapters") },
  handler: async (ctx, args) => {
    const chapter = await ctx.db.get(args.chapterId);
    if (!chapter) {
      throw new Error("Chapter not found");
    }
    if (!chapter.rawText) {
      throw new Error("Chapter has no raw text to process");
    }
    return {
      _id: chapter._id,
      bookId: chapter.bookId,
      title: chapter.title,
      slug: chapter.slug,
      rawText: chapter.rawText,
      status: chapter.status,
      chapterType: chapter.chapterType ?? "content",
    };
  },
});

/**
 * Lightweight chapter metadata query (no rawText).
 * Used when rawText is available from local cache.
 */
export const getChapterMetadata = query({
  args: { chapterId: v.id("chapters") },
  handler: async (ctx, args) => {
    const chapter = await ctx.db.get(args.chapterId);
    if (!chapter) {
      throw new Error("Chapter not found");
    }
    return {
      _id: chapter._id,
      bookId: chapter.bookId,
      title: chapter.title,
      slug: chapter.slug,
      status: chapter.status,
      chapterType: chapter.chapterType ?? "content",
    };
  },
});

// Temporary debug query — remove after auth is working
export const debugAuth = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return {
      hasIdentity: !!identity,
      identity: identity
        ? {
            subject: identity.subject,
            issuer: identity.issuer,
            tokenIdentifier: identity.tokenIdentifier,
            name: identity.name,
            email: identity.email,
            // Show all fields to debug custom claims
            raw: Object.keys(identity),
          }
        : null,
    };
  },
});

export const getVideoLibraryForProcessing = query({
  args: {},
  handler: async (ctx) => {
    const videos = await ctx.db.query("videos").collect();
    const seen = new Set<string>();
    const styles: Array<{ style: string; category: string; description?: string }> = [];
    for (const v of videos) {
      const key = `${v.category}/${v.style}`;
      if (!seen.has(key)) {
        seen.add(key);
        styles.push({ style: v.style, category: v.category, description: v.description });
      }
    }
    return styles;
  },
});

export const getSectionsForChapter = query({
  args: { chapterId: v.id("chapters") },
  handler: async (ctx, args) => {
    const sections = await ctx.db
      .query("sections")
      .withIndex("by_chapter_order", (q) => q.eq("chapterId", args.chapterId))
      .collect();
    return sections.map((s) => ({
      _id: s._id,
      sectionKey: s.sectionKey,
      title: s.title ?? "",
      description: s.description ?? "",
      videoStyle: s.videoStyle,
    }));
  },
});

export const saveVideoMatches = mutation({
  args: {
    matches: v.array(
      v.object({
        sectionId: v.id("sections"),
        videoStyle: v.string(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    for (const match of args.matches) {
      await ctx.db.patch(match.sectionId, {
        aiSuggestedVideoStyle: match.videoStyle,
        videoStyle: match.videoStyle,
      });
    }
  },
});

export const startProcessing = mutation({
  args: {
    chapterId: v.id("chapters"),
    requestedBy: v.string(),
  },
  handler: async (ctx, args) => {
    const chapter = await ctx.db.get(args.chapterId);
    if (!chapter) {
      throw new Error("Chapter not found");
    }

    const jobId = await ctx.db.insert("processingJobs", {
      chapterId: args.chapterId,
      status: "pending",
      requestedBy: args.requestedBy,
      startedAt: Date.now(),
    });

    await ctx.db.patch(args.chapterId, { status: "processing" });

    return jobId;
  },
});

/**
 * Reset a chapter back to draft: delete its sections and associated
 * definition occurrences (orphaned definitions are preserved).
 * Used by the CLI to re-process a chapter that failed or had bad output.
 */
/**
 * Get all global definitions in one call (for local caching during processing).
 */
export const getAllGlobalDefinitions = query({
  args: {},
  handler: async (ctx) => {
    const allDefs = await ctx.db.query("definitions").collect();
    return allDefs
      .filter((d) => d.bookId === undefined)
      .map((d) => ({
        slug: d.slug,
        term: d.term,
        description: d.description,
      }));
  },
});

/**
 * Paginated version of getAllGlobalDefinitions for large definition sets.
 * Returns a page of global definitions starting after the given cursor slug.
 */
export const getGlobalDefinitionsPage = query({
  args: {
    afterSlug: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const pageSize = args.limit ?? 4000;
    const allDefs = await ctx.db.query("definitions").collect();
    const globalDefs = allDefs
      .filter((d) => d.bookId === undefined)
      .map((d) => ({
        slug: d.slug,
        term: d.term,
        description: d.description,
      }));

    // Sort by slug for stable pagination
    globalDefs.sort((a, b) => a.slug.localeCompare(b.slug));

    let startIdx = 0;
    if (args.afterSlug) {
      const idx = globalDefs.findIndex((d) => d.slug === args.afterSlug);
      if (idx >= 0) startIdx = idx + 1;
    }

    const page = globalDefs.slice(startIdx, startIdx + pageSize);
    const hasMore = startIdx + pageSize < globalDefs.length;
    const lastSlug = page.length > 0 ? page[page.length - 1].slug : undefined;

    return { definitions: page, hasMore, lastSlug, total: globalDefs.length };
  },
});

/**
 * Get all global definition stubs — definitions where description equals the term name
 * (placeholder set during chapter processing). These need real definitions generated.
 */
export const getStubDefinitions = query({
  args: {},
  handler: async (ctx) => {
    // Full scan is acceptable here — runs once per generate-definitions invocation
    const allDefs = await ctx.db.query("definitions").collect();
    return allDefs
      .filter((d) => d.bookId === undefined && d.description === d.term)
      .map((d) => ({
        _id: d._id,
        term: d.term,
        slug: d.slug,
        description: d.description,
      }));
  },
});

/**
 * Update a definition's description (used by generate-definitions CLI).
 */
export const updateDefinitionDescription = mutation({
  args: {
    definitionId: v.id("definitions"),
    description: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.definitionId, { description: args.description });
  },
});

export const resetChapter = mutation({
  args: { chapterId: v.id("chapters") },
  handler: async (ctx, args) => {
    const sections = await ctx.db
      .query("sections")
      .withIndex("by_chapter_order", (q) => q.eq("chapterId", args.chapterId))
      .collect();

    for (const section of sections) {
      const occurrences = await ctx.db
        .query("definitionOccurrences")
        .withIndex("by_section", (q) => q.eq("sectionId", section._id))
        .collect();
      for (const occ of occurrences) {
        await ctx.db.delete(occ._id);
      }
      await ctx.db.delete(section._id);
    }

    await ctx.db.patch(args.chapterId, { status: "draft" });
  },
});

export const saveBookReview = mutation({
  args: {
    bookId: v.id("books"),
    reviewText: v.string(),
    score: v.string(),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("bookReviews", {
      bookId: args.bookId,
      reviewText: args.reviewText,
      score: args.score,
      reviewedAt: Date.now(),
    });
  },
});

export const updateChapterRawText = mutation({
  args: { chapterId: v.id("chapters"), rawText: v.string() },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.chapterId, { rawText: args.rawText });
  },
});

export const updateChapterStatus = mutation({
  args: {
    chapterId: v.id("chapters"),
    status: v.union(
      v.literal("draft"),
      v.literal("processing"),
      v.literal("review"),
      v.literal("published"),
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.chapterId, { status: args.status });
  },
});

export const updateChapterType = mutation({
  args: {
    chapterId: v.id("chapters"),
    chapterType: v.union(
      v.literal("content"),
      v.literal("frontmatter"),
      v.literal("backmatter"),
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.chapterId, { chapterType: args.chapterType });
  },
});
