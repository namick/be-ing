import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { requireAdmin } from "./auth";

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("videos").collect();
  },
});

export const listByCategory = query({
  args: { category: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("videos")
      .withIndex("by_category", (q) => q.eq("category", args.category))
      .collect();
  },
});

export const listByStyle = query({
  args: { category: v.string(), style: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("videos")
      .withIndex("by_style", (q) =>
        q.eq("category", args.category).eq("style", args.style),
      )
      .collect();
  },
});

export const getById = query({
  args: { videoId: v.id("videos") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.videoId);
  },
});

// Admin UI upload: uses Convex storage
export const create = mutation({
  args: {
    title: v.string(),
    style: v.string(),
    storageId: v.id("_storage"),
    tags: v.array(v.string()),
    category: v.string(),
    description: v.optional(v.string()),
    uploadedBy: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const url = await ctx.storage.getUrl(args.storageId);
    if (!url) throw new Error("Failed to get storage URL");
    return await ctx.db.insert("videos", {
      title: args.title,
      style: args.style,
      storageId: args.storageId,
      url,
      tags: args.tags,
      category: args.category,
      description: args.description,
      uploadedBy: args.uploadedBy,
    });
  },
});

// CLI upload: uses Vercel Blob URL directly (no Convex storage)
export const createFromUrl = mutation({
  args: {
    title: v.string(),
    style: v.string(),
    url: v.string(),
    tags: v.array(v.string()),
    category: v.string(),
    description: v.optional(v.string()),
    uploadedBy: v.string(),
    styleId: v.optional(v.id("videoStyles")),
    promptId: v.optional(v.id("videoPrompts")),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("videos", {
      title: args.title,
      style: args.style,
      url: args.url,
      tags: args.tags,
      category: args.category,
      description: args.description,
      uploadedBy: args.uploadedBy,
      styleId: args.styleId,
      promptId: args.promptId,
    });
  },
});

export const update = mutation({
  args: {
    videoId: v.id("videos"),
    title: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    category: v.optional(v.string()),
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
    if (video.storageId) {
      await ctx.storage.delete(video.storageId);
    }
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

// ---------------------------------------------------------------------------
// Video styles / prompts system
// ---------------------------------------------------------------------------

export const findOrCreateStyle = mutation({
  args: {
    category: v.string(),
    slug: v.string(),
    displayName: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("videoStyles")
      .withIndex("by_category_slug", (q) =>
        q.eq("category", args.category).eq("slug", args.slug),
      )
      .first();
    if (existing) return existing._id;
    return await ctx.db.insert("videoStyles", {
      category: args.category,
      slug: args.slug,
      displayName: args.displayName,
    });
  },
});

export const findOrCreatePrompt = mutation({
  args: {
    styleId: v.id("videoStyles"),
    promptText: v.string(),
  },
  handler: async (ctx, args) => {
    const prompts = await ctx.db
      .query("videoPrompts")
      .withIndex("by_style", (q) => q.eq("styleId", args.styleId))
      .collect();
    const existing = prompts.find((p) => p.promptText === args.promptText);
    if (existing) return existing._id;
    return await ctx.db.insert("videoPrompts", {
      styleId: args.styleId,
      promptText: args.promptText,
    });
  },
});

export const backfillReferences = mutation({
  args: {
    videoId: v.id("videos"),
    styleId: v.id("videoStyles"),
    promptId: v.id("videoPrompts"),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.videoId, {
      styleId: args.styleId,
      promptId: args.promptId,
      disabled: false,
    });
  },
});

export const listStyles = query({
  args: {},
  handler: async (ctx) => {
    const styles = await ctx.db.query("videoStyles").collect();
    return styles.sort((a, b) => {
      const catCmp = a.category.localeCompare(b.category);
      if (catCmp !== 0) return catCmp;
      return a.slug.localeCompare(b.slug);
    });
  },
});

export const listPromptsForStyle = query({
  args: { styleId: v.id("videoStyles") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("videoPrompts")
      .withIndex("by_style", (q) => q.eq("styleId", args.styleId))
      .collect();
  },
});

export const listVideosForPrompt = query({
  args: { promptId: v.id("videoPrompts") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("videos")
      .withIndex("by_prompt", (q) => q.eq("promptId", args.promptId))
      .collect();
  },
});

export const toggleDisabled = mutation({
  args: { videoId: v.id("videos") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const video = await ctx.db.get(args.videoId);
    if (!video) throw new Error("Video not found");
    await ctx.db.patch(args.videoId, {
      disabled: !video.disabled,
    });
  },
});
