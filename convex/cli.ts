import { v } from "convex/values";
import { query } from "./_generated/server";

/**
 * Public queries used by the local CLI tool to read data
 * needed for chapter processing.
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
