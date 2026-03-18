import { v } from "convex/values";
import { query } from "./_generated/server";

export const browse = query({
  args: {
    era: v.optional(v.string()),
    region: v.optional(v.string()),
    school: v.optional(v.string()),
    topic: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let books = await ctx.db
      .query("books")
      .withIndex("by_visibility_status", (q) =>
        q.eq("visibility", "public").eq("status", "published"),
      )
      .collect();

    if (args.era) {
      books = books.filter((b) => b.era === args.era);
    }
    if (args.region) {
      books = books.filter((b) => b.region === args.region);
    }
    if (args.school) {
      books = books.filter((b) => b.school === args.school);
    }
    if (args.topic) {
      books = books.filter(
        (b) => b.topics && b.topics.includes(args.topic!),
      );
    }

    return books;
  },
});

export const search = query({
  args: {
    queryText: v.string(),
  },
  handler: async (ctx, args) => {
    if (!args.queryText.trim()) {
      return [];
    }

    const results = await ctx.db
      .query("books")
      .withSearchIndex("search_books", (q) =>
        q
          .search("title", args.queryText)
          .eq("visibility", "public")
          .eq("status", "published"),
      )
      .take(20);

    return results;
  },
});

export const getFeatured = query({
  args: {},
  handler: async (ctx) => {
    const collections = await ctx.db
      .query("collections")
      .withIndex("by_published", (q) => q.eq("isPublished", true))
      .take(3);

    const allPublished = await ctx.db
      .query("books")
      .withIndex("by_visibility_status", (q) =>
        q.eq("visibility", "public").eq("status", "published"),
      )
      .order("desc")
      .take(6);

    return {
      collections,
      recentBooks: allPublished,
    };
  },
});

export const getCollection = query({
  args: {
    slug: v.string(),
  },
  handler: async (ctx, args) => {
    const collection = await ctx.db
      .query("collections")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .first();

    if (!collection || !collection.isPublished) {
      return null;
    }

    const books = await Promise.all(
      collection.bookIds.map((id) => ctx.db.get(id)),
    );

    return {
      ...collection,
      books: books.filter(Boolean),
    };
  },
});

export const listCollections = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("collections")
      .withIndex("by_published", (q) => q.eq("isPublished", true))
      .collect();
  },
});
