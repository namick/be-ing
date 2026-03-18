import { v } from "convex/values";
import { query } from "./_generated/server";

// Look up a global definition by slug
export const getGlobalDefinition = query({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    const candidates = await ctx.db
      .query("definitions")
      .withIndex("by_slug", (q) => q.eq("slug", args.slug))
      .collect();
    const globalDef = candidates.find((d) => d.bookId === undefined);
    if (!globalDef) return null;

    // Get all book-level definitions for this term
    const bookDefs = await ctx.db
      .query("bookDefinitions")
      .withIndex("by_definition_book", (q) =>
        q.eq("definitionId", globalDef._id),
      )
      .collect();

    // Resolve book titles for each bookDefinition
    const bookDefsWithTitles = await Promise.all(
      bookDefs.map(async (bd) => {
        const book = await ctx.db.get(bd.bookId);
        return {
          bookTitle: book?.title ?? "Unknown",
          bookAuthor: book?.author ?? "Unknown",
          description: bd.description,
        };
      }),
    );

    return {
      term: globalDef.term,
      slug: globalDef.slug,
      description: globalDef.description,
      sepUrl: globalDef.sepUrl,
      bookDefinitions: bookDefsWithTitles,
    };
  },
});

// Get all terms defined for a book
export const getBookTerms = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    const chapters = await ctx.db
      .query("chapters")
      .withIndex("by_book_order", (q) => q.eq("bookId", args.bookId))
      .collect();

    const defCounts = new Map<
      string,
      { term: string; slug: string; count: number; hasBookDef: boolean }
    >();

    for (const chapter of chapters) {
      const sections = await ctx.db
        .query("sections")
        .withIndex("by_chapter_order", (q) => q.eq("chapterId", chapter._id))
        .collect();

      for (const section of sections) {
        const occs = await ctx.db
          .query("definitionOccurrences")
          .withIndex("by_section", (q) => q.eq("sectionId", section._id))
          .collect();

        for (const occ of occs) {
          const def = await ctx.db.get(occ.definitionId);
          if (!def) continue;

          const existing = defCounts.get(def.slug);
          if (existing) {
            existing.count++;
          } else {
            // Check if book-level definition exists
            const bookDef = await ctx.db
              .query("bookDefinitions")
              .withIndex("by_definition_book", (q) =>
                q.eq("definitionId", def._id).eq("bookId", args.bookId),
              )
              .first();

            defCounts.set(def.slug, {
              term: def.term,
              slug: def.slug,
              count: 1,
              hasBookDef: !!bookDef,
            });
          }
        }
      }
    }

    return Array.from(defCounts.values()).sort((a, b) =>
      a.term.localeCompare(b.term),
    );
  },
});

// Search definitions by term name
export const searchDefinitions = query({
  args: { searchQuery: v.string() },
  handler: async (ctx, args) => {
    const allDefs = await ctx.db.query("definitions").collect();

    const lowerQuery = args.searchQuery.toLowerCase();
    return allDefs
      .filter(
        (d) =>
          d.bookId === undefined && d.term.toLowerCase().includes(lowerQuery),
      )
      .slice(0, 20)
      .map((d) => ({
        term: d.term,
        slug: d.slug,
        description:
          d.description.slice(0, 100) +
          (d.description.length > 100 ? "..." : ""),
      }));
  },
});

// Look up multiple global definitions by slug in one call
export const batchGetGlobalDefinitions = query({
  args: { slugs: v.array(v.string()) },
  handler: async (ctx, args) => {
    const results: Array<{
      term: string;
      slug: string;
      description: string;
      sepUrl?: string;
    } | null> = [];

    for (const slug of args.slugs) {
      const candidates = await ctx.db
        .query("definitions")
        .withIndex("by_slug", (q) => q.eq("slug", slug))
        .collect();
      const globalDef = candidates.find((d) => d.bookId === undefined);
      if (!globalDef) {
        results.push(null);
      } else {
        results.push({
          term: globalDef.term,
          slug: globalDef.slug,
          description: globalDef.description,
          sepUrl: globalDef.sepUrl,
        });
      }
    }

    return results;
  },
});

// Get overall definition statistics
export const getStats = query({
  args: {},
  handler: async (ctx) => {
    const allDefs = await ctx.db.query("definitions").collect();
    const globalDefs = allDefs.filter((d) => d.bookId === undefined);
    const bookDefs = await ctx.db.query("bookDefinitions").collect();
    const uniqueBooks = new Set(bookDefs.map((bd) => bd.bookId));

    return {
      totalGlobalDefinitions: globalDefs.length,
      totalBookDefinitions: bookDefs.length,
      booksWithDefinitions: uniqueBooks.size,
    };
  },
});
