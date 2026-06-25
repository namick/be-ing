#!/usr/bin/env npx tsx

/**
 * Benchmark trigger (CLI).
 *
 * Runs one prompt across multiple providers and prints a comparison table.
 * Uses the same shared core (src/lib/benchmark/run-benchmark.ts) as the route
 * handler, so CLI and UI benchmarks are identical and production-faithful.
 *
 * Usage:
 *   pnpm benchmark --prompt <id> --fixture <id>   --providers <list> [--label "..."]
 *   pnpm benchmark --prompt <id> --chapter <id>   --providers <list> [--label "..."]
 *   pnpm benchmark --prompt <id> --book <id>      --providers <list> [--label "..."]
 *   pnpm benchmark --suite <name>                 --providers <list>
 *
 * --providers is a comma-separated list of provider:model pairs. The model is
 * optional for claude/codex (each falls back to its own env/default); OpenRouter
 * requires an explicit slug. Examples:
 *   --providers claude:opus,openrouter:openai/gpt-5,codex:codex-mini-latest
 *   --providers claude,codex
 *
 * Examples:
 *   pnpm benchmark --prompt generate-global-definition --fixture def-contingent-v1 \
 *     --providers claude:opus,claude:sonnet
 *   pnpm benchmark --suite definitions --providers claude:opus,openrouter:openai/gpt-5
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  runBenchmark,
  runSuite,
  type ProviderSpec,
} from "../src/lib/benchmark/run-benchmark";
import { resolveConvexTarget, confirmProd } from "./lib/convex-target";

// Targets dev by default; pass --prod to write results to the prod deployment.
const target = resolveConvexTarget(process.argv);
const client = new ConvexHttpClient(target.url);

// ── Arg parsing ─────────────────────────────────────────────────────────────

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

function parseProviders(spec: string | undefined): ProviderSpec[] {
  if (!spec) {
    console.error("Missing --providers (e.g. claude:opus,openrouter:openai/gpt-5).");
    process.exit(1);
  }
  return spec
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((pair) => {
      // Split on the FIRST colon only — OpenRouter model slugs contain "/" but
      // not ":", and provider names never contain ":".
      const colon = pair.indexOf(":");
      if (colon === -1) return { provider: pair, model: "" };
      return {
        provider: pair.slice(0, colon),
        model: pair.slice(colon + 1),
      };
    });
}

// ── Table formatting ─────────────────────────────────────────────────────────

function fmtNum(n: number | undefined): string {
  return n === undefined ? "—" : n.toLocaleString("en-US");
}

function fmtUsd(n: number | undefined): string {
  return n === undefined ? "—" : `$${n.toFixed(4)}`;
}

function fmtMs(n: number | undefined): string {
  return n === undefined ? "—" : `${n.toLocaleString("en-US")}ms`;
}

type Row = {
  provider: string;
  model: string;
  in: string;
  out: string;
  total: string;
  turns: string;
  latency: string;
  reported: string;
  est: string;
};

function printTable(title: string, rows: Row[]): void {
  const headers: Record<keyof Row, string> = {
    provider: "PROVIDER",
    model: "MODEL",
    in: "IN",
    out: "OUT",
    total: "TOTAL",
    turns: "TURNS",
    latency: "LATENCY",
    reported: "REPORTED $",
    est: "EST $",
  };
  const cols = Object.keys(headers) as (keyof Row)[];
  const widths: Record<keyof Row, number> = {} as Record<keyof Row, number>;
  for (const col of cols) {
    widths[col] = Math.max(
      headers[col].length,
      ...rows.map((r) => r[col].length),
    );
  }
  const line = (r: Record<keyof Row, string>) =>
    cols.map((c) => r[c].padEnd(widths[c])).join("  ");

  console.log(`\n${title}`);
  console.log(line(headers));
  console.log(cols.map((c) => "-".repeat(widths[c])).join("  "));
  for (const r of rows) console.log(line(r));
}

async function tableForGroup(
  groupId: Id<"benchmarkGroups">,
): Promise<{ title: string; rows: Row[] }> {
  const group = (await client.query(api.benchmarks.listGroups, {})).find(
    (g) => g._id === groupId,
  );
  const runs = await client.query(api.benchmarks.getGroupRuns, { groupId });
  const rows: Row[] = runs.map((run) => {
    if (run.status === "failed") {
      return {
        provider: run.provider,
        model: run.model,
        in: "FAILED",
        out: (run.error ?? "").slice(0, 40),
        total: "",
        turns: "",
        latency: "",
        reported: "",
        est: "",
      };
    }
    return {
      provider: run.provider,
      model: run.model,
      in: fmtNum(run.inputTokens),
      out: fmtNum(run.outputTokens),
      total: fmtNum(run.totalTokens),
      turns: fmtNum(run.turns),
      latency: fmtMs(run.durationMs),
      reported: fmtUsd(run.reportedCostUsd),
      est: fmtUsd(run.estCostUsd),
    };
  });
  return { title: group?.label ?? String(groupId), rows };
}

// ── Main ──────────────────────────────────────────────────────────────────

async function main() {
  await confirmProd(target, process.argv);
  const providers = parseProviders(getFlag("providers"));
  const suite = getFlag("suite");
  const prompt = getFlag("prompt");
  const chapter = getFlag("chapter");
  const book = getFlag("book");
  const fixture = getFlag("fixture");
  const label = getFlag("label");
  const createdBy = "cli";

  if (suite) {
    console.log(
      `Running suite "${suite}" across ${providers.length} provider(s)...`,
    );
    const groupIds = await runSuite({ suite, providers, createdBy, client });
    for (const groupId of groupIds) {
      const { title, rows } = await tableForGroup(groupId);
      printTable(title, rows);
    }
    return;
  }

  if (!prompt) {
    console.error("Missing --prompt <id> (or use --suite <name>).");
    process.exit(1);
  }

  let inputKind: "chapter" | "book" | "fixture";
  if (fixture) inputKind = "fixture";
  else if (chapter) inputKind = "chapter";
  else if (book) inputKind = "book";
  else {
    console.error("Provide one of --fixture, --chapter, or --book.");
    process.exit(1);
    return;
  }

  console.log(
    `Running "${prompt}" (${inputKind}) across ${providers.length} provider(s)...`,
  );
  const groupId = await runBenchmark({
    promptId: prompt,
    inputKind,
    chapterId: chapter,
    bookId: book,
    fixtureId: fixture,
    providers,
    createdBy,
    label,
    client,
  });

  const { title, rows } = await tableForGroup(groupId);
  printTable(title, rows);
}

main().catch((error) => {
  console.error("Benchmark failed:", error);
  process.exit(1);
});
