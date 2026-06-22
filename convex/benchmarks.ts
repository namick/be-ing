import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { requireAdmin } from "./auth";

/**
 * Benchmarking backend.
 *
 * Writes that come from the local Node harness (route handler / CLI) follow the
 * unauthenticated convention used in convex/cli.ts — no auth, runs locally.
 *
 * The grading write (setGrade) is called from the admin UI and gates with
 * requireAdmin. Reads are left open to match the existing admin reads in
 * convex/review.ts, which do not gate queries.
 */

// ---------------------------------------------------------------------------
// Writes from local Node (route handler / CLI)
// ---------------------------------------------------------------------------

// no auth — invoked from local Node, like convex/cli.ts
export const createGroup = mutation({
  args: {
    label: v.string(),
    promptId: v.string(),
    inputKind: v.union(
      v.literal("chapter"),
      v.literal("book"),
      v.literal("fixture"),
    ),
    chapterId: v.optional(v.id("chapters")),
    bookId: v.optional(v.id("books")),
    fixtureId: v.optional(v.string()),
    createdBy: v.string(),
  },
  returns: v.id("benchmarkGroups"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("benchmarkGroups", {
      label: args.label,
      promptId: args.promptId,
      inputKind: args.inputKind,
      chapterId: args.chapterId,
      bookId: args.bookId,
      fixtureId: args.fixtureId,
      createdBy: args.createdBy,
      status: "running",
    });
  },
});

// no auth — invoked from local Node, like convex/cli.ts
export const startRun = mutation({
  args: {
    groupId: v.id("benchmarkGroups"),
    provider: v.string(),
    model: v.string(),
    promptId: v.string(),
    fixtureId: v.optional(v.string()),
  },
  returns: v.id("benchmarkRuns"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("benchmarkRuns", {
      groupId: args.groupId,
      provider: args.provider,
      model: args.model,
      promptId: args.promptId,
      fixtureId: args.fixtureId,
      status: "running",
    });
  },
});

// no auth — invoked from local Node, like convex/cli.ts
export const completeRun = mutation({
  args: {
    runId: v.id("benchmarkRuns"),
    inputTokens: v.number(),
    outputTokens: v.number(),
    cacheReadTokens: v.optional(v.number()),
    cacheWriteTokens: v.optional(v.number()),
    reasoningTokens: v.optional(v.number()),
    totalTokens: v.number(),
    turns: v.number(),
    durationMs: v.number(),
    reportedCostUsd: v.optional(v.number()),
    estCostUsd: v.optional(v.number()),
    promptText: v.string(),
    replyText: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.runId, {
      status: "completed",
      inputTokens: args.inputTokens,
      outputTokens: args.outputTokens,
      cacheReadTokens: args.cacheReadTokens,
      cacheWriteTokens: args.cacheWriteTokens,
      reasoningTokens: args.reasoningTokens,
      totalTokens: args.totalTokens,
      turns: args.turns,
      durationMs: args.durationMs,
      reportedCostUsd: args.reportedCostUsd,
      estCostUsd: args.estCostUsd,
      promptChars: args.promptText.length,
      replyChars: args.replyText.length,
    });
    await ctx.db.insert("benchmarkRunTexts", {
      runId: args.runId,
      promptText: args.promptText,
      replyText: args.replyText,
    });
    return null;
  },
});

// no auth — invoked from local Node, like convex/cli.ts
export const failRun = mutation({
  args: {
    runId: v.id("benchmarkRuns"),
    error: v.string(),
    promptText: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const updates: {
      status: "failed";
      error: string;
      promptChars?: number;
    } = {
      status: "failed",
      error: args.error,
    };
    if (args.promptText !== undefined) {
      updates.promptChars = args.promptText.length;
    }
    await ctx.db.patch(args.runId, updates);

    if (args.promptText !== undefined) {
      await ctx.db.insert("benchmarkRunTexts", {
        runId: args.runId,
        promptText: args.promptText,
      });
    }
    return null;
  },
});

// no auth — invoked from local Node, like convex/cli.ts
export const setGroupStatus = mutation({
  args: {
    groupId: v.id("benchmarkGroups"),
    status: v.union(
      v.literal("running"),
      v.literal("completed"),
      v.literal("failed"),
    ),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.groupId, { status: args.status });
    return null;
  },
});

// ---------------------------------------------------------------------------
// Write from the admin UI (Clerk-authed)
// ---------------------------------------------------------------------------

export const setGrade = mutation({
  args: {
    runId: v.id("benchmarkRuns"),
    grade: v.number(),
    gradeNote: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.get(args.runId);
    if (!existing) throw new Error("Run not found");
    await ctx.db.patch(args.runId, {
      grade: args.grade,
      gradeNote: args.gradeNote,
    });
    return null;
  },
});

// ---------------------------------------------------------------------------
// Reads (admin UI) — left open to match convex/review.ts query convention
// ---------------------------------------------------------------------------

const benchmarkGroupValidator = v.object({
  _id: v.id("benchmarkGroups"),
  _creationTime: v.number(),
  label: v.string(),
  promptId: v.string(),
  inputKind: v.union(
    v.literal("chapter"),
    v.literal("book"),
    v.literal("fixture"),
  ),
  chapterId: v.optional(v.id("chapters")),
  bookId: v.optional(v.id("books")),
  fixtureId: v.optional(v.string()),
  createdBy: v.string(),
  status: v.union(
    v.literal("running"),
    v.literal("completed"),
    v.literal("failed"),
  ),
});

const benchmarkRunValidator = v.object({
  _id: v.id("benchmarkRuns"),
  _creationTime: v.number(),
  groupId: v.id("benchmarkGroups"),
  provider: v.string(),
  model: v.string(),
  promptId: v.string(),
  fixtureId: v.optional(v.string()),
  status: v.union(
    v.literal("pending"),
    v.literal("running"),
    v.literal("completed"),
    v.literal("failed"),
  ),
  error: v.optional(v.string()),
  inputTokens: v.optional(v.number()),
  outputTokens: v.optional(v.number()),
  cacheReadTokens: v.optional(v.number()),
  cacheWriteTokens: v.optional(v.number()),
  reasoningTokens: v.optional(v.number()),
  totalTokens: v.optional(v.number()),
  turns: v.optional(v.number()),
  durationMs: v.optional(v.number()),
  reportedCostUsd: v.optional(v.number()),
  estCostUsd: v.optional(v.number()),
  promptChars: v.optional(v.number()),
  replyChars: v.optional(v.number()),
  grade: v.optional(v.number()),
  gradeNote: v.optional(v.string()),
});

export const listGroups = query({
  args: {},
  returns: v.array(benchmarkGroupValidator),
  handler: async (ctx) => {
    return await ctx.db.query("benchmarkGroups").order("desc").take(50);
  },
});

export const getGroupRuns = query({
  args: { groupId: v.id("benchmarkGroups") },
  returns: v.array(benchmarkRunValidator),
  handler: async (ctx, args) => {
    return await ctx.db
      .query("benchmarkRuns")
      .withIndex("by_group", (q) => q.eq("groupId", args.groupId))
      .collect();
  },
});

export const getRunText = query({
  args: { runId: v.id("benchmarkRuns") },
  returns: v.union(
    v.object({
      _id: v.id("benchmarkRunTexts"),
      _creationTime: v.number(),
      runId: v.id("benchmarkRuns"),
      promptText: v.string(),
      replyText: v.optional(v.string()),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    return await ctx.db
      .query("benchmarkRunTexts")
      .withIndex("by_run", (q) => q.eq("runId", args.runId))
      .first();
  },
});

export const getFixtureHistory = query({
  args: { fixtureId: v.string() },
  returns: v.array(benchmarkRunValidator),
  handler: async (ctx, args) => {
    return await ctx.db
      .query("benchmarkRuns")
      .withIndex("by_fixture", (q) => q.eq("fixtureId", args.fixtureId))
      .order("desc")
      .collect();
  },
});

// Recent completed runs across all groups, for the model leaderboard. Returns
// metrics only (no text); the UI aggregates by model client-side.
export const listRecentRuns = query({
  args: { limit: v.optional(v.number()) },
  returns: v.array(benchmarkRunValidator),
  handler: async (ctx, args) => {
    const runs = await ctx.db
      .query("benchmarkRuns")
      .order("desc")
      .take(args.limit ?? 500);
    return runs.filter((r) => r.status === "completed");
  },
});

// ---------------------------------------------------------------------------
// Input fetch for the harness
// ---------------------------------------------------------------------------

export const getChapterForBenchmark = query({
  args: { chapterId: v.id("chapters") },
  returns: v.object({
    rawText: v.string(),
    book: v.object({
      title: v.string(),
      author: v.string(),
      structureType: v.optional(
        v.union(
          v.literal("chapters"),
          v.literal("books"),
          v.literal("dialogues"),
          v.literal("letters"),
          v.literal("meditations"),
          v.literal("aphorisms"),
          v.literal("propositions"),
          v.literal("continuous"),
        ),
      ),
    }),
  }),
  handler: async (ctx, args) => {
    const chapter = await ctx.db.get(args.chapterId);
    if (!chapter) throw new Error("Chapter not found");
    if (!chapter.rawText) {
      throw new Error("Chapter has no raw text to benchmark");
    }
    const book = await ctx.db.get(chapter.bookId);
    if (!book) throw new Error("Book not found");
    return {
      rawText: chapter.rawText,
      book: {
        title: book.title,
        author: book.author,
        structureType: book.structureType,
      },
    };
  },
});
