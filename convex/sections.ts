import { v } from "convex/values";
import { query } from "./_generated/server";

export const listByChapter = query({
  args: { chapterId: v.id("chapters") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("sections")
      .withIndex("by_chapter_order", (q) =>
        q.eq("chapterId", args.chapterId),
      )
      .collect();
  },
});
