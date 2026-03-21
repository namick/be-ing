import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { requireAdmin } from "./auth";

export const listByBook = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("chapters")
      .withIndex("by_book_order", (q) => q.eq("bookId", args.bookId))
      .collect();
  },
});

export const getBySlug = query({
  args: { bookId: v.id("books"), slug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("chapters")
      .withIndex("by_book_slug", (q) =>
        q.eq("bookId", args.bookId).eq("slug", args.slug),
      )
      .first();
  },
});

export const create = mutation({
  args: {
    bookId: v.id("books"),
    title: v.string(),
    slug: v.string(),
    order: v.number(),
    rawText: v.optional(v.string()),
    status: v.optional(
      v.union(
        v.literal("draft"),
        v.literal("processing"),
        v.literal("review"),
        v.literal("published"),
      ),
    ),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const book = await ctx.db.get(args.bookId);
    if (!book) throw new Error("Book not found");
    return await ctx.db.insert("chapters", {
      bookId: args.bookId,
      title: args.title,
      slug: args.slug,
      order: args.order,
      rawText: args.rawText,
      status: args.status ?? "draft",
    });
  },
});

export const update = mutation({
  args: {
    chapterId: v.id("chapters"),
    title: v.optional(v.string()),
    slug: v.optional(v.string()),
    order: v.optional(v.number()),
    rawText: v.optional(v.string()),
    status: v.optional(
      v.union(
        v.literal("draft"),
        v.literal("processing"),
        v.literal("review"),
        v.literal("published"),
      ),
    ),
    chapterType: v.optional(
      v.union(
        v.literal("content"),
        v.literal("frontmatter"),
        v.literal("backmatter"),
      ),
    ),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { chapterId, ...fields } = args;
    const existing = await ctx.db.get(chapterId);
    if (!existing) throw new Error("Chapter not found");
    const updates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        updates[key] = value;
      }
    }
    await ctx.db.patch(chapterId, updates);
    return chapterId;
  },
});

export const updateStatus = mutation({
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
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.chapterId);
    if (!existing) throw new Error("Chapter not found");
    await ctx.db.patch(args.chapterId, { status: args.status });
    return args.chapterId;
  },
});
