import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { requireAdmin } from "./auth";

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("collections").collect();
  },
});

export const getById = query({
  args: { collectionId: v.id("collections") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.collectionId);
  },
});

export const create = mutation({
  args: {
    title: v.string(),
    slug: v.string(),
    description: v.string(),
    bookIds: v.array(v.id("books")),
    curatedBy: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db.insert("collections", {
      ...args,
      isPublished: false,
    });
  },
});

export const update = mutation({
  args: {
    collectionId: v.id("collections"),
    title: v.optional(v.string()),
    slug: v.optional(v.string()),
    description: v.optional(v.string()),
    bookIds: v.optional(v.array(v.id("books"))),
    curatedBy: v.optional(v.string()),
    isPublished: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { collectionId, ...fields } = args;
    const existing = await ctx.db.get(collectionId);
    if (!existing) throw new Error("Collection not found");

    const updates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        updates[key] = value;
      }
    }
    await ctx.db.patch(collectionId, updates);
    return collectionId;
  },
});

export const publish = mutation({
  args: {
    collectionId: v.id("collections"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.collectionId);
    if (!existing) throw new Error("Collection not found");
    await ctx.db.patch(args.collectionId, { isPublished: true });
    return args.collectionId;
  },
});

export const remove = mutation({
  args: { collectionId: v.id("collections") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.collectionId);
    if (!existing) throw new Error("Collection not found");
    await ctx.db.delete(args.collectionId);
    return args.collectionId;
  },
});
