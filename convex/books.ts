import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireAdmin } from "./auth";

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("books")
      .withIndex("by_visibility_status", (q) =>
        q.eq("visibility", "public").eq("status", "published"),
      )
      .collect();
  },
});

export const listAll = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("books").collect();
  },
});

export const getById = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.bookId);
  },
});

export const getBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("books")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .first();
  },
});

export const create = mutation({
  args: {
    title: v.string(),
    author: v.string(),
    slug: v.string(),
    description: v.optional(v.string()),
    coverImageId: v.optional(v.id("_storage")),
    era: v.optional(v.string()),
    region: v.optional(v.string()),
    school: v.optional(v.string()),
    topics: v.optional(v.array(v.string())),
    visibility: v.union(v.literal("public"), v.literal("private")),
    ownerId: v.string(),
    status: v.union(
      v.literal("draft"),
      v.literal("processing"),
      v.literal("review"),
      v.literal("published"),
    ),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    return await ctx.db.insert("books", args);
  },
});

export const update = mutation({
  args: {
    bookId: v.id("books"),
    title: v.optional(v.string()),
    author: v.optional(v.string()),
    slug: v.optional(v.string()),
    description: v.optional(v.string()),
    coverImageId: v.optional(v.id("_storage")),
    era: v.optional(v.string()),
    region: v.optional(v.string()),
    school: v.optional(v.string()),
    topics: v.optional(v.array(v.string())),
    visibility: v.optional(
      v.union(v.literal("public"), v.literal("private")),
    ),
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
    const { bookId, ...fields } = args;
    const existing = await ctx.db.get(bookId);
    if (!existing) throw new Error("Book not found");
    // Filter out undefined values
    const updates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        updates[key] = value;
      }
    }
    await ctx.db.patch(bookId, updates);
    return bookId;
  },
});

export const publishBook = mutation({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const book = await ctx.db.get(args.bookId);
    if (!book) throw new Error("Book not found");

    const chapters = await ctx.db
      .query("chapters")
      .withIndex("by_book_order", (q) => q.eq("bookId", args.bookId))
      .collect();

    // Approve all chapters in "review" status
    for (const chapter of chapters) {
      if (chapter.status === "review") {
        await ctx.db.patch(chapter._id, { status: "published" });
      }
    }

    await ctx.db.patch(args.bookId, { status: "published" });
    return args.bookId;
  },
});

export const remove = mutation({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { bookId } = args;

    const affectedDefinitionIds = new Set<Id<"definitions">>();

    // Get all chapters for this book
    const chapters = await ctx.db
      .query("chapters")
      .withIndex("by_book_order", (q) => q.eq("bookId", bookId))
      .collect();

    for (const chapter of chapters) {
      // Get all sections for this chapter
      const sections = await ctx.db
        .query("sections")
        .withIndex("by_chapter_order", (q) => q.eq("chapterId", chapter._id))
        .collect();

      for (const section of sections) {
        // Delete all definition occurrences for this section
        const occurrences = await ctx.db
          .query("definitionOccurrences")
          .withIndex("by_section", (q) => q.eq("sectionId", section._id))
          .collect();
        for (const occurrence of occurrences) {
          affectedDefinitionIds.add(occurrence.definitionId);
          await ctx.db.delete(occurrence._id);
        }
        // Delete the section
        await ctx.db.delete(section._id);
      }

      // Delete the chapter
      await ctx.db.delete(chapter._id);
    }

    // Delete all bookDefinitions for this book
    const bookDefs = await ctx.db
      .query("bookDefinitions")
      .withIndex("by_book", (q) => q.eq("bookId", bookId))
      .collect();
    for (const bd of bookDefs) {
      await ctx.db.delete(bd._id);
    }

    // Also delete any book-scoped definitions (private books)
    const bookScopedDefs = await ctx.db
      .query("definitions")
      .withIndex("by_book", (q) => q.eq("bookId", bookId))
      .collect();
    for (const def of bookScopedDefs) {
      // Clean up any remaining occurrences
      const occs = await ctx.db
        .query("definitionOccurrences")
        .withIndex("by_definition", (q) => q.eq("definitionId", def._id))
        .collect();
      for (const occ of occs) {
        await ctx.db.delete(occ._id);
      }
      await ctx.db.delete(def._id);
    }

    // Clean up orphaned global definitions (no remaining occurrences from any book)
    for (const defId of affectedDefinitionIds) {
      const def = await ctx.db.get(defId);
      if (!def) continue; // already deleted as book-scoped above
      if (def.bookId) continue; // book-scoped, already handled above
      const remainingOccs = await ctx.db
        .query("definitionOccurrences")
        .withIndex("by_definition", (q) => q.eq("definitionId", defId))
        .first();
      if (!remainingOccs) {
        await ctx.db.delete(defId);
      }
    }

    // Delete the book
    await ctx.db.delete(bookId);
    return bookId;
  },
});
