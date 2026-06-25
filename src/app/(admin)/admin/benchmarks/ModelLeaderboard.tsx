"use client";

import { useMemo, useState } from "react";
import {
  formatNum,
  formatSeconds,
  formatUsd,
  type BenchmarkRun,
} from "./ResultsView";

// ───────────────────────────────────────────────────────────────────────────
// Per-fixture model leaderboard. Aggregates a fixed set of runs by
// `provider:model`. Because the caller passes a single fixture's COMPLETED runs
// (same input every time), this comparison is apples-to-apples — the point of
// the fixture-centric redesign. Extracted from the old global Leaderboard, now
// driven by a `runs` prop instead of a global query.
// ───────────────────────────────────────────────────────────────────────────

export type ModelAgg = {
  key: string;
  provider: string;
  model: string;
  runs: number;
  gradedCount: number;
  avgGrade: number | null;
  avgTokens: number | null;
  avgEstCost: number | null;
  avgLatency: number | null;
  qualityPerDollar: number | null;
};

type SortKey =
  | "model"
  | "runs"
  | "avgGrade"
  | "avgTokens"
  | "avgEstCost"
  | "avgLatency"
  | "qualityPerDollar";

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

/** Aggregate runs by `provider:model`, computing averages + quality/$. */
export function aggregateByModel(runs: BenchmarkRun[]): ModelAgg[] {
  const byModel = new Map<string, BenchmarkRun[]>();
  for (const r of runs) {
    const key = `${r.provider}:${r.model}`;
    const list = byModel.get(key) ?? [];
    list.push(r);
    byModel.set(key, list);
  }
  return Array.from(byModel.entries()).map(([key, list]) => {
    const grades = list
      .map((r) => r.grade)
      .filter((g): g is number => g !== undefined);
    const tokens = list
      .map((r) => r.totalTokens)
      .filter((t): t is number => t !== undefined);
    const costs = list
      .map((r) => r.estCostUsd)
      .filter((c): c is number => c !== undefined);
    const latencies = list
      .map((r) => r.durationMs)
      .filter((d): d is number => d !== undefined);
    const avgGrade = avg(grades);
    const avgEstCost = avg(costs);
    const colon = key.indexOf(":");
    const provider = key.slice(0, colon);
    const model = key.slice(colon + 1);
    return {
      key,
      provider,
      model,
      runs: list.length,
      gradedCount: grades.length,
      avgGrade,
      avgTokens: avg(tokens),
      avgEstCost,
      avgLatency: avg(latencies),
      qualityPerDollar:
        avgGrade !== null && avgEstCost !== null && avgEstCost > 0
          ? avgGrade / avgEstCost
          : null,
    };
  });
}

export function ModelLeaderboard({ runs }: { runs: BenchmarkRun[] }) {
  const [sortKey, setSortKey] = useState<SortKey>("qualityPerDollar");
  const [desc, setDesc] = useState(true);

  const rows = useMemo(() => aggregateByModel(runs), [runs]);

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      let av: number | string | null;
      let bv: number | string | null;
      if (sortKey === "model") {
        av = a.key;
        bv = b.key;
      } else {
        av = a[sortKey];
        bv = b[sortKey];
      }
      // Push nulls to the bottom regardless of direction.
      if (av === null && bv === null) return 0;
      if (av === null) return 1;
      if (bv === null) return -1;
      if (typeof av === "string" && typeof bv === "string") {
        return desc ? bv.localeCompare(av) : av.localeCompare(bv);
      }
      return desc ? (bv as number) - (av as number) : (av as number) - (bv as number);
    });
    return copy;
  }, [rows, sortKey, desc]);

  function toggleSort(key: SortKey) {
    if (key === sortKey) {
      setDesc((d) => !d);
    } else {
      setSortKey(key);
      setDesc(true);
    }
  }

  const columns: { key: SortKey; label: string }[] = [
    { key: "model", label: "Provider : Model" },
    { key: "runs", label: "Runs" },
    { key: "avgGrade", label: "Avg grade" },
    { key: "avgTokens", label: "Avg tokens" },
    { key: "avgEstCost", label: "Avg est $" },
    { key: "avgLatency", label: "Avg latency" },
    { key: "qualityPerDollar", label: "Quality / $" },
  ];

  if (sorted.length === 0) {
    return <p className="text-sm text-stone-500">No completed runs yet.</p>;
  }

  return (
    <div>
      <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-stone-200 text-left">
              {columns.map((c) => (
                <th key={c.key} className="px-4 py-2">
                  <button
                    onClick={() => toggleSort(c.key)}
                    className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-stone-500 hover:text-stone-800"
                  >
                    {c.label}
                    {sortKey === c.key && (
                      <span className="text-stone-400">
                        {desc ? "▼" : "▲"}
                      </span>
                    )}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((row) => (
              <tr
                key={row.key}
                className="border-b border-stone-100 last:border-0"
              >
                <td className="px-4 py-2 font-mono text-stone-900">
                  {row.provider} : {row.model}
                </td>
                <td className="px-4 py-2 font-mono text-stone-700">
                  {row.runs}
                </td>
                <td className="px-4 py-2 font-mono text-stone-700">
                  {row.avgGrade !== null
                    ? `${row.avgGrade.toFixed(2)} (${row.gradedCount})`
                    : "—"}
                </td>
                <td className="px-4 py-2 font-mono text-stone-700">
                  {row.avgTokens !== null
                    ? formatNum(Math.round(row.avgTokens))
                    : "—"}
                </td>
                <td className="px-4 py-2 font-mono text-stone-700">
                  {formatUsd(row.avgEstCost ?? undefined)}
                </td>
                <td className="px-4 py-2 font-mono text-stone-700">
                  {formatSeconds(row.avgLatency ?? undefined)}
                </td>
                <td className="px-4 py-2 font-mono text-stone-700">
                  {row.qualityPerDollar !== null
                    ? row.qualityPerDollar.toFixed(1)
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-xs text-stone-400">
        Avg grade shows graded-run count in parentheses. Cost is estimated from
        the pricing table; reported cost may differ.
      </p>
    </div>
  );
}
