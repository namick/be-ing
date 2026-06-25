"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { ALL_PROMPTS } from "@/lib/ai/prompts";
import {
  DEFAULT_PROVIDERS,
  ProviderMatrix,
  enabledProviders,
  useOpenRouterHistory,
  type ProviderRow,
} from "./providers";
import { ModelLeaderboard } from "./ModelLeaderboard";
import { FixtureForm } from "./FixtureForm";
import {
  GradeControl,
  formatNum,
  formatSeconds,
  formatUsd,
  type BenchmarkRun,
} from "./ResultsView";

// A fixture row as returned by api.benchmarks.listFixtures / getFixtureBySlug.
type Fixture = {
  _id: Id<"benchmarkFixtures">;
  _creationTime: number;
  slug: string;
  promptId: string;
  suite: string;
  label: string;
  vars: Record<string, string>;
  note?: string;
  archived?: boolean;
  createdBy: string;
};

const statusBadgeColors: Record<string, string> = {
  pending: "bg-stone-100 text-stone-600",
  running: "bg-blue-100 text-blue-700",
  completed: "bg-green-100 text-green-700",
  failed: "bg-red-100 text-red-700",
};

function promptName(promptId: string): string {
  return ALL_PROMPTS.find((p) => p.id === promptId)?.name ?? promptId;
}

// A var value is "long" if it's one of the known long-form keys or simply big.
function isLongValue(key: string, value: string): boolean {
  return (
    key === "sectionContent" ||
    key === "rawText" ||
    value.length > 120 ||
    value.includes("\n")
  );
}

// First var value, truncated — the one-line input preview on a library card.
function inputPreview(vars: Record<string, string>): string {
  const entries = Object.entries(vars);
  if (entries.length === 0) return "(no input)";
  const [, value] = entries[0];
  const oneLine = value.replace(/\s+/g, " ").trim();
  return oneLine.length > 80 ? `${oneLine.slice(0, 80)}…` : oneLine;
}

// ───────────────────────────────────────────────────────────────────────────
// Run history — lazy reply fetch on expand; verbatim from the old FixtureCompare
// (GradeControl + getRunText), now reused in the fixture detail view.
// ───────────────────────────────────────────────────────────────────────────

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

// ───────────────────────────────────────────────────────────────────────────
// Library card — one fixture, with a per-card run-count query (cheap at this
// scale).
// ───────────────────────────────────────────────────────────────────────────

function FixtureCard({
  fixture,
  onSelect,
}: {
  fixture: Fixture;
  onSelect: () => void;
}) {
  const history = useQuery(api.benchmarks.getFixtureHistory, {
    fixtureId: fixture.slug,
  });
  const runCount = history?.length;

  return (
    <button
      onClick={onSelect}
      className="flex w-full flex-col gap-2 rounded-lg border border-stone-200 bg-white px-4 py-3 text-left transition-colors hover:border-stone-300 hover:bg-stone-50"
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold text-stone-900">
          {fixture.label}
        </span>
        <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600">
          {fixture.suite}
        </span>
      </div>
      <p className="truncate font-mono text-xs text-stone-500">
        {inputPreview(fixture.vars)}
      </p>
      <span className="text-[11px] text-stone-400">
        {runCount === undefined
          ? "…"
          : `${runCount} run${runCount === 1 ? "" : "s"}`}
      </span>
    </button>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// Detail view — input, leaderboard, run-now, and full run history for one
// fixture.
// ───────────────────────────────────────────────────────────────────────────

function VarBlock({ name, value }: { name: string; value: string }) {
  const long = isLongValue(name, value);
  return (
    <div>
      <div className="mb-1 text-[10px] uppercase tracking-wide text-stone-400">
        {name}
      </div>
      {long ? (
        <pre className="max-h-[300px] overflow-auto whitespace-pre-wrap rounded-md bg-stone-50 p-4 font-mono text-xs leading-relaxed text-stone-800">
          {value}
        </pre>
      ) : (
        <p className="font-mono text-sm text-stone-800">{value}</p>
      )}
    </div>
  );
}

function FixtureDetail({
  slug,
  onBack,
}: {
  slug: string;
  onBack: () => void;
}) {
  const fixture = useQuery(api.benchmarks.getFixtureBySlug, { slug });
  const history = useQuery(api.benchmarks.getFixtureHistory, {
    fixtureId: slug,
  });
  const archiveFixture = useMutation(api.benchmarks.archiveFixture);

  const [openRouterHistory, addToOpenRouterHistory] = useOpenRouterHistory();
  const [rows, setRows] = useState<ProviderRow[]>(DEFAULT_PROVIDERS);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  const completed = useMemo(
    () => (history ?? []).filter((r) => r.status === "completed"),
    [history],
  );

  if (fixture === undefined) {
    return <p className="text-sm text-stone-500">Loading fixture…</p>;
  }
  if (fixture === null) {
    return (
      <div>
        <button
          onClick={onBack}
          className="text-sm text-stone-500 hover:text-stone-800"
        >
          ← Back
        </button>
        <p className="mt-4 text-sm text-stone-500">Fixture not found.</p>
      </div>
    );
  }

  // After the loading/not-found guards above, `fixture` is non-null. Alias it
  // so the async closures below stay type-safe (TS doesn't narrow a captured
  // union through a nested function boundary).
  const loaded = fixture;

  async function archive() {
    await archiveFixture({ fixtureId: loaded._id, archived: true });
    onBack();
  }

  // Mirror RunForm.submit's fetch + error handling. Results stream in via
  // Convex reactivity (leaderboard + history below update on their own).
  async function runNow() {
    const enabled = enabledProviders(rows);
    if (enabled.length === 0) {
      setError("Enable at least one provider with a model.");
      return;
    }
    for (const p of enabled) {
      if (p.provider === "openrouter" && p.model) addToOpenRouterHistory(p.model);
    }
    setRunning(true);
    setError("");
    try {
      const res = await fetch("/api/benchmark/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          promptId: loaded.promptId,
          inputKind: "fixture",
          fixtureId: loaded.slug,
          providers: enabled,
        }),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `Request failed (${res.status})`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Run failed");
    } finally {
      setRunning(false);
    }
  }

  const varEntries = Object.entries(fixture.vars);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <button
          onClick={onBack}
          className="text-sm text-stone-500 hover:text-stone-800"
        >
          ← Back
        </button>
        <div className="mt-3 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-stone-900">
                {fixture.label}
              </h2>
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                {fixture.suite}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500">
              <span>{promptName(fixture.promptId)}</span>
              <span className="font-mono text-stone-400">{fixture.slug}</span>
            </div>
            {fixture.note && (
              <p className="mt-2 text-sm text-stone-600">{fixture.note}</p>
            )}
          </div>
          <button
            onClick={archive}
            className="shrink-0 rounded-md border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-50"
          >
            Archive
          </button>
        </div>
      </div>

      {/* Input */}
      <section>
        <h3 className="mb-3 text-sm font-semibold text-stone-700">Input</h3>
        <div className="space-y-4 rounded-lg border border-stone-200 bg-white p-5">
          {varEntries.length === 0 ? (
            <p className="text-sm text-stone-500">No input variables.</p>
          ) : (
            varEntries.map(([name, value]) => (
              <VarBlock key={name} name={name} value={value} />
            ))
          )}
        </div>
      </section>

      {/* Leaderboard */}
      <section>
        <h3 className="mb-3 text-sm font-semibold text-stone-700">
          Leaderboard — this fixture
        </h3>
        {history === undefined ? (
          <p className="text-sm text-stone-500">Loading…</p>
        ) : (
          <ModelLeaderboard runs={completed} />
        )}
      </section>

      {/* Run now */}
      <section>
        <h3 className="mb-3 text-sm font-semibold text-stone-700">Run now</h3>
        <div className="max-w-2xl space-y-4 rounded-lg border border-stone-200 bg-white p-5">
          <ProviderMatrix
            rows={rows}
            setRows={setRows}
            openRouterHistory={openRouterHistory}
          />
          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={runNow}
              disabled={running}
              className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-900 disabled:opacity-50"
            >
              {running ? "Starting…" : "Run"}
            </button>
            {running && (
              <span className="text-xs text-blue-600">running locally…</span>
            )}
          </div>
          {error && (
            <p className="whitespace-pre-wrap text-xs text-red-600">{error}</p>
          )}
          <p className="text-xs text-stone-400">
            Runs execute locally; results appear in the leaderboard and history
            above as they complete.
          </p>
        </div>
      </section>

      {/* Run history */}
      <section>
        <h3 className="mb-3 text-sm font-semibold text-stone-700">
          Run history
        </h3>
        {history === undefined ? (
          <p className="text-sm text-stone-500">Loading history…</p>
        ) : history.length === 0 ? (
          <p className="text-sm text-stone-500">
            No runs yet. Use “Run now” above.
          </p>
        ) : (
          <div className="max-w-2xl space-y-3">
            {history.map((run) => (
              <HistoryRow key={run._id} run={run} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// Library view — fixtures grouped by task (promptId).
// ───────────────────────────────────────────────────────────────────────────

function FixtureLibrary({
  onSelect,
  onCreate,
}: {
  onSelect: (slug: string) => void;
  onCreate: () => void;
}) {
  const fixtures = useQuery(api.benchmarks.listFixtures, {});

  // Group by promptId (task), preserving the registry's declared order.
  const groups = useMemo(() => {
    if (!fixtures) return [];
    const byTask = new Map<string, Fixture[]>();
    for (const f of fixtures) {
      const list = byTask.get(f.promptId) ?? [];
      list.push(f);
      byTask.set(f.promptId, list);
    }
    const order = ALL_PROMPTS.map((p) => p.id);
    return Array.from(byTask.entries()).sort(
      ([a], [b]) => order.indexOf(a) - order.indexOf(b),
    );
  }, [fixtures]);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <p className="text-sm text-stone-500">
          Fixtures are fixed inputs you can re-run across models. Pick one to see
          its leaderboard and run history.
        </p>
        <button
          onClick={onCreate}
          className="shrink-0 rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-900"
        >
          + New fixture
        </button>
      </div>

      {fixtures === undefined ? (
        <p className="text-sm text-stone-500">Loading fixtures…</p>
      ) : fixtures.length === 0 ? (
        <p className="text-sm text-stone-500">
          No fixtures yet. Create one to get started.
        </p>
      ) : (
        <div className="space-y-8">
          {groups.map(([promptId, list]) => (
            <div key={promptId}>
              <h3 className="mb-3 text-sm font-semibold text-stone-700">
                {promptName(promptId)}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {list.map((f) => (
                  <FixtureCard
                    key={f.slug}
                    fixture={f}
                    onSelect={() => onSelect(f.slug)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ───────────────────────────────────────────────────────────────────────────
// Hub — switches between library, detail, and create.
// ───────────────────────────────────────────────────────────────────────────

export function Fixtures() {
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  if (creating) {
    return (
      <FixtureForm
        onCancel={() => setCreating(false)}
        onCreated={(slug) => {
          setCreating(false);
          setSelectedSlug(slug);
        }}
      />
    );
  }

  if (selectedSlug) {
    return (
      <FixtureDetail
        slug={selectedSlug}
        onBack={() => setSelectedSlug(null)}
      />
    );
  }

  return (
    <FixtureLibrary
      onSelect={setSelectedSlug}
      onCreate={() => setCreating(true)}
    />
  );
}
