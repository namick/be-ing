"use client";

import { useCallback, useState } from "react";

// ───────────────────────────────────────────────────────────────────────────
// Provider matrix — the model-selection UI shared by RunForm (comparison/suite)
// and the Fixtures "Run now" panel. Extracted verbatim from RunForm so both
// surfaces use one source of truth for the provider rows + OpenRouter history.
// ───────────────────────────────────────────────────────────────────────────

export type ProviderRow = {
  provider: "claude" | "codex" | "openrouter";
  enabled: boolean;
  model: string;
};

export const CLAUDE_MODELS = [
  "claude-fable-5",
  "claude-opus-4-8",
  "claude-sonnet-4-6",
  "claude-haiku-4-5",
  "opus",
  "sonnet",
  "haiku",
];

export const CODEX_MODELS = [
  "gpt-5.5",
  "gpt-5.5-pro",
  "gpt-5.4",
  "gpt-5.4-mini",
  "gpt-5.4-nano",
  "gpt-5.3-codex",
  "codex-mini-latest",
  "o3",
];

export const DEFAULT_PROVIDERS: ProviderRow[] = [
  { provider: "claude", enabled: true, model: "claude-opus-4-8" },
  { provider: "codex", enabled: false, model: "gpt-5.5" },
  { provider: "openrouter", enabled: false, model: "openai/gpt-5" },
];

const OPENROUTER_HISTORY_KEY = "openrouter-model-history";
const OPENROUTER_HISTORY_MAX = 15;

export function useOpenRouterHistory(): [string[], (model: string) => void] {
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

export function ProviderMatrix({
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

export function enabledProviders(rows: ProviderRow[]) {
  return rows
    .filter((r) => r.enabled && r.model.trim())
    .map((r) => ({ provider: r.provider, model: r.model.trim() }));
}
