/**
 * Shared benchmark core — used by BOTH triggers (the Next.js route handler and
 * the CLI). Resolves the input, interpolates the exact production prompt, then
 * runs each provider/model sequentially through the same AgentRunner the
 * pipeline uses, writing telemetry to Convex as it goes.
 *
 * The Convex writes here follow the unauthenticated local-Node convention used
 * in convex/cli.ts (no auth on createGroup/startRun/completeRun/...). This is
 * intended to run from local Node only.
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { createAgentRunner } from "../ai/runners/factory";
import { ALL_PROMPTS, interpolate } from "../ai/prompts";
import { getTask } from "./tasks";
import { estCostUsd } from "./pricing";

export type ProviderSpec = { provider: string; model: string };

export type RunBenchmarkOptions = {
  /** Reuse a pre-created group (so a trigger can return its id immediately). */
  groupId?: Id<"benchmarkGroups">;
  promptId: string;
  inputKind: "chapter" | "book" | "fixture";
  chapterId?: string;
  bookId?: string;
  fixtureId?: string;
  providers: ProviderSpec[];
  createdBy: string;
  label?: string;
  /** Reuse a client across many runs (e.g. runSuite). */
  client?: ConvexHttpClient;
};

function makeClient(client?: ConvexHttpClient): ConvexHttpClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) {
    throw new Error("Missing NEXT_PUBLIC_CONVEX_URL environment variable.");
  }
  return new ConvexHttpClient(url);
}

/**
 * Run one benchmark comparison: a single prompt + input across N providers.
 * Returns the group id (created here unless one was passed in).
 */
export async function runBenchmark(
  opts: RunBenchmarkOptions,
): Promise<Id<"benchmarkGroups">> {
  const client = makeClient(opts.client);

  const task = getTask(opts.promptId);
  if (!task) {
    throw new Error(
      `No benchmark task registered for promptId "${opts.promptId}". ` +
        `Add it to src/lib/benchmark/tasks.ts.`,
    );
  }

  const promptDef = ALL_PROMPTS.find((p) => p.id === opts.promptId);
  if (!promptDef) {
    throw new Error(`No PromptDefinition found for promptId "${opts.promptId}".`);
  }

  if (!task.validInputKinds.includes(opts.inputKind)) {
    throw new Error(
      `Prompt "${opts.promptId}" does not accept inputKind "${opts.inputKind}". ` +
        `Valid: ${task.validInputKinds.join(", ")}.`,
    );
  }

  // ── Resolve the input into a task context + a human label ─────────────────
  const ctx: Parameters<typeof task.buildVars>[0] = {};
  let inputLabel = "";

  if (opts.inputKind === "chapter") {
    if (!opts.chapterId) throw new Error("chapterId required for chapter input.");
    const chapter = await client.query(api.benchmarks.getChapterForBenchmark, {
      chapterId: opts.chapterId as Id<"chapters">,
    });
    ctx.chapter = chapter;
    inputLabel = `${chapter.book.title} (chapter)`;
  } else if (opts.inputKind === "fixture") {
    if (!opts.fixtureId) throw new Error("fixtureId required for fixture input.");
    const fixture = await client.query(api.benchmarks.getFixtureBySlug, {
      slug: opts.fixtureId,
    });
    if (!fixture) throw new Error(`Unknown fixtureId "${opts.fixtureId}".`);
    ctx.fixture = {
      id: fixture.slug,
      suite: fixture.suite,
      promptId: fixture.promptId,
      label: fixture.label,
      vars: fixture.vars,
    };
    inputLabel = `fixture ${fixture.slug}`;
  } else {
    // book
    if (!opts.bookId) throw new Error("bookId required for book input.");
    inputLabel = "book";
    // Book-level inputs are declared per-task via buildVars(ctx.book); no task
    // currently uses them, so we leave ctx.book unset and rely on buildVars to
    // throw a clear error if a book-only task is added without a fetch here.
  }

  const vars = task.buildVars(ctx);
  const exactPrompt = interpolate(promptDef.template, vars);

  // ── Create (or reuse) the group ───────────────────────────────────────────
  const label = opts.label ?? `${opts.promptId} — ${inputLabel}`;
  const groupId =
    opts.groupId ??
    (await client.mutation(api.benchmarks.createGroup, {
      label,
      promptId: opts.promptId,
      inputKind: opts.inputKind,
      chapterId: opts.chapterId
        ? (opts.chapterId as Id<"chapters">)
        : undefined,
      bookId: opts.bookId ? (opts.bookId as Id<"books">) : undefined,
      fixtureId: opts.fixtureId,
      createdBy: opts.createdBy,
    }));

  // ── Run each provider sequentially ────────────────────────────────────────
  for (const { provider, model } of opts.providers) {
    const runId = await client.mutation(api.benchmarks.startRun, {
      groupId,
      provider,
      model,
      promptId: opts.promptId,
      fixtureId: opts.fixtureId,
    });

    try {
      const runner = createAgentRunner(provider, model);
      const r = await runner.run(exactPrompt, {
        systemPrompt: task.systemPrompt,
        maxTurns: task.maxTurns,
        label: `bench:${provider}:${model}`,
      });

      const est = estCostUsd(r.usage, model);

      await client.mutation(api.benchmarks.completeRun, {
        runId,
        inputTokens: r.usage.inputTokens,
        outputTokens: r.usage.outputTokens,
        cacheReadTokens: r.usage.cacheReadTokens,
        cacheWriteTokens: r.usage.cacheWriteTokens,
        reasoningTokens: r.usage.reasoningTokens,
        totalTokens: r.usage.totalTokens,
        turns: r.turns,
        durationMs: r.durationMs,
        reportedCostUsd: r.costUsd,
        estCostUsd: est,
        promptText: exactPrompt,
        replyText: r.finalText,
      });
    } catch (e) {
      await client.mutation(api.benchmarks.failRun, {
        runId,
        error: String(e),
        promptText: exactPrompt,
      });
    }
  }

  await client.mutation(api.benchmarks.setGroupStatus, {
    groupId,
    status: "completed",
  });

  return groupId;
}

export type RunSuiteOptions = {
  suite: string;
  providers: ProviderSpec[];
  createdBy: string;
  client?: ConvexHttpClient;
};

/**
 * Run every fixture in a suite as its own group (one comparison per fixture).
 * Returns the group ids in fixture order.
 */
export async function runSuite(
  opts: RunSuiteOptions,
): Promise<Id<"benchmarkGroups">[]> {
  const client = makeClient(opts.client);
  const fixtures = await client.query(api.benchmarks.listFixturesBySuite, {
    suite: opts.suite,
  });
  if (fixtures.length === 0) {
    throw new Error(`No fixtures found in suite "${opts.suite}".`);
  }

  const groupIds: Id<"benchmarkGroups">[] = [];
  for (const fixture of fixtures) {
    const groupId = await runBenchmark({
      promptId: fixture.promptId,
      inputKind: "fixture",
      fixtureId: fixture.slug,
      providers: opts.providers,
      createdBy: opts.createdBy,
      label: `${fixture.promptId} — ${fixture.label}`,
      client,
    });
    groupIds.push(groupId);
  }

  return groupIds;
}
