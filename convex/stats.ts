import { v } from "convex/values";
import { query, mutation, internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";

/**
 * Recalculate cached stats for a single book.
 * Updates per-section definitionCount/definedCount and the book aggregate stats object.
 */
async function recalculate(ctx: MutationCtx, bookId: Id<"books">) {
  const book = await ctx.db.get(bookId);
  if (!book) return;

  const chapters = await ctx.db
    .query("chapters")
    .withIndex("by_book_order", (q) => q.eq("bookId", bookId))
    .collect();

  let chapterCount = 0;
  let contentChapterCount = 0;
  let completedChapterCount = 0;
  let sectionCount = 0;
  let completedSectionCount = 0;
  const allDefinitionIds = new Set<Id<"definitions">>();

  for (const chapter of chapters) {
    chapterCount++;
    const isContent = (chapter.chapterType ?? "content") === "content";
    if (isContent) contentChapterCount++;

    // Skip non-content chapters for stats
    if (!isContent) continue;

    const isCompleted = chapter.status === "review" || chapter.status === "published";
    if (isCompleted) completedChapterCount++;

    const sections = await ctx.db
      .query("sections")
      .withIndex("by_chapter_order", (q) => q.eq("chapterId", chapter._id))
      .collect();

    for (const section of sections) {
      sectionCount++;
      if (isCompleted) completedSectionCount++;

      const occurrences = await ctx.db
        .query("definitionOccurrences")
        .withIndex("by_section", (q) => q.eq("sectionId", section._id))
        .collect();

      // Collect unique definition IDs for this section
      const sectionDefIds = new Set<Id<"definitions">>();
      for (const occ of occurrences) {
        sectionDefIds.add(occ.definitionId);
        allDefinitionIds.add(occ.definitionId);
      }

      // Count how many of this section's definitions have real descriptions
      let sectionDefinedCount = 0;
      for (const defId of sectionDefIds) {
        const def = await ctx.db.get(defId);
        if (def && def.description !== def.term) {
          sectionDefinedCount++;
        }
      }

      // Update per-section stats
      await ctx.db.patch(section._id, {
        definitionCount: sectionDefIds.size,
        definedCount: sectionDefinedCount,
      });
    }
  }

  // Count aggregate definition stats for the book
  let definedCount = 0;
  for (const defId of allDefinitionIds) {
    const def = await ctx.db.get(defId);
    if (def && def.description !== def.term) {
      definedCount++;
    }
  }

  await ctx.db.patch(bookId, {
    stats: {
      chapterCount,
      contentChapterCount,
      completedChapterCount,
      sectionCount,
      completedSectionCount,
      definitionCount: allDefinitionIds.size,
      definedCount,
    },
  });
}

/** Get detailed chapter/section breakdown for a book's expanded stats view. */
export const getBookDetails = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    const book = await ctx.db.get(args.bookId);
    if (!book) return null;

    const chapters = await ctx.db
      .query("chapters")
      .withIndex("by_book_order", (q) => q.eq("bookId", args.bookId))
      .collect();

    const result = [];
    for (const chapter of chapters) {
      const chapterType = chapter.chapterType ?? "content";
      const isContent = chapterType === "content";

      const sections = await ctx.db
        .query("sections")
        .withIndex("by_chapter_order", (q) => q.eq("chapterId", chapter._id))
        .collect();

      const sectionData = sections.map((s) => ({
        _id: s._id,
        sectionKey: s.sectionKey,
        title: s.title ?? s.sectionKey,
        definitionCount: s.definitionCount ?? 0,
        definedCount: s.definedCount ?? 0,
      }));

      const chapterDefCount = isContent
        ? sectionData.reduce((sum, s) => sum + s.definitionCount, 0)
        : 0;
      const chapterDefinedCount = isContent
        ? sectionData.reduce((sum, s) => sum + s.definedCount, 0)
        : 0;

      result.push({
        _id: chapter._id,
        title: chapter.title,
        slug: chapter.slug,
        order: chapter.order,
        status: chapter.status,
        chapterType,
        definitionCount: chapterDefCount,
        definedCount: chapterDefinedCount,
        sections: isContent ? sectionData : [],
      });
    }

    return {
      bookSlug: book.slug,
      chapters: result,
    };
  },
});

/** Public mutation for admin to recalculate stats for a single book. */
export const recalculateBookStats = mutation({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    await recalculate(ctx, args.bookId);
  },
});

/** Internal mutation callable from processing pipeline. */
export const recalculateBookStatsInternal = internalMutation({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    await recalculate(ctx, args.bookId);
  },
});

/** Recalculate stats for ALL books. Schedules each book separately to stay within Convex limits. */
export const recalculateAllBookStats = mutation({
  args: {},
  handler: async (ctx) => {
    const books = await ctx.db.query("books").collect();
    for (const book of books) {
      await ctx.scheduler.runAfter(0, internal.stats.recalculateBookStatsInternal, {
        bookId: book._id,
      });
    }
  },
});
