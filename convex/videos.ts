import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { requireAdmin } from "./auth";

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("videos").collect();
  },
});

export const getById = query({
  args: { videoId: v.id("videos") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.videoId);
  },
});

export const create = mutation({
  args: {
    title: v.string(),
    storageId: v.id("_storage"),
    tags: v.array(v.string()),
    description: v.optional(v.string()),
    uploadedBy: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const url = await ctx.storage.getUrl(args.storageId);
    return await ctx.db.insert("videos", {
      title: args.title,
      storageId: args.storageId,
      url: url ?? undefined,
      tags: args.tags,
      description: args.description,
      uploadedBy: args.uploadedBy,
    });
  },
});

export const update = mutation({
  args: {
    videoId: v.id("videos"),
    title: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { videoId, ...fields } = args;
    const existing = await ctx.db.get(videoId);
    if (!existing) throw new Error("Video not found");
    const updates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        updates[key] = value;
      }
    }
    await ctx.db.patch(videoId, updates);
    return videoId;
  },
});

export const remove = mutation({
  args: { videoId: v.id("videos") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const video = await ctx.db.get(args.videoId);
    if (!video) throw new Error("Video not found");
    await ctx.storage.delete(video.storageId);
    await ctx.db.delete(args.videoId);
    return args.videoId;
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});
