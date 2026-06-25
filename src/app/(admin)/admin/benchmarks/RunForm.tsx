"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { ALL_PROMPTS } from "@/lib/ai/prompts";
import { TASKS, getTask, type BenchmarkInputKind } from "@/lib/benchmark/tasks";
import { FIXTURES, listSuites } from "@/lib/benchmark/fixtures";
import { ResultsView } from "./ResultsView";

type Mode = "comparison" | "suite";

type ProviderRow = {
  provider: "claude" | "codex" | "openrouter";
  enabled: boolean;
  model: string;
};

const CLAUDE_MODELS = [
  "claude-fable-5",
  "claude-opus-4-8",
  "claude-sonnet-4-6",
  "claude-haiku-4-5",
  "opus",
  "sonnet",
  "haiku",
];

const CODEX_MODELS = [
  "gpt-5.5",
  "gpt-5.5-pro",
  "gpt-5.4",
  "gpt-5.4-mini",
  "gpt-5.4-nano",
  "gpt-5.3-codex",
  "codex-mini-latest",
  "o3",
];

const DEFAULT_PROVIDERS: ProviderRow[] = [
  { provider: "claude", enabled: true, model: "claude-opus-4-8" },
  { provider: "codex", enabled: false, model: "gpt-5.5" },
  { provider: "openrouter", enabled: false, model: "openai/gpt-5" },
];

const OPENROUTER_HISTORY_KEY = "openrouter-model-history";
const OPENROUTER_HISTORY_MAX = 15;

function useOpenRouterHistory(): [string[], (model: string) => void] {
  const [history, setHistory] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(OPENROUTER_HISTORY_KEY) ?? "[]");
    } catch {
      return [];
    }
  });

  const add = useCallback((model: string) => {
    const slug = model.trim();
    if (!slug) return;
    setHistory((prev) => {
      const next = [slug, ...prev.filter((m) => m !== slug)].slice(
        0,
        OPENROUTER_HISTORY_MAX,
      );
      localStorage.setItem(OPENROUTER_HISTORY_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  return [history, add];
}

function promptName(promptId: string): string {
  return ALL_PROMPTS.find((p) => p.id === promptId)?.name ?? promptId;
}

function promptCommand(promptId: string): string {
  return ALL_PROMPTS.find((p) => p.id === promptId)?.command ?? "other";
}

function ProviderMatrix({
  rows,
  setRows,
  openRouterHistory,
}: {
  rows: ProviderRow[];
  setRows: (rows: ProviderRow[]) => void;
  openRouterHistory: string[];
}) {
  function update(i: number, patch: Partial<ProviderRow>) {
    setRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }

  const modelOptions: Record<string, string[]> = {
    claude: CLAUDE_MODELS,
    codex: CODEX_MODELS,
  };

  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-stone-600">
        Providers
      </label>
      <div className="space-y-2">
        {rows.map((row, i) => (
          <div key={row.provider} className="flex items-center gap-3">
            <label className="flex w-32 items-center gap-2 text-sm text-stone-700">
              <input
                type="checkbox"
                checked={row.enabled}
                onChange={(e) => update(i, { enabled: e.target.checked })}
                className="h-4 w-4 rounded border-stone-300"
              />
              <span className="font-mono">{row.provider}</span>
            </label>
            {modelOptions[row.provider] ? (
              <select
                value={row.model}
                onChange={(e) => update(i, { model: e.target.value })}
                disabled={!row.enabled}
                className="flex-1 rounded-md border border-stone-300 px-3 py-1.5 font-mono text-sm text-stone-800 focus:border-stone-500 focus:outline-none disabled:bg-stone-50 disabled:text-stone-400"
              >
                {modelOptions[row.provider].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            ) : (
              <>
                <input
                  list="openrouter-history"
                  value={row.model}
                  onChange={(e) => update(i, { model: e.target.value })}
                  disabled={!row.enabled}
                  placeholder="openrouter model slug (e.g. openai/gpt-5)"
                  className="flex-1 rounded-md border border-stone-300 px-3 py-1.5 font-mono text-sm text-stone-800 focus:border-stone-500 focus:outline-none disabled:bg-stone-50 disabled:text-stone-400"
                />
                <datalist id="openrouter-history">
                  {openRouterHistory.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function enabledProviders(rows: ProviderRow[]) {
  return rows
    .filter((r) => r.enabled && r.model.trim())
    .map((r) => ({ provider: r.provider, model: r.model.trim() }));
}

export function RunForm() {
  const [mode, setMode] = useState<Mode>("comparison");

  // Comparison state
  const benchmarkablePromptIds = useMemo(() => Object.keys(TASKS), []);
  const [promptId, setPromptId] = useState<string>(benchmarkablePromptIds[0]);
  const task = getTask(promptId);
  const validInputKinds = task?.validInputKinds ?? [];
  const [inputKind, setInputKind] = useState<BenchmarkInputKind>(
    validInputKinds[0] ?? "fixture",
  );
  const [fixtureId, setFixtureId] = useState<string>("");
  const [bookId, setBookId] = useState<string>("");
  const [chapterId, setChapterId] = useState<string>("");

  const [openRouterHistory, addToOpenRouterHistory] = useOpenRouterHistory();

  const [providers, setProviders] =
    useState<ProviderRow[]>(DEFAULT_PROVIDERS);

  // Suite state
  const suites = useMemo(() => listSuites(), []);
  const [suite, setSuite] = useState<string>(suites[0] ?? "");
  const [suiteProviders, setSuiteProviders] =
    useState<ProviderRow[]>(DEFAULT_PROVIDERS);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [groupIds, setGroupIds] = useState<Id<"benchmarkGroups">[]>([]);

  const books = useQuery(api.books.listAll, {});
  const chapters = useQuery(
    api.chapters.listByBook,
    bookId ? { bookId: bookId as Id<"books"> } : "skip",
  );

  // Keep inputKind valid when the task changes.
  function onPromptChange(id: string) {
    setPromptId(id);
    const next = getTask(id)?.validInputKinds ?? [];
    setInputKind(next[0] ?? "fixture");
    setFixtureId("");
    setChapterId("");
    setGroupIds([]);
  }

  const fixtureOptions = FIXTURES.filter((f) => f.promptId === promptId);

  // Group benchmarkable prompts by command for the task picker (like prompts page).
  const groupedTasks = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const id of benchmarkablePromptIds) {
      const cmd = promptCommand(id);
      const list = groups.get(cmd) ?? [];
      list.push(id);
      groups.set(cmd, list);
    }
    return Array.from(groups.entries());
  }, [benchmarkablePromptIds]);

  async function runComparison() {
    const enabled = enabledProviders(providers);
    if (enabled.length === 0) {
      setError("Enable at least one provider with a model.");
      return;
    }
    const body: Record<string, unknown> = { promptId, inputKind, providers: enabled };
    if (inputKind === "fixture") {
      if (!fixtureId) return setError("Pick a fixture.");
      body.fixtureId = fixtureId;
    } else if (inputKind === "chapter") {
      if (!chapterId) return setError("Pick a chapter.");
      body.chapterId = chapterId;
    } else if (inputKind === "book") {
      if (!bookId) return setError("Pick a book.");
      body.bookId = bookId;
    }
    await submit(body);
  }

  async function runSuite() {
    const enabled = enabledProviders(suiteProviders);
    if (enabled.length === 0) {
      setError("Enable at least one provider with a model.");
      return;
    }
    if (!suite) return setError("Pick a suite.");
    await submit({ suite, providers: enabled });
  }

  async function submit(body: Record<string, unknown>) {
    // Persist any OpenRouter model slug that was used.
    const usedProviders = (body.providers ?? []) as ProviderRow[];
    for (const p of usedProviders) {
      if (p.provider === "openrouter" && p.model) addToOpenRouterHistory(p.model);
    }
    setSubmitting(true);
    setError("");
    setGroupIds([]);
    try {
      const res = await fetch("/api/benchmark/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `Request failed (${res.status})`);
      }
      const data = (await res.json()) as {
        groupId?: Id<"benchmarkGroups">;
        groupIds?: Id<"benchmarkGroups">[];
      };
      if (data.groupIds) {
        setGroupIds(data.groupIds);
      } else if (data.groupId) {
        setGroupIds([data.groupId]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Run failed");
    } finally {
      setSubmitting(false);
    }
  }

  const selectClass =
    "w-full rounded-md border border-stone-300 px-3 py-1.5 text-sm text-stone-800 focus:border-stone-500 focus:outline-none";

  return (
    <div>
      {/* Mode toggle */}
      <div className="mb-6 inline-flex rounded-md border border-stone-300 p-0.5">
        {(["comparison", "suite"] as Mode[]).map((m) => (
          <button
            key={m}
            onClick={() => {
              setMode(m);
              setError("");
              setGroupIds([]);
            }}
            className={`rounded px-3 py-1 text-sm font-medium capitalize transition-colors ${
              mode === m
                ? "bg-stone-800 text-white"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      <div className="max-w-2xl space-y-4 rounded-lg border border-stone-200 bg-white p-5">
        {mode === "comparison" ? (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">
                Task
              </label>
              <select
                value={promptId}
                onChange={(e) => onPromptChange(e.target.value)}
                className={selectClass}
              >
                {groupedTasks.map(([cmd, ids]) => (
                  <optgroup key={cmd} label={cmd}>
                    {ids.map((id) => (
                      <option key={id} value={id}>
                        {promptName(id)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">
                Input
              </label>
              <div className="flex gap-2">
                {validInputKinds.map((k) => (
                  <button
                    key={k}
                    onClick={() => {
                      setInputKind(k);
                      setGroupIds([]);
                    }}
                    className={`rounded-md border px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
                      inputKind === k
                        ? "border-stone-800 bg-stone-800 text-white"
                        : "border-stone-300 text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            {inputKind === "fixture" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600">
                  Fixture
                </label>
                <select
                  value={fixtureId}
                  onChange={(e) => setFixtureId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">Select a fixture…</option>
                  {fixtureOptions.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(inputKind === "chapter" || inputKind === "book") && (
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600">
                  Book
                </label>
                <select
                  value={bookId}
                  onChange={(e) => {
                    setBookId(e.target.value);
                    setChapterId("");
                  }}
                  className={selectClass}
                >
                  <option value="">Select a book…</option>
                  {books?.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.title} — {b.author}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {inputKind === "chapter" && bookId && (
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600">
                  Chapter
                </label>
                <select
                  value={chapterId}
                  onChange={(e) => setChapterId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">Select a chapter…</option>
                  {[...(chapters ?? [])]
                    .sort((a, b) => a.order - b.order)
                    .map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.order}. {c.title}
                      </option>
                    ))}
                </select>
              </div>
            )}

            <ProviderMatrix rows={providers} setRows={setProviders} openRouterHistory={openRouterHistory} />

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={runComparison}
                disabled={submitting}
                className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-900 disabled:opacity-50"
              >
                {submitting ? "Starting…" : "Run benchmark"}
              </button>
              {submitting && (
                <span className="text-xs text-blue-600">running locally…</span>
              )}
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">
                Suite
              </label>
              <select
                value={suite}
                onChange={(e) => setSuite(e.target.value)}
                className={selectClass}
              >
                {suites.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <ProviderMatrix rows={suiteProviders} setRows={setSuiteProviders} openRouterHistory={openRouterHistory} />

            <div className="flex items-center gap-3 pt-2">
              <button
                onClick={runSuite}
                disabled={submitting}
                className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-900 disabled:opacity-50"
              >
                {submitting ? "Starting…" : "Run suite"}
              </button>
              {submitting && (
                <span className="text-xs text-blue-600">running locally…</span>
              )}
            </div>
          </>
        )}

        {error && (
          <p className="whitespace-pre-wrap text-xs text-red-600">{error}</p>
        )}
      </div>

      {groupIds.length > 0 && (
        <div className="mt-8 space-y-8">
          {groupIds.map((gid) => (
            <ResultsView key={gid} groupId={gid} />
          ))}
        </div>
      )}
    </div>
  );
}
