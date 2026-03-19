// Sync functions for copying book data between Convex deployments (dev → prod).
// Export queries read from the source deployment.
// Import mutations write to the target deployment.
// Both sets of functions are deployed to both environments.

import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query, mutation } from "./_generated/server";

// ═══════════════════════════════════════════════════════════════
// EXPORT QUERIES — run against source (dev) deployment
// ═══════════════════════════════════════════════════════════════

export const listBooks = query({
  handler: async (ctx) => {
    const books = await ctx.db.query("books").collect();
    return books.map((b) => ({
      slug: b.slug,
      title: b.title,
      author: b.author,
      status: b.status,
    }));
  },
});

export const getBookBySlug = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    return ctx.db
      .query("books")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .first();
  },
});

export const getChapters = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, { bookId }) => {
    return ctx.db
      .query("chapters")
      .withIndex("by_book_order", (q) => q.eq("bookId", bookId))
      .collect();
  },
});

/** Get sections + occurrences for a chapter in one query. */
export const getChapterData = query({
  args: { chapterId: v.id("chapters") },
  handler: async (ctx, { chapterId }) => {
    const sections = await ctx.db
      .query("sections")
      .withIndex("by_chapter_order", (q) => q.eq("chapterId", chapterId))
      .collect();

    const occurrences: Array<{
      definitionId: string;
      sectionKey: string;
      inContext: string;
      anchorId: string;
      order?: number;
    }> = [];

    for (const section of sections) {
      const sectionOccs = await ctx.db
        .query("definitionOccurrences")
        .withIndex("by_section", (q) => q.eq("sectionId", section._id))
        .collect();
      for (const occ of sectionOccs) {
        occurrences.push({
          definitionId: occ.definitionId,
          sectionKey: section.sectionKey,
          inContext: occ.inContext,
          anchorId: occ.anchorId,
          order: occ.order,
        });
      }
    }

    return { sections, occurrences };
  },
});

export const getBookDefinitionLinks = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, { bookId }) => {
    return ctx.db
      .query("bookDefinitions")
      .withIndex("by_book", (q) => q.eq("bookId", bookId))
      .collect();
  },
});

/** Batch-fetch definitions by ID. */
export const getDefinitionsByIds = query({
  args: { ids: v.array(v.id("definitions")) },
  handler: async (ctx, { ids }) => {
    const results = [];
    for (const id of ids) {
      const def = await ctx.db.get(id);
      if (def) results.push(def);
    }
    return results;
  },
});

export const getBookScopedDefinitions = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, { bookId }) => {
    return ctx.db
      .query("definitions")
      .withIndex("by_book", (q) => q.eq("bookId", bookId))
      .collect();
  },
});

// ═══════════════════════════════════════════════════════════════
// IMPORT MUTATIONS — run against target (prod) deployment
// ═══════════════════════════════════════════════════════════════

export const bookSlugExists = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const book = await ctx.db
      .query("books")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .first();
    return !!book;
  },
});

/** Delete a chapter and cascade to its sections + occurrences. */
export const deleteChapterCascade = mutation({
  args: { chapterId: v.id("chapters") },
  handler: async (ctx, { chapterId }) => {
    const sections = await ctx.db
      .query("sections")
      .withIndex("by_chapter_order", (q) => q.eq("chapterId", chapterId))
      .collect();

    for (const section of sections) {
      const occs = await ctx.db
        .query("definitionOccurrences")
        .withIndex("by_section", (q) => q.eq("sectionId", section._id))
        .collect();
      for (const occ of occs) await ctx.db.delete(occ._id);
      await ctx.db.delete(section._id);
    }
    await ctx.db.delete(chapterId);
  },
});

/** Delete book-level data: bookDefinitions, book-scoped definitions, book record. */
export const deleteBookMeta = mutation({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const book = await ctx.db
      .query("books")
      .withIndex("by_slug", (q) => q.eq("slug", slug))
      .first();
    if (!book) return null;

    const bookDefs = await ctx.db
      .query("bookDefinitions")
      .withIndex("by_book", (q) => q.eq("bookId", book._id))
      .collect();
    for (const bd of bookDefs) await ctx.db.delete(bd._id);

    const scopedDefs = await ctx.db
      .query("definitions")
      .withIndex("by_book", (q) => q.eq("bookId", book._id))
      .collect();
    for (const sd of scopedDefs) await ctx.db.delete(sd._id);

    await ctx.db.delete(book._id);
    return book._id;
  },
});

export const createSyncedBook = mutation({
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
    visibility: v.string(),
    ownerId: v.string(),
    status: v.string(),
    structureType: v.optional(v.string()),
    divisionLabel: v.optional(v.string()),
    sourceUrl: v.optional(v.string()),
    sourceId: v.optional(v.string()),
    yearPublished: v.optional(v.number()),
    translator: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return ctx.db.insert("books", {
      title: args.title,
      subtitle: args.subtitle,
      author: args.author,
      slug: args.slug,
      description: args.description,
      era: args.era,
      region: args.region,
      school: args.school,
      topics: args.topics,
      visibility: args.visibility as "public" | "private",
      ownerId: args.ownerId,
      status: args.status as "draft" | "processing" | "review" | "published",
      structureType: args.structureType as "chapters" | "books" | "dialogues" | "letters" | "meditations" | "aphorisms" | "propositions" | "continuous" | undefined,
      divisionLabel: args.divisionLabel,
      sourceUrl: args.sourceUrl,
      sourceId: args.sourceId,
      yearPublished: args.yearPublished,
      translator: args.translator,
    });
  },
});

/**
 * Upsert definitions. Global definitions (no bookId) are matched by slug and
 * updated if they exist. Book-scoped definitions are always created fresh
 * (the old ones were deleted with the book).
 *
 * Each definition includes a `devId` for tracking — the return value maps
 * devId → prodId so the CLI can resolve foreign keys.
 */
export const upsertDefinitions = mutation({
  args: {
    definitions: v.array(
      v.object({
        devId: v.string(),
        term: v.string(),
        slug: v.string(),
        description: v.string(),
        type: v.string(),
        imageSrc: v.optional(v.string()),
        sepUrl: v.optional(v.string()),
        bookId: v.optional(v.id("books")),
        ownerId: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, { definitions }) => {
    const devIdToProdId: Record<string, string> = {};

    for (const def of definitions) {
      if (def.bookId) {
        // Book-scoped: always create (old ones were deleted with the book)
        const id = await ctx.db.insert("definitions", {
          term: def.term,
          slug: def.slug,
          description: def.description,
          type: def.type as "text" | "image",
          imageSrc: def.imageSrc,
          sepUrl: def.sepUrl,
          bookId: def.bookId,
          ownerId: def.ownerId,
        });
        devIdToProdId[def.devId] = id;
      } else {
        // Global: upsert by slug
        const existing = await ctx.db
          .query("definitions")
          .withIndex("by_slug", (q) => q.eq("slug", def.slug))
          .collect();
        const match = existing.find((d) => !d.bookId);

        if (match) {
          await ctx.db.patch(match._id, {
            term: def.term,
            description: def.description,
            type: def.type as "text" | "image",
            imageSrc: def.imageSrc,
            sepUrl: def.sepUrl,
          });
          devIdToProdId[def.devId] = match._id;
        } else {
          const id = await ctx.db.insert("definitions", {
            term: def.term,
            slug: def.slug,
            description: def.description,
            type: def.type as "text" | "image",
            imageSrc: def.imageSrc,
            sepUrl: def.sepUrl,
          });
          devIdToProdId[def.devId] = id;
        }
      }
    }

    return devIdToProdId;
  },
});

/** Create a chapter with all its sections and occurrences in one mutation. */
export const importChapter = mutation({
  args: {
    bookId: v.id("books"),
    chapter: v.object({
      title: v.string(),
      slug: v.string(),
      order: v.number(),
      rawText: v.optional(v.string()),
      status: v.string(),
      chapterType: v.optional(v.string()),
    }),
    sections: v.array(
      v.object({
        sectionKey: v.string(),
        title: v.optional(v.string()),
        description: v.optional(v.string()),
        markdownContent: v.string(),
        order: v.number(),
        videoStyle: v.optional(v.string()),
        aiSuggestedVideoStyle: v.optional(v.string()),
      }),
    ),
    occurrences: v.array(
      v.object({
        definitionId: v.id("definitions"),
        sectionKey: v.string(),
        inContext: v.string(),
        anchorId: v.string(),
        order: v.optional(v.number()),
      }),
    ),
  },
  handler: async (ctx, { bookId, chapter, sections, occurrences }) => {
    const chapterId = await ctx.db.insert("chapters", {
      bookId,
      title: chapter.title,
      slug: chapter.slug,
      order: chapter.order,
      rawText: chapter.rawText,
      status: chapter.status as "draft" | "processing" | "review" | "published",
      chapterType: chapter.chapterType as
        | "content"
        | "frontmatter"
        | "backmatter"
        | undefined,
    });

    // Create sections → build sectionKey→sectionId map
    const sectionMap = new Map<string, (typeof sections)[0] & { _id: Id<"sections"> }>();
    for (const s of sections) {
      const sectionId = await ctx.db.insert("sections", {
        chapterId,
        sectionKey: s.sectionKey,
        title: s.title,
        description: s.description,
        markdownContent: s.markdownContent,
        order: s.order,
        videoStyle: s.videoStyle,
        aiSuggestedVideoStyle: s.aiSuggestedVideoStyle,
      });
      sectionMap.set(s.sectionKey, { ...s, _id: sectionId });
    }

    // Create occurrences with resolved section IDs
    for (const occ of occurrences) {
      const section = sectionMap.get(occ.sectionKey);
      if (!section) continue;
      await ctx.db.insert("definitionOccurrences", {
        definitionId: occ.definitionId,
        sectionId: section._id,
        inContext: occ.inContext,
        anchorId: occ.anchorId,
        order: occ.order,
      });
    }

    return chapterId;
  },
});

/** Create bookDefinition links (how an author uses a term in a specific book). */
export const importBookDefinitions = mutation({
  args: {
    bookId: v.id("books"),
    links: v.array(
      v.object({
        definitionId: v.id("definitions"),
        description: v.string(),
      }),
    ),
  },
  handler: async (ctx, { bookId, links }) => {
    for (const link of links) {
      await ctx.db.insert("bookDefinitions", {
        definitionId: link.definitionId,
        bookId,
        description: link.description,
      });
    }
  },
});
