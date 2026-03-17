import { v } from "convex/values";
import { internalQuery } from "./_generated/server";

/**
 * Internal query to get a chapter's raw text and book ID.
 * Used by the AI processing action.
 */
export const getChapterRawText = internalQuery({
  args: { chapterId: v.id("chapters") },
  handler: async (ctx, args) => {
    const chapter = await ctx.db.get(args.chapterId);
    if (!chapter) {
      throw new Error("Chapter not found");
    }
    return {
      rawText: chapter.rawText ?? "",
      bookId: chapter.bookId,
    };
  },
});

/**
 * Internal query to get all videos for the AI matching step.
 */
export const getVideoLibrary = internalQuery({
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
