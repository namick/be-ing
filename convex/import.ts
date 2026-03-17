import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

// CLI import mutations - these create books and chapters for imported content
// In production, these should be protected by an API key or similar mechanism

export const createImportedBook = mutation({
  args: {
    title: v.string(),
    subtitle: v.optional(v.string()),
    author: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    era: v.optional(v.string()),
    tradition: v.optional(v.string()),
    topics: v.optional(v.array(v.string())),
    categories: v.optional(v.array(v.string())),
    structureType: v.optional(v.string()),
    divisionLabel: v.optional(v.string()),
    sourceUrl: v.optional(v.string()),
    sourceId: v.optional(v.string()),
    yearPublished: v.optional(v.number()),
    translator: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Generate slug from title if not unique
    let slug = args.slug;
    const existing = await ctx.db
      .query("books")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .first();
    if (existing) {
      slug = `${slug}-${Date.now()}`;
    }

    return await ctx.db.insert("books", {
      title: args.title,
      subtitle: args.subtitle,
      author: args.author,
      slug,
      description: args.description,
      era: args.era,
      tradition: args.tradition,
      topics: args.topics,
      categories: args.categories,
      structureType: args.structureType as any,
      divisionLabel: args.divisionLabel,
      sourceUrl: args.sourceUrl,
      sourceId: args.sourceId,
      yearPublished: args.yearPublished,
      translator: args.translator,
      visibility: "public",
      ownerId: "cli-import",
      status: "draft",
    });
  },
});

export const createImportedChapter = mutation({
  args: {
    bookId: v.id("books"),
    title: v.string(),
    slug: v.string(),
    order: v.number(),
    rawText: v.string(),
    chapterType: v.optional(
      v.union(
        v.literal("content"),
        v.literal("frontmatter"),
        v.literal("backmatter"),
      ),
    ),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("chapters", {
      bookId: args.bookId,
      title: args.title,
      slug: args.slug,
      order: args.order,
      rawText: args.rawText,
      status: "draft",
      chapterType: args.chapterType ?? "content",
    });
  },
});

export const checkBookExists = query({
  args: { sourceId: v.string() },
  handler: async (ctx, args) => {
    // Check if we've already imported this book
    const books = await ctx.db.query("books").collect();
    return books.find((b) => b.sourceId === args.sourceId) ?? null;
  },
});
