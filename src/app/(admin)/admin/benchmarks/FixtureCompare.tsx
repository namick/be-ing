"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { FIXTURES, listSuites } from "@/lib/benchmark/fixtures";
import {
  GradeControl,
  formatNum,
  formatSeconds,
  formatUsd,
  type BenchmarkRun,
} from "./ResultsView";

const statusBadgeColors: Record<string, string> = {
  pending: "bg-stone-100 text-stone-600",
  running: "bg-blue-100 text-blue-700",
  completed: "bg-green-100 text-green-700",
  failed: "bg-red-100 text-red-700",
};

function RunReply({ runId }: { runId: Id<"benchmarkRuns"> }) {
  // Only mounted when expanded — lazy fetch on mount.
  const text = useQuery(api.benchmarks.getRunText, { runId });
  if (text === undefined) {
    return <p className="text-xs text-stone-400">Loading…</p>;
  }
  if (text === null) {
    return <p className="text-xs text-stone-400">No text recorded.</p>;
  }
  return (
    <pre className="max-h-[400px] overflow-auto whitespace-pre-wrap rounded-md bg-stone-50 p-4 font-mono text-xs leading-relaxed text-stone-800">
      {text.replyText ?? "(no reply)"}
    </pre>
  );
}

function HistoryRow({ run }: { run: BenchmarkRun }) {
  const [expanded, setExpanded] = useState(false);
  const date = new Date(run._creationTime).toLocaleString();

  return (
    <div className="rounded-lg border border-stone-200 bg-white">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-start justify-between px-4 py-3 text-left"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-stone-900">
              {run.provider} : {run.model}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeColors[run.status] ?? ""}`}
            >
              {run.status}
            </span>
            <span className="text-xs text-stone-400">{date}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-stone-500">
            <span>tok {formatNum(run.totalTokens)}</span>
            <span>est {formatUsd(run.estCostUsd)}</span>
            <span>{formatSeconds(run.durationMs)}</span>
            <span>
              grade {run.grade !== undefined ? run.grade : "—"}
            </span>
          </div>
        </div>
        <svg
          className={`mt-0.5 h-4 w-4 shrink-0 text-stone-400 transition-transform ${expanded ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      <div className="border-t border-stone-100 px-4 py-3">
        <GradeControl run={run} />
      </div>

      {run.status === "failed" && run.error && (
        <div className="border-t border-stone-100 px-4 py-3">
          <p className="whitespace-pre-wrap text-xs text-red-600">{run.error}</p>
        </div>
      )}

      {expanded && (
        <div className="border-t border-stone-100 px-4 py-3">
          <RunReply runId={run._id} />
        </div>
      )}
    </div>
  );
}

export function FixtureCompare() {
  const suites = useMemo(() => listSuites(), []);
  const [fixtureId, setFixtureId] = useState<string>(FIXTURES[0]?.id ?? "");

  const history = useQuery(
    api.benchmarks.getFixtureHistory,
    fixtureId ? { fixtureId } : "skip",
  );

  const selectClass =
    "w-full max-w-2xl rounded-md border border-stone-300 px-3 py-1.5 text-sm text-stone-800 focus:border-stone-500 focus:outline-none";

  return (
    <div>
      <p className="mb-4 text-sm text-stone-500">
        Same input, different models — judge quality over time. Newest first.
      </p>

      <div className="mb-6">
        <label className="mb-1 block text-xs font-medium text-stone-600">
          Fixture
        </label>
        <select
          value={fixtureId}
          onChange={(e) => setFixtureId(e.target.value)}
          className={selectClass}
        >
          {suites.map((s) => (
            <optgroup key={s} label={s}>
              {FIXTURES.filter((f) => f.suite === s).map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      {history === undefined ? (
        <p className="text-sm text-stone-500">Loading history…</p>
      ) : history.length === 0 ? (
        <p className="text-sm text-stone-500">
          No runs yet for this fixture. Run it from the Run tab.
        </p>
      ) : (
        <div className="max-w-2xl space-y-3">
          {history.map((run) => (
            <HistoryRow key={run._id} run={run} />
          ))}
        </div>
      )}
    </div>
  );
}
