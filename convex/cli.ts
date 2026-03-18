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
    return videos.map((v) => ({
      id: v._id,
      title: v.title,
      tags: v.tags,
      description: v.description,
    }));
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
