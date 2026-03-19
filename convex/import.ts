import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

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
    region: v.optional(v.string()),
    school: v.optional(v.string()),
    topics: v.optional(v.array(v.string())),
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
      region: args.region,
      school: args.school,
      topics: args.topics,
      structureType: args.structureType as "chapters" | "books" | "dialogues" | "letters" | "meditations" | "aphorisms" | "propositions" | "continuous" | undefined,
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

/**
 * Delete an imported book and all its chapters/sections/occurrences.
 * No auth required — for CLI and dashboard use during development.
 */
export const removeImportedBook = mutation({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    const { bookId } = args;
    const affectedDefinitionIds = new Set<Id<"definitions">>();

    const chapters = await ctx.db
      .query("chapters")
      .withIndex("by_book_order", (q) => q.eq("bookId", bookId))
      .collect();

    for (const chapter of chapters) {
      const sections = await ctx.db
        .query("sections")
        .withIndex("by_chapter_order", (q) => q.eq("chapterId", chapter._id))
        .collect();

      for (const section of sections) {
        const occurrences = await ctx.db
          .query("definitionOccurrences")
          .withIndex("by_section", (q) => q.eq("sectionId", section._id))
          .collect();
        for (const occ of occurrences) {
          affectedDefinitionIds.add(occ.definitionId);
          await ctx.db.delete(occ._id);
        }
        await ctx.db.delete(section._id);
      }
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

    // Clean up orphaned global definitions
    for (const defId of affectedDefinitionIds) {
      const def = await ctx.db.get(defId);
      if (!def) continue;
      const remaining = await ctx.db
        .query("definitionOccurrences")
        .withIndex("by_definition", (q) => q.eq("definitionId", defId))
        .first();
      if (!remaining) {
        await ctx.db.delete(defId);
      }
    }

    await ctx.db.delete(bookId);
    return bookId;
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
