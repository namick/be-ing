import { v } from "convex/values";
import { mutation, internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireAdmin } from "./auth";
import { internal } from "./_generated/api";

export const startProcessing = mutation({
  args: {
    chapterId: v.id("chapters"),
    requestedBy: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const chapter = await ctx.db.get(args.chapterId);
    if (!chapter) {
      throw new Error("Chapter not found");
    }

    const jobId = await ctx.db.insert("processingJobs", {
      chapterId: args.chapterId,
      status: "pending",
      requestedBy: args.requestedBy,
      startedAt: Date.now(),
    });

    await ctx.db.patch(args.chapterId, { status: "processing" });

    return jobId;
  },
});

export const updateJobStatus = internalMutation({
  args: {
    jobId: v.id("processingJobs"),
    status: v.union(
      v.literal("pending"),
      v.literal("splitting"),
      v.literal("annotating"),
      v.literal("matching_videos"),
      v.literal("completed"),
      v.literal("failed"),
    ),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const patch: Record<string, unknown> = { status: args.status };
    if (args.error !== undefined) {
      patch.error = args.error;
    }
    if (args.status === "completed" || args.status === "failed") {
      patch.completedAt = Date.now();
    }
    await ctx.db.patch(args.jobId, patch);
  },
});

/**
 * Internal mutation for starting processing from the aiProcess action.
 */
export const startProcessingInternal = internalMutation({
  args: {
    chapterId: v.id("chapters"),
    requestedBy: v.string(),
    provider: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const chapter = await ctx.db.get(args.chapterId);
    if (!chapter) {
      throw new Error("Chapter not found");
    }

    const jobId = await ctx.db.insert("processingJobs", {
      chapterId: args.chapterId,
      status: "pending",
      requestedBy: args.requestedBy,
      provider: args.provider,
      startedAt: Date.now(),
    });

    await ctx.db.patch(args.chapterId, { status: "processing" });

    return jobId;
  },
});

/**
 * Look up an existing global definition by slug, or create a new one.
 * Global definitions have no bookId — they're shared across all books.
 * Private definitions (user books) are scoped with bookId.
 */
async function findOrCreateDefinition(
  ctx: MutationCtx,
  def: { term: string; slug: string; description: string; type: "text" | "image"; sepUrl?: string },
  bookId: Id<"books"> | undefined,
): Promise<Id<"definitions">> {
  if (bookId === undefined) {
    // Global definition: look up existing by slug, find the one without bookId
    const candidates = await ctx.db
      .query("definitions")
      .withIndex("by_slug", (q) => q.eq("slug", def.slug))
      .collect();
    const globalDef = candidates.find((d) => d.bookId === undefined);
    if (globalDef) {
      return globalDef._id;
    }
  }
  // Create new definition (global or book-scoped)
  return await ctx.db.insert("definitions", {
    term: def.term,
    slug: def.slug,
    description: def.description,
    type: def.type,
    ...(def.sepUrl !== undefined ? { sepUrl: def.sepUrl } : {}),
    ...(bookId !== undefined ? { bookId } : {}),
  });
}

/**
 * Save sections from the split step (raw text slices, no annotations yet).
 * Returns a map of sectionKey -> sectionId for use in the annotation step.
 */
export const saveSectionsFromSplit = mutation({
  args: {
    chapterId: v.id("chapters"),
    sections: v.array(
      v.object({
        sectionKey: v.string(),
        title: v.string(),
        description: v.string(),
        markdownContent: v.string(),
        order: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const sectionKeyToId: Record<string, string> = {};
    for (const s of args.sections) {
      const sectionId = await ctx.db.insert("sections", {
        chapterId: args.chapterId,
        sectionKey: s.sectionKey,
        title: s.title,
        description: s.description,
        markdownContent: s.markdownContent,
        order: s.order,
      });
      sectionKeyToId[s.sectionKey] = sectionId;
    }
    return sectionKeyToId;
  },
});

/**
 * Create section stubs (metadata only, no content) during the split step.
 * Content is written later by finalizeAnnotations after all windows are processed.
 * Returns a map of sectionKey -> sectionId.
 */
export const createSectionStubs = mutation({
  args: {
    chapterId: v.id("chapters"),
    sections: v.array(
      v.object({
        sectionKey: v.string(),
        title: v.string(),
        description: v.string(),
        order: v.number(),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const sectionKeyToId: Record<string, string> = {};
    for (const s of args.sections) {
      const sectionId = await ctx.db.insert("sections", {
        chapterId: args.chapterId,
        sectionKey: s.sectionKey,
        title: s.title,
        description: s.description,
        markdownContent: "",  // placeholder — filled by finalizeAnnotations
        order: s.order,
      });
      sectionKeyToId[s.sectionKey] = sectionId;
    }
    return sectionKeyToId;
  },
});

/**
 * Write all annotated section content and definitions in one call.
 * Called once after all sliding windows are processed.
 * Replaces per-window saveAnnotationResults for reduced bandwidth.
 */
export const finalizeAnnotations = mutation({
  args: {
    chapterId: v.id("chapters"),
    bookId: v.id("books"),
    sectionKeyToId: v.record(v.string(), v.string()),
    annotatedSections: v.array(
      v.object({
        sectionKey: v.string(),
        markdownContent: v.string(),
      }),
    ),
    definitions: v.array(
      v.object({
        term: v.string(),
        slug: v.string(),
        description: v.string(),
        type: v.union(v.literal("text"), v.literal("image")),
        occurrences: v.array(
          v.object({
            sectionKey: v.string(),
            inContext: v.string(),
            anchorId: v.string(),
          }),
        ),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const book = await ctx.db.get(args.bookId);
    const isPublic = book?.visibility === "public";

    // Write all annotated section content
    for (const as of args.annotatedSections) {
      const sectionId = args.sectionKeyToId[as.sectionKey] as Id<"sections"> | undefined;
      if (sectionId) {
        await ctx.db.patch(sectionId, { markdownContent: as.markdownContent });
      }
    }

    // Find or create all definitions and their occurrences
    for (const def of args.definitions) {
      const definitionId = await findOrCreateDefinition(
        ctx,
        def,
        isPublic ? undefined : args.bookId,
      );

      for (const occ of def.occurrences) {
        const sectionId = args.sectionKeyToId[occ.sectionKey] as Id<"sections"> | undefined;
        if (sectionId) {
          await ctx.db.insert("definitionOccurrences", {
            definitionId,
            sectionId,
            inContext: occ.inContext,
            anchorId: occ.anchorId,
          });
        }
      }
    }

    // Recalculate book stats once (not per window)
    await ctx.scheduler.runAfter(0, internal.stats.recalculateBookStatsInternal, {
      bookId: args.bookId,
    });
  },
});

/**
 * Save annotation results: update section markdownContent with definition links,
 * and create/reuse definitions + occurrences.
 * @deprecated Use createSectionStubs + finalizeAnnotations instead for reduced bandwidth.
 */
export const saveAnnotationResults = mutation({
  args: {
    chapterId: v.id("chapters"),
    bookId: v.id("books"),
    sectionKeyToId: v.record(v.string(), v.string()),
    annotatedSections: v.array(
      v.object({
        sectionKey: v.string(),
        markdownContent: v.string(),
      }),
    ),
    definitions: v.array(
      v.object({
        term: v.string(),
        slug: v.string(),
        description: v.string(),
        type: v.union(v.literal("text"), v.literal("image")),
        occurrences: v.array(
          v.object({
            sectionKey: v.string(),
            inContext: v.string(),
            anchorId: v.string(),
          }),
        ),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const book = await ctx.db.get(args.bookId);
    const isPublic = book?.visibility === "public";

    // Update section markdownContent with annotated text
    for (const as of args.annotatedSections) {
      const sectionId = args.sectionKeyToId[as.sectionKey] as Id<"sections"> | undefined;
      if (sectionId) {
        await ctx.db.patch(sectionId, { markdownContent: as.markdownContent });
      }
    }

    // Find or create definitions and their occurrences
    for (const def of args.definitions) {
      const definitionId = await findOrCreateDefinition(
        ctx,
        def,
        isPublic ? undefined : args.bookId,
      );

      for (const occ of def.occurrences) {
        const sectionId = args.sectionKeyToId[occ.sectionKey] as Id<"sections"> | undefined;
        if (sectionId) {
          await ctx.db.insert("definitionOccurrences", {
            definitionId,
            sectionId,
            inContext: occ.inContext,
            anchorId: occ.anchorId,
          });
        }
      }
    }

    // Stats recalculation deferred to finalizeProcessing (runs once per chapter, not per window)
  },
});

/**
 * Finalize processing: mark chapter as review and job as completed.
 */
export const finalizeProcessing = mutation({
  args: {
    chapterId: v.id("chapters"),
    jobId: v.id("processingJobs"),
  },
  handler: async (ctx, args) => {
    const chapter = await ctx.db.get(args.chapterId);
    await ctx.db.patch(args.chapterId, { status: "review" });
    await ctx.db.patch(args.jobId, {
      status: "completed",
      completedAt: Date.now(),
    });
    // Recalculate book stats after processing completes
    if (chapter) {
      await ctx.scheduler.runAfter(0, internal.stats.recalculateBookStatsInternal, {
        bookId: chapter.bookId,
      });
    }
  },
});

/**
 * Internal mutation to save processing results from the aiProcess action.
 */
export const saveProcessingResultsInternal = internalMutation({
  args: {
    chapterId: v.id("chapters"),
    jobId: v.id("processingJobs"),
    sections: v.array(
      v.object({
        sectionKey: v.string(),
        title: v.string(),
        description: v.string(),
        markdownContent: v.string(),
        videoStyle: v.optional(v.string()),
      }),
    ),
    definitions: v.array(
      v.object({
        term: v.string(),
        slug: v.string(),
        description: v.string(),
        type: v.union(v.literal("text"), v.literal("image")),
        sepUrl: v.optional(v.string()),
        occurrences: v.array(
          v.object({
            sectionKey: v.string(),
            inContext: v.string(),
            anchorId: v.string(),
          }),
        ),
      }),
    ),
    bookId: v.id("books"),
  },
  handler: async (ctx, args) => {
    // Determine if this is a public or private book
    const book = await ctx.db.get(args.bookId);
    const isPublic = book?.visibility === "public";

    // Create section records and build a map of sectionKey -> sectionId
    const sectionKeyToId = new Map<string, Id<"sections">>();
    const sectionIds = [];
    for (let i = 0; i < args.sections.length; i++) {
      const s = args.sections[i];
      const sectionId = await ctx.db.insert("sections", {
        chapterId: args.chapterId,
        sectionKey: s.sectionKey,
        title: s.title,
        description: s.description,
        markdownContent: s.markdownContent,
        order: i,
        ...(s.videoStyle ? { videoStyle: s.videoStyle, aiSuggestedVideoStyle: s.videoStyle } : {}),
      });
      sectionKeyToId.set(s.sectionKey, sectionId);
      sectionIds.push(sectionId);
    }

    // Find or create definitions and their occurrences
    // Public books use global definitions (no bookId); private books use scoped definitions
    for (const def of args.definitions) {
      const definitionId = await findOrCreateDefinition(
        ctx,
        def,
        isPublic ? undefined : args.bookId,
      );

      for (const occ of def.occurrences) {
        const sectionId = sectionKeyToId.get(occ.sectionKey);
        if (sectionId) {
          await ctx.db.insert("definitionOccurrences", {
            definitionId,
            sectionId,
            inContext: occ.inContext,
            anchorId: occ.anchorId,
          });
        }
      }
    }

    // Update chapter status to review
    await ctx.db.patch(args.chapterId, { status: "review" });

    // Update job status to completed
    await ctx.db.patch(args.jobId, {
      status: "completed",
      completedAt: Date.now(),
    });

    // Recalculate book stats
    await ctx.scheduler.runAfter(0, internal.stats.recalculateBookStatsInternal, {
      bookId: args.bookId,
    });
  },
});

/**
 * Internal query to mark a chapter as failed (revert to draft).
 */
export const revertChapterToDraft = internalMutation({
  args: { chapterId: v.id("chapters") },
  handler: async (ctx, args) => {
    const chapter = await ctx.db.get(args.chapterId);
    if (chapter && chapter.status === "processing") {
      await ctx.db.patch(args.chapterId, { status: "draft" });
    }
  },
});

export const saveProcessingResults = mutation({
  args: {
    chapterId: v.id("chapters"),
    jobId: v.id("processingJobs"),
    sections: v.array(
      v.object({
        sectionKey: v.string(),
        title: v.string(),
        description: v.string(),
        markdownContent: v.string(),
        videoStyle: v.optional(v.string()),
      }),
    ),
    definitions: v.array(
      v.object({
        term: v.string(),
        slug: v.string(),
        description: v.string(),
        type: v.union(v.literal("text"), v.literal("image")),
        sepUrl: v.optional(v.string()),
        occurrences: v.array(
          v.object({
            sectionKey: v.string(),
            inContext: v.string(),
            anchorId: v.string(),
          }),
        ),
      }),
    ),
    bookId: v.id("books"),
  },
  handler: async (ctx, args) => {
    // Determine if this is a public or private book
    const book = await ctx.db.get(args.bookId);
    const isPublic = book?.visibility === "public";

    // Create section records and build a map of sectionKey -> sectionId
    const sectionKeyToId = new Map<string, Id<"sections">>();
    const sectionIds = [];
    for (let i = 0; i < args.sections.length; i++) {
      const s = args.sections[i];
      const sectionId = await ctx.db.insert("sections", {
        chapterId: args.chapterId,
        sectionKey: s.sectionKey,
        title: s.title,
        description: s.description,
        markdownContent: s.markdownContent,
        order: i,
        ...(s.videoStyle ? { videoStyle: s.videoStyle, aiSuggestedVideoStyle: s.videoStyle } : {}),
      });
      sectionKeyToId.set(s.sectionKey, sectionId);
      sectionIds.push(sectionId);
    }

    // Find or create definitions and their occurrences
    // Public books use global definitions (no bookId); private books use scoped definitions
    for (const def of args.definitions) {
      const definitionId = await findOrCreateDefinition(
        ctx,
        def,
        isPublic ? undefined : args.bookId,
      );

      for (const occ of def.occurrences) {
        const sectionId = sectionKeyToId.get(occ.sectionKey);
        if (sectionId) {
          await ctx.db.insert("definitionOccurrences", {
            definitionId,
            sectionId,
            inContext: occ.inContext,
            anchorId: occ.anchorId,
          });
        }
      }
    }

    // Update chapter status to review
    await ctx.db.patch(args.chapterId, { status: "review" });

    // Update job status to completed
    await ctx.db.patch(args.jobId, {
      status: "completed",
      completedAt: Date.now(),
    });

    // Recalculate book stats
    await ctx.scheduler.runAfter(0, internal.stats.recalculateBookStatsInternal, {
      bookId: args.bookId,
    });
  },
});

export const approveChapter = mutation({
  args: {
    chapterId: v.id("chapters"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const chapter = await ctx.db.get(args.chapterId);
    if (!chapter) {
      throw new Error("Chapter not found");
    }
    if (chapter.status !== "review") {
      throw new Error(
        `Cannot approve chapter with status "${chapter.status}". Must be in "review" status.`,
      );
    }
    await ctx.db.patch(args.chapterId, { status: "published" });
  },
});

export const rejectChapter = mutation({
  args: {
    chapterId: v.id("chapters"),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const chapter = await ctx.db.get(args.chapterId);
    if (!chapter) {
      throw new Error("Chapter not found");
    }

    // Delete all sections for this chapter, collecting affected definition IDs
    const sections = await ctx.db
      .query("sections")
      .withIndex("by_chapter_order", (q) => q.eq("chapterId", args.chapterId))
      .collect();

    const affectedDefinitionIds = new Set<Id<"definitions">>();

    for (const section of sections) {
      // Delete all definition occurrences for this section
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

    // Clean up orphaned definitions (no remaining occurrences)
    // Global definitions shared by other books will still have occurrences and are preserved
    for (const defId of affectedDefinitionIds) {
      const remainingOccs = await ctx.db
        .query("definitionOccurrences")
        .withIndex("by_definition", (q) => q.eq("definitionId", defId))
        .first();

      if (!remainingOccs) {
        await ctx.db.delete(defId);
      }
    }

    // Reset chapter status to draft
    await ctx.db.patch(args.chapterId, { status: "draft" });
  },
});
