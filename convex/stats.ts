import { v } from "convex/values";
import { query, mutation, internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";

/**
 * Book stats are recalculated by a chunked, resumable job instead of in one
 * transaction. Summa Theologica, Part I (119 chapters / 1,212 sections / ~7,500
 * definition occurrences) reads roughly four times Convex's 4,096-document
 * per-transaction limit in a single pass, so the old one-shot version threw
 * "Too many reads in a single function execution" and left the book with no
 * stats at all — including every time processing finalized a chapter.
 *
 * Each run of `runBookStatsChunk` resumes from the cursors on its statsJobs
 * row, patches the sections it touches, and then either schedules the next
 * chunk or writes the aggregate onto the book.
 */

// Per-run budgets. Convex allows 4,096 documents and 8 MiB read per
// transaction. Chapters carry rawText and sections carry markdownContent, so
// those get their own caps to bound bytes as well as document count; the
// document budget leaves headroom for the occurrences of an in-flight page.
const MAX_CHAPTERS_PER_RUN = 25;
const MAX_SECTIONS_PER_RUN = 250;
const MAX_DOCS_PER_RUN = 2500;
const SECTION_PAGE_SIZE = 25;

// Definition ids accumulate for the life of the job, so they are sharded to
// stay well under Convex's 8,192-element array and 1 MiB document limits.
const DEFINITION_SHARD_SIZE = 2000;

// A job whose scheduled chunk never ran (a deploy landing mid-run, say) would
// otherwise block every later recalculation of that book.
const STALE_JOB_MS = 10 * 60 * 1000;

/**
 * Where an interrupted walk over an `order`-indexed table left off. Convex
 * allows only one `.paginate()` per function and a chunk needs to walk both
 * chapters and sections, so the walk resumes from the `order` value instead:
 * `skip` is how many documents sharing that exact order were already handled,
 * which keeps the walk correct even if two documents were given the same order.
 */
type OrderCursor = { order: number | null; skip: number };

const START: OrderCursor = { order: null, skip: 0 };

/**
 * Read the next page of an ordered scan. `fetch` must return documents from
 * `order` onward (all of them when `order` is null), in index order, capped at
 * `limit`.
 */
async function readOrderedPage<T extends { order: number }>(
  cursor: OrderCursor,
  pageSize: number,
  fetch: (from: number | null, limit: number) => Promise<T[]>,
): Promise<{ docs: T[]; next: OrderCursor; done: boolean; scanned: number }> {
  const limit = cursor.skip + pageSize;
  const rows = await fetch(cursor.order, limit);
  // Anything before `skip` shares the cursor's order and is already counted.
  const docs = rows.slice(cursor.skip);
  const done = rows.length < limit;
  // `scanned`, not `docs.length`, is what the run's budget pays for.
  const scanned = rows.length;

  if (docs.length === 0) return { docs, next: cursor, done, scanned };

  const lastOrder = docs[docs.length - 1].order;
  const skip = rows.filter((row) => row.order === lastOrder).length;
  return { docs, next: { order: lastOrder, skip }, done, scanned };
}

type DefinitionShard = {
  _id: Id<"statsJobDefinitions">;
  definitionIds: string[];
  definedIds: string[];
};

/**
 * The definitions a job has already resolved, keyed by id and valued by whether
 * the definition has a real description (i.e. is not just an echo of its term).
 * Caching the verdict is what keeps definition reads to one per definition per
 * job rather than one per section that mentions it.
 */
type DefinitionSet = {
  seen: Map<string, boolean>;
  shards: DefinitionShard[];
  added: Map<string, boolean>;
};

async function loadDefinitionSet(
  ctx: MutationCtx,
  jobId: Id<"statsJobs">,
): Promise<DefinitionSet> {
  const docs = await ctx.db
    .query("statsJobDefinitions")
    .withIndex("by_job", (q) => q.eq("jobId", jobId))
    .collect();

  const seen = new Map<string, boolean>();
  const shards: DefinitionShard[] = [];
  for (const doc of docs) {
    const defined = new Set(doc.definedIds);
    for (const id of doc.definitionIds) seen.set(id, defined.has(id));
    shards.push({
      _id: doc._id,
      definitionIds: doc.definitionIds,
      definedIds: doc.definedIds,
    });
  }

  return { seen, shards, added: new Map() };
}

/** Append the ids resolved during this run, opening new shards as needed. */
async function saveDefinitionSet(
  ctx: MutationCtx,
  jobId: Id<"statsJobs">,
  set: DefinitionSet,
) {
  const pending = [...set.added];
  set.added = new Map();

  while (pending.length > 0) {
    let shard = set.shards[set.shards.length - 1];
    if (!shard || shard.definitionIds.length >= DEFINITION_SHARD_SIZE) {
      const shardId = await ctx.db.insert("statsJobDefinitions", {
        jobId,
        definitionIds: [],
        definedIds: [],
      });
      shard = { _id: shardId, definitionIds: [], definedIds: [] };
      set.shards.push(shard);
    }

    const room = DEFINITION_SHARD_SIZE - shard.definitionIds.length;
    for (const [id, defined] of pending.splice(0, room)) {
      shard.definitionIds.push(id);
      if (defined) shard.definedIds.push(id);
    }

    await ctx.db.patch(shard._id, {
      definitionIds: shard.definitionIds,
      definedIds: shard.definedIds,
    });
  }
}

async function deleteDefinitionShards(ctx: MutationCtx, jobId: Id<"statsJobs">) {
  const shards = await ctx.db
    .query("statsJobDefinitions")
    .withIndex("by_job", (q) => q.eq("jobId", jobId))
    .collect();
  for (const shard of shards) {
    await ctx.db.delete(shard._id);
  }
}

/** Cursors and counters for a job that has not looked at anything yet. */
function freshJobState() {
  return {
    chapterCursor: START,
    sectionCursor: START,
    pendingChapterId: undefined,
    pendingChapterCompleted: undefined,
    chapterCount: 0,
    contentChapterCount: 0,
    completedChapterCount: 0,
    sectionCount: 0,
    completedSectionCount: 0,
    restartRequested: false,
    updatedAt: Date.now(),
  };
}

/**
 * Queue a recalculation for a book. If one is already running, flag it to start
 * over when it finishes instead of running a second job alongside it — that
 * coalesces the burst of requests processing makes, one per finalized chapter.
 */
async function enqueue(ctx: MutationCtx, bookId: Id<"books">) {
  const existing = await ctx.db
    .query("statsJobs")
    .withIndex("by_book", (q) => q.eq("bookId", bookId))
    .first();

  if (existing) {
    if (Date.now() - existing.updatedAt <= STALE_JOB_MS) {
      if (!existing.restartRequested) {
        await ctx.db.patch(existing._id, { restartRequested: true });
      }
      return;
    }
    // Stalled job: drop it and start clean.
    await deleteDefinitionShards(ctx, existing._id);
    await ctx.db.delete(existing._id);
  }

  const jobId = await ctx.db.insert("statsJobs", { bookId, ...freshJobState() });
  await ctx.scheduler.runAfter(0, internal.stats.runBookStatsChunk, { jobId });
}

/**
 * Process one chunk of a book's stats recalculation, then schedule the next.
 * Only the final chunk writes the book's aggregate stats, so a book is never
 * left showing a half-counted total.
 */
export const runBookStatsChunk = internalMutation({
  args: { jobId: v.id("statsJobs") },
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.jobId);
    if (!job) return;

    const book = await ctx.db.get(job.bookId);
    if (!book) {
      await deleteDefinitionShards(ctx, job._id);
      await ctx.db.delete(job._id);
      return;
    }

    const definitions = await loadDefinitionSet(ctx, job._id);

    let chapterCursor = job.chapterCursor;
    let sectionCursor = job.sectionCursor;
    let pendingChapterId = job.pendingChapterId;
    let pendingChapterCompleted = job.pendingChapterCompleted ?? false;
    let chapterCount = job.chapterCount;
    let contentChapterCount = job.contentChapterCount;
    let completedChapterCount = job.completedChapterCount;
    let sectionCount = job.sectionCount;
    let completedSectionCount = job.completedSectionCount;

    let chaptersRead = 0;
    let sectionsRead = 0;
    let docsRead = 2 + definitions.shards.length;
    const hasBudget = () =>
      chaptersRead < MAX_CHAPTERS_PER_RUN &&
      sectionsRead < MAX_SECTIONS_PER_RUN &&
      docsRead < MAX_DOCS_PER_RUN;

    let finished = false;

    while (hasBudget()) {
      // Advance to the next chapter when no chapter is mid-flight.
      if (!pendingChapterId) {
        const chapterPage = await readOrderedPage(
          chapterCursor,
          1,
          (from, limit) =>
            ctx.db
              .query("chapters")
              .withIndex("by_book_order", (q) =>
                from === null
                  ? q.eq("bookId", job.bookId)
                  : q.eq("bookId", job.bookId).gte("order", from),
              )
              .take(limit),
        );
        chapterCursor = chapterPage.next;
        chaptersRead += chapterPage.scanned;
        docsRead += chapterPage.scanned;

        const chapter = chapterPage.docs[0];
        if (!chapter) {
          if (chapterPage.done) {
            finished = true;
            break;
          }
          continue;
        }

        chapterCount++;
        // Non-content chapters count toward chapterCount only; their sections
        // are left out of every other total.
        if ((chapter.chapterType ?? "content") !== "content") continue;

        contentChapterCount++;
        const isCompleted =
          chapter.status === "review" || chapter.status === "published";
        if (isCompleted) completedChapterCount++;

        pendingChapterId = chapter._id;
        pendingChapterCompleted = isCompleted;
        sectionCursor = START;
        continue;
      }

      const chapterId = pendingChapterId;
      const sectionPage = await readOrderedPage(
        sectionCursor,
        SECTION_PAGE_SIZE,
        (from, limit) =>
          ctx.db
            .query("sections")
            .withIndex("by_chapter_order", (q) =>
              from === null
                ? q.eq("chapterId", chapterId)
                : q.eq("chapterId", chapterId).gte("order", from),
            )
            .take(limit),
      );
      sectionCursor = sectionPage.next;
      sectionsRead += sectionPage.scanned;
      docsRead += sectionPage.scanned;

      for (const section of sectionPage.docs) {
        sectionCount++;
        if (pendingChapterCompleted) completedSectionCount++;

        const occurrences = await ctx.db
          .query("definitionOccurrences")
          .withIndex("by_section", (q) => q.eq("sectionId", section._id))
          .collect();
        docsRead += occurrences.length;

        const sectionDefIds = new Set(occurrences.map((o) => o.definitionId));
        let sectionDefinedCount = 0;
        for (const defId of sectionDefIds) {
          let defined = definitions.seen.get(defId);
          if (defined === undefined) {
            const def = await ctx.db.get(defId);
            docsRead++;
            defined = def !== null && def.description !== def.term;
            definitions.seen.set(defId, defined);
            definitions.added.set(defId, defined);
          }
          if (defined) sectionDefinedCount++;
        }

        await ctx.db.patch(section._id, {
          definitionCount: sectionDefIds.size,
          definedCount: sectionDefinedCount,
        });
      }

      if (sectionPage.done) {
        pendingChapterId = undefined;
        sectionCursor = START;
      }
    }

    if (!finished) {
      await saveDefinitionSet(ctx, job._id, definitions);
      await ctx.db.patch(job._id, {
        chapterCursor,
        sectionCursor,
        pendingChapterId,
        pendingChapterCompleted,
        chapterCount,
        contentChapterCount,
        completedChapterCount,
        sectionCount,
        completedSectionCount,
        updatedAt: Date.now(),
      });
      await ctx.scheduler.runAfter(0, internal.stats.runBookStatsChunk, {
        jobId: job._id,
      });
      return;
    }

    let definedCount = 0;
    for (const defined of definitions.seen.values()) {
      if (defined) definedCount++;
    }

    await ctx.db.patch(job.bookId, {
      stats: {
        chapterCount,
        contentChapterCount,
        completedChapterCount,
        sectionCount,
        completedSectionCount,
        definitionCount: definitions.seen.size,
        definedCount,
      },
    });

    await deleteDefinitionShards(ctx, job._id);

    // Requests that arrived mid-pass start a fresh pass now, reusing the row so
    // any further requests keep coalescing onto it.
    if (job.restartRequested) {
      await ctx.db.patch(job._id, freshJobState());
      await ctx.scheduler.runAfter(0, internal.stats.runBookStatsChunk, {
        jobId: job._id,
      });
      return;
    }

    await ctx.db.delete(job._id);
  },
});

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

/**
 * Public mutation for admin to recalculate stats for a single book. Returns as
 * soon as the job is queued; the book's stats land once the last chunk runs.
 */
export const recalculateBookStats = mutation({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    await enqueue(ctx, args.bookId);
  },
});

/** Internal mutation callable from processing pipeline. */
export const recalculateBookStatsInternal = internalMutation({
  args: { bookId: v.id("books") },
  handler: async (ctx, args) => {
    await enqueue(ctx, args.bookId);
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
