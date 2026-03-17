import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { getAuthUserId, requireAuth } from "./auth";

export const listBySection = query({
  args: { sectionId: v.id("sections") },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);

    // Get the user's own highlights for this section
    const userHighlights = userId
      ? await ctx.db
          .query("highlights")
          .withIndex("by_user_section", (q) =>
            q.eq("userId", userId).eq("sectionId", args.sectionId),
          )
          .collect()
      : [];

    // Get public highlights from other users
    const allSectionHighlights = await ctx.db
      .query("highlights")
      .withIndex("by_section", (q) => q.eq("sectionId", args.sectionId))
      .collect();

    const publicFromOthers = allSectionHighlights.filter(
      (h) => h.isPublic && h.userId !== userId,
    );

    return [...userHighlights, ...publicFromOthers];
  },
});

export const listByUser = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireAuth(ctx);

    const highlights = await ctx.db
      .query("highlights")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();

    // Sort by creation time desc (newer first)
    return highlights.sort(
      (a, b) => b._creationTime - a._creationTime,
    );
  },
});

export const create = mutation({
  args: {
    sectionId: v.id("sections"),
    startOffset: v.number(),
    endOffset: v.number(),
    highlightedText: v.string(),
    note: v.optional(v.string()),
    color: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await requireAuth(ctx);

    return await ctx.db.insert("highlights", {
      userId,
      sectionId: args.sectionId,
      startOffset: args.startOffset,
      endOffset: args.endOffset,
      highlightedText: args.highlightedText,
      note: args.note,
      color: args.color ?? "yellow",
      isPublic: false,
    });
  },
});

export const update = mutation({
  args: {
    highlightId: v.id("highlights"),
    note: v.optional(v.string()),
    color: v.optional(v.string()),
    isPublic: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = await requireAuth(ctx);

    const highlight = await ctx.db.get(args.highlightId);
    if (!highlight) throw new Error("Highlight not found");
    if (highlight.userId !== userId) throw new Error("Not authorized");

    const updates: Record<string, unknown> = {};
    if (args.note !== undefined) updates.note = args.note;
    if (args.color !== undefined) updates.color = args.color;
    if (args.isPublic !== undefined) updates.isPublic = args.isPublic;

    await ctx.db.patch(args.highlightId, updates);
    return args.highlightId;
  },
});

export const remove = mutation({
  args: { highlightId: v.id("highlights") },
  handler: async (ctx, args) => {
    const userId = await requireAuth(ctx);

    const highlight = await ctx.db.get(args.highlightId);
    if (!highlight) throw new Error("Highlight not found");
    if (highlight.userId !== userId) throw new Error("Not authorized");

    await ctx.db.delete(args.highlightId);
    return args.highlightId;
  },
});
