import { v } from "convex/values";
import { query, mutation } from "./_generated/server";

export const listMyBooks = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return [];
    }

    const books = await ctx.db
      .query("books")
      .withIndex("by_owner", (q) => q.eq("ownerId", identity.subject))
      .collect();

    // Filter to private books and attach chapter counts
    const privateBooks = books.filter((b) => b.visibility === "private");

    const booksWithChapters = await Promise.all(
      privateBooks.map(async (book) => {
        const chapters = await ctx.db
          .query("chapters")
          .withIndex("by_book_order", (q) => q.eq("bookId", book._id))
          .collect();
        return { ...book, chapterCount: chapters.length };
      }),
    );

    return booksWithChapters;
  },
});

export const getMyBook = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return null;
    }

    const book = await ctx.db.get(args.bookId);
    if (!book || book.ownerId !== identity.subject) {
      return null;
    }

    const chapters = await ctx.db
      .query("chapters")
      .withIndex("by_book_order", (q) => q.eq("bookId", book._id))
      .collect();

    return { ...book, chapters };
  },
});

export const createMyBook = mutation({
  args: {
    title: v.string(),
    author: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Not authenticated");
    }

    return await ctx.db.insert("books", {
      title: args.title,
      author: args.author,
      slug: args.slug,
      description: args.description,
      visibility: "private",
      status: "draft",
      ownerId: identity.subject,
    });
  },
});

export const addChapter = mutation({
  args: {
    bookId: v.id("books"),
    title: v.string(),
    slug: v.string(),
    order: v.number(),
    rawText: v.string(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Not authenticated");
    }

    const book = await ctx.db.get(args.bookId);
    if (!book) {
      throw new Error("Book not found");
    }
    if (book.ownerId !== identity.subject) {
      throw new Error("Not authorized: you do not own this book");
    }

    return await ctx.db.insert("chapters", {
      bookId: args.bookId,
      title: args.title,
      slug: args.slug,
      order: args.order,
      rawText: args.rawText,
      status: "draft",
    });
  },
});
