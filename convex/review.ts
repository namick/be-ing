import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { requireAdmin } from "./auth";

export const getBookReviews = query({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("bookReviews")
      .withIndex("by_book", (q) => q.eq("bookId", args.bookId))
      .collect();
  },
});

export const getChapterReview = query({
  args: { chapterId: v.id("chapters") },
  handler: async (ctx, args) => {
    const chapter = await ctx.db.get(args.chapterId);
    if (!chapter) return null;

    const book = await ctx.db.get(chapter.bookId);

    // Get all sections ordered
    const sections = await ctx.db
      .query("sections")
      .withIndex("by_chapter_order", (q) => q.eq("chapterId", args.chapterId))
      .collect();

    // For each section, get definition occurrences with their definitions
    const sectionsWithDefinitions = await Promise.all(
      sections.map(async (section) => {
        const occurrences = await ctx.db
          .query("definitionOccurrences")
          .withIndex("by_section", (q) => q.eq("sectionId", section._id))
          .collect();

        const definitionOccurrences = await Promise.all(
          occurrences.map(async (occ) => {
            const definition = await ctx.db.get(occ.definitionId);
            return {
              ...occ,
              definition: definition
                ? {
                    _id: definition._id,
                    term: definition.term,
                    slug: definition.slug,
                    description: definition.description,
                    type: definition.type,
                  }
                : null,
            };
          }),
        );

        return {
          ...section,
          definitionOccurrences: definitionOccurrences.filter(
            (d) => d.definition !== null,
          ),
        };
      }),
    );

    // Get latest processing job for this chapter
    const processingJobs = await ctx.db
      .query("processingJobs")
      .withIndex("by_chapter", (q) => q.eq("chapterId", args.chapterId))
      .collect();
    const latestJob =
      processingJobs.length > 0
        ? processingJobs[processingJobs.length - 1]
        : null;

    return {
      chapter,
      book,
      sections: sectionsWithDefinitions,
      processingJob: latestJob,
    };
  },
});

export const getProcessingStatus = query({
  args: { chapterId: v.id("chapters") },
  handler: async (ctx, args) => {
    const jobs = await ctx.db
      .query("processingJobs")
      .withIndex("by_chapter", (q) => q.eq("chapterId", args.chapterId))
      .collect();

    if (jobs.length === 0) return null;

    // Return the most recent job (last in the list since they're ordered by creation time)
    return jobs[jobs.length - 1];
  },
});

export const updateSection = mutation({
  args: {
    sectionId: v.id("sections"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    markdownContent: v.optional(v.string()),
    sectionKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { sectionId, ...fields } = args;
    const existing = await ctx.db.get(sectionId);
    if (!existing) throw new Error("Section not found");

    const updates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        updates[key] = value;
      }
    }

    await ctx.db.patch(sectionId, updates);
    return sectionId;
  },
});

export const updateDefinitionOccurrence = mutation({
  args: {
    occurrenceId: v.id("definitionOccurrences"),
    inContext: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { occurrenceId, ...fields } = args;
    const existing = await ctx.db.get(occurrenceId);
    if (!existing) throw new Error("Definition occurrence not found");

    const updates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        updates[key] = value;
      }
    }

    await ctx.db.patch(occurrenceId, updates);
    return occurrenceId;
  },
});

export const updateDefinition = mutation({
  args: {
    definitionId: v.id("definitions"),
    term: v.optional(v.string()),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { definitionId, ...fields } = args;
    const existing = await ctx.db.get(definitionId);
    if (!existing) throw new Error("Definition not found");

    const updates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined) {
        updates[key] = value;
      }
    }

    await ctx.db.patch(definitionId, updates);
    return definitionId;
  },
});

export const removeSection = mutation({
  args: {
    sectionId: v.id("sections"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const section = await ctx.db.get(args.sectionId);
    if (!section) throw new Error("Section not found");

    // Delete all definition occurrences for this section
    const occurrences = await ctx.db
      .query("definitionOccurrences")
      .withIndex("by_section", (q) => q.eq("sectionId", args.sectionId))
      .collect();

    for (const occ of occurrences) {
      await ctx.db.delete(occ._id);
    }

    // Delete the section itself
    await ctx.db.delete(args.sectionId);
  },
});

export const removeDefinitionOccurrence = mutation({
  args: {
    occurrenceId: v.id("definitionOccurrences"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const occurrence = await ctx.db.get(args.occurrenceId);
    if (!occurrence) throw new Error("Definition occurrence not found");

    await ctx.db.delete(args.occurrenceId);
  },
});
