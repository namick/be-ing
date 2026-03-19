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
 * Internal query to get deduplicated video styles for the AI matching step.
 */
export const getVideoLibrary = internalQuery({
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
