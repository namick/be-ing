import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { requireAuth } from "./auth";

export const create = mutation({
  args: {
    bookId: v.id("books"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    highlightIds: v.array(v.id("highlights")),
  },
  handler: async (ctx, args) => {
    const userId = await requireAuth(ctx);

    // Generate a unique share token
    const shareToken = crypto.randomUUID();

    // Mark all included highlights as public
    for (const highlightId of args.highlightIds) {
      const highlight = await ctx.db.get(highlightId);
      if (highlight && highlight.userId === userId) {
        await ctx.db.patch(highlightId, { isPublic: true });
      }
    }

    return await ctx.db.insert("sharedReadings", {
      userId,
      bookId: args.bookId,
      shareToken,
      title: args.title,
      description: args.description,
      highlightIds: args.highlightIds,
    });
  },
});

export const getByToken = query({
  args: { shareToken: v.string() },
  handler: async (ctx, args) => {
    const sharedReading = await ctx.db
      .query("sharedReadings")
      .withIndex("by_token", (q) => q.eq("shareToken", args.shareToken))
      .first();

    if (!sharedReading) return null;

    // Resolve the book
    const book = await ctx.db.get(sharedReading.bookId);

    // Resolve highlights
    const highlights = await Promise.all(
      sharedReading.highlightIds.map((id) => ctx.db.get(id)),
    );
    const resolvedHighlights = highlights.filter(
      (h): h is NonNullable<typeof h> => h !== null,
    );

    return {
      ...sharedReading,
      book,
      highlights: resolvedHighlights,
    };
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireAuth(ctx);

    return await ctx.db
      .query("sharedReadings")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
  },
});

export const remove = mutation({
  args: { sharedReadingId: v.id("sharedReadings") },
  handler: async (ctx, args) => {
    const userId = await requireAuth(ctx);

    const sharedReading = await ctx.db.get(args.sharedReadingId);
    if (!sharedReading) throw new Error("Shared reading not found");
    if (sharedReading.userId !== userId) throw new Error("Not authorized");

    await ctx.db.delete(args.sharedReadingId);
    return args.sharedReadingId;
  },
});
