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
 * Reads from videoStyles + videoPrompts tables if available, otherwise falls
 * back to deduplicating from the videos table (pre-migration compat).
 */
export const getVideoLibrary = internalQuery({
  args: {},
  handler: async (ctx) => {
    // Try the new videoStyles table first
    const styleRecords = await ctx.db.query("videoStyles").collect();

    if (styleRecords.length > 0) {
      const result: Array<{ style: string; category: string; description?: string }> = [];
      for (const style of styleRecords) {
        const prompts = await ctx.db
          .query("videoPrompts")
          .withIndex("by_style", (q) => q.eq("styleId", style._id))
          .collect();
        result.push({
          style: style.slug,
          category: style.category,
          description: prompts[0]?.promptText,
        });
      }
      return result;
    }

    // Fallback: deduplicate from videos table (pre-migration)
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
