"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";

// Shape of a benchmark run doc (no text), shared by ResultsView / FixtureCompare.
export type BenchmarkRun = {
  _id: Id<"benchmarkRuns">;
  _creationTime: number;
  groupId: Id<"benchmarkGroups">;
  provider: string;
  model: string;
  promptId: string;
  fixtureId?: string;
  status: "pending" | "running" | "completed" | "failed";
  error?: string;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  reasoningTokens?: number;
  totalTokens?: number;
  turns?: number;
  durationMs?: number;
  reportedCostUsd?: number;
  estCostUsd?: number;
  promptChars?: number;
  replyChars?: number;
  grade?: number;
  gradeNote?: string;
};

const statusBadgeColors: Record<string, string> = {
  pending: "bg-stone-100 text-stone-600",
  running: "bg-blue-100 text-blue-700",
  completed: "bg-green-100 text-green-700",
  failed: "bg-red-100 text-red-700",
};

export function formatUsd(n: number | undefined): string {
  if (n === undefined || n === null) return "—";
  if (n === 0) return "$0";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(3)}`;
}

export function formatNum(n: number | undefined): string {
  if (n === undefined || n === null) return "—";
  return n.toLocaleString();
}

export function formatSeconds(ms: number | undefined): string {
  if (ms === undefined || ms === null) return "—";
  return `${(ms / 1000).toFixed(1)}s`;
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-stone-400">
        {label}
      </div>
      <div className="font-mono text-xs text-stone-800">{value}</div>
    </div>
  );
}

export function GradeControl({ run }: { run: BenchmarkRun }) {
  const setGrade = useMutation(api.benchmarks.setGrade);
  const [note, setNote] = useState(run.gradeNote ?? "");
  const [saving, setSaving] = useState(false);

  async function pick(grade: number) {
    setSaving(true);
    try {
      await setGrade({
        runId: run._id,
        grade,
        gradeNote: note.trim() || undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveNote() {
    if (run.grade === undefined) return;
    setSaving(true);
    try {
      await setGrade({
        runId: run._id,
        grade: run.grade,
        gradeNote: note.trim() || undefined,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[10px] uppercase tracking-wide text-stone-400">
        Grade
      </span>
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((g) => (
          <button
            key={g}
            onClick={() => pick(g)}
            disabled={saving}
            className={`h-6 w-6 rounded text-xs font-medium transition-colors disabled:opacity-50 ${
              run.grade === g
                ? "bg-stone-800 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200"
            }`}
          >
            {g}
          </button>
        ))}
      </div>
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onBlur={saveNote}
        placeholder="note"
        className="w-40 rounded border border-stone-300 px-2 py-1 text-xs text-stone-700 focus:border-stone-500 focus:outline-none"
      />
    </div>
  );
}

function RunText({ runId }: { runId: Id<"benchmarkRuns"> }) {
  // Only mounted when a card is expanded — fetches lazily on mount.
  const text = useQuery(api.benchmarks.getRunText, { runId });

  if (text === undefined) {
    return <p className="text-xs text-stone-400">Loading text…</p>;
  }
  if (text === null) {
    return <p className="text-xs text-stone-400">No text recorded.</p>;
  }

  return (
    <div className="space-y-3">
      <div>
        <div className="mb-1 text-[10px] uppercase tracking-wide text-stone-400">
          Submitted prompt
        </div>
        <pre className="max-h-[400px] overflow-auto whitespace-pre-wrap rounded-md bg-stone-50 p-4 font-mono text-xs leading-relaxed text-stone-800">
          {text.promptText}
        </pre>
      </div>
      <div>
        <div className="mb-1 text-[10px] uppercase tracking-wide text-stone-400">
          Reply
        </div>
        <pre className="max-h-[400px] overflow-auto whitespace-pre-wrap rounded-md bg-stone-50 p-4 font-mono text-xs leading-relaxed text-stone-800">
          {text.replyText ?? "(no reply)"}
        </pre>
      </div>
    </div>
  );
}

function RunCard({
  run,
  isCheapest,
  isFastest,
}: {
  run: BenchmarkRun;
  isCheapest: boolean;
  isFastest: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className={`rounded-lg border bg-white ${
        isCheapest || isFastest
          ? "border-green-300 ring-1 ring-green-200"
          : "border-stone-200"
      }`}
    >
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
            {isCheapest && (
              <span className="rounded bg-green-100 px-1.5 py-0.5 text-[10px] font-medium text-green-700">
                lowest cost
              </span>
            )}
            {isFastest && (
              <span className="rounded bg-green-100 px-1.5 py-0.5 text-[10px] font-medium text-green-700">
                fastest
              </span>
            )}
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
        {run.status === "failed" ? (
          <p className="whitespace-pre-wrap text-xs text-red-600">
            {run.error ?? "Run failed."}
          </p>
        ) : run.status === "completed" ? (
          <div className="grid grid-cols-3 gap-x-4 gap-y-2 sm:grid-cols-4">
            <Metric label="In" value={formatNum(run.inputTokens)} />
            <Metric label="Out" value={formatNum(run.outputTokens)} />
            <Metric label="Cache rd" value={formatNum(run.cacheReadTokens)} />
            <Metric label="Reason" value={formatNum(run.reasoningTokens)} />
            <Metric label="Total" value={formatNum(run.totalTokens)} />
            <Metric label="Turns" value={formatNum(run.turns)} />
            <Metric label="Latency" value={formatSeconds(run.durationMs)} />
            <Metric label="Reported $" value={formatUsd(run.reportedCostUsd)} />
            <Metric label="Est $" value={formatUsd(run.estCostUsd)} />
          </div>
        ) : (
          <p className="text-xs text-blue-600">Running locally…</p>
        )}
      </div>

      <div className="border-t border-stone-100 px-4 py-3">
        <GradeControl run={run} />
      </div>

      {expanded && (
        <div className="border-t border-stone-100 px-4 py-3">
          <RunText runId={run._id} />
        </div>
      )}
    </div>
  );
}

export function ResultsView({ groupId }: { groupId: Id<"benchmarkGroups"> }) {
  const runs = useQuery(api.benchmarks.getGroupRuns, { groupId });
  const group = useQuery(api.benchmarks.listGroups, {})?.find(
    (g) => g._id === groupId,
  );

  if (runs === undefined) {
    return (
      <div className="rounded-lg border border-stone-200 bg-white px-4 py-3 text-sm text-stone-500">
        Loading results…
      </div>
    );
  }

  // Compute the lowest est-cost and lowest-latency among completed runs.
  const completed = runs.filter((r) => r.status === "completed");
  const cheapest = completed
    .filter((r) => r.estCostUsd !== undefined)
    .reduce<BenchmarkRun | null>(
      (best, r) =>
        best === null || (r.estCostUsd ?? Infinity) < (best.estCostUsd ?? Infinity)
          ? r
          : best,
      null,
    );
  const fastest = completed
    .filter((r) => r.durationMs !== undefined)
    .reduce<BenchmarkRun | null>(
      (best, r) =>
        best === null ||
        (r.durationMs ?? Infinity) < (best.durationMs ?? Infinity)
          ? r
          : best,
      null,
    );

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <span className="text-xs text-stone-500">
          {group?.label ?? "Benchmark group"}
        </span>
        {group && (
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeColors[group.status] ?? ""}`}
          >
            {group.status}
          </span>
        )}
      </div>
      {runs.length === 0 ? (
        <p className="text-sm text-stone-500">No runs yet.</p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {runs.map((run) => (
            <RunCard
              key={run._id}
              run={run}
              isCheapest={cheapest?._id === run._id && completed.length > 1}
              isFastest={fastest?._id === run._id && completed.length > 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
