import { v } from "convex/values";
import { mutation, internalMutation } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireAdmin } from "./auth";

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
      v.literal("identifying_terms"),
      v.literal("generating_definitions"),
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
  ctx: { db: any },
  def: { term: string; slug: string; description: string; type: "text" | "image"; sepUrl?: string },
  bookId: Id<"books"> | undefined,
): Promise<Id<"definitions">> {
  if (bookId === undefined) {
    // Global definition: look up existing by slug, find the one without bookId
    const candidates = await ctx.db
      .query("definitions")
      .withIndex("by_slug", (q: any) => q.eq("slug", def.slug))
      .collect();
    const globalDef = candidates.find((d: any) => d.bookId === undefined);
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
 * Look up an existing book-level definition, or create a new one.
 * Book definitions capture how a specific author uses a term in a specific book.
 */
async function findOrCreateBookDefinition(
  ctx: { db: any },
  definitionId: Id<"definitions">,
  bookId: Id<"books">,
  description: string,
): Promise<Id<"bookDefinitions">> {
  const existing = await ctx.db
    .query("bookDefinitions")
    .withIndex("by_definition_book", (q: any) =>
      q.eq("definitionId", definitionId).eq("bookId", bookId),
    )
    .first();
  if (existing) {
    return existing._id;
  }
  return await ctx.db.insert("bookDefinitions", {
    definitionId,
    bookId,
    description,
  });
}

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
      }),
    ),
    definitions: v.array(
      v.object({
        term: v.string(),
        slug: v.string(),
        description: v.string(),
        type: v.union(v.literal("text"), v.literal("image")),
        bookDescription: v.optional(v.string()),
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

      // If a book-level description is provided, create/find a bookDefinition
      if (def.bookDescription) {
        await findOrCreateBookDefinition(
          ctx,
          definitionId,
          args.bookId,
          def.bookDescription,
        );
      }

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
      }),
    ),
    definitions: v.array(
      v.object({
        term: v.string(),
        slug: v.string(),
        description: v.string(),
        type: v.union(v.literal("text"), v.literal("image")),
        bookDescription: v.optional(v.string()),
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

      // If a book-level description is provided, create/find a bookDefinition
      if (def.bookDescription) {
        await findOrCreateBookDefinition(
          ctx,
          definitionId,
          args.bookId,
          def.bookDescription,
        );
      }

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
        // Also delete any bookDefinitions for this orphaned definition
        const bookDefs = await ctx.db
          .query("bookDefinitions")
          .withIndex("by_definition_book", (q) => q.eq("definitionId", defId))
          .collect();
        for (const bd of bookDefs) {
          await ctx.db.delete(bd._id);
        }
        await ctx.db.delete(defId);
      }
    }

    // Reset chapter status to draft
    await ctx.db.patch(args.chapterId, { status: "draft" });
  },
});
