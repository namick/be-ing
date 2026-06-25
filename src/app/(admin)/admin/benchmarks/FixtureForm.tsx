"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/../convex/_generated/api";
import { ALL_PROMPTS, extractPlaceholders } from "@/lib/ai/prompts";
import { TASKS } from "@/lib/benchmark/tasks";

// Fields that should render as a multi-line <textarea>. Everything else
// (term, author, bookTitle, structureType, authorShortName, …) is a short
// single-line <input>.
const LONG_FORM_FIELDS = new Set(["sectionContent", "rawText"]);

function promptName(promptId: string): string {
  return ALL_PROMPTS.find((p) => p.id === promptId)?.name ?? promptId;
}

function promptCommand(promptId: string): string {
  return ALL_PROMPTS.find((p) => p.id === promptId)?.command ?? "other";
}

export function FixtureForm({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: (slug: string) => void;
}) {
  const benchmarkablePromptIds = useMemo(() => Object.keys(TASKS), []);
  const createFixture = useMutation(api.benchmarks.createFixture);

  // Existing suites — for the datalist so the user can reuse or coin one.
  const allFixtures = useQuery(api.benchmarks.listFixtures, {});
  const existingSuites = useMemo(
    () => Array.from(new Set((allFixtures ?? []).map((f) => f.suite))).sort(),
    [allFixtures],
  );

  const [promptId, setPromptId] = useState<string>(benchmarkablePromptIds[0]);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [label, setLabel] = useState("");
  const [suite, setSuite] = useState("");
  const [note, setNote] = useState("");
  const [slug, setSlug] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // The fields this task needs = its prompt template's placeholders.
  const fields = useMemo(() => {
    const def = ALL_PROMPTS.find((p) => p.id === promptId);
    return def ? extractPlaceholders(def.template) : [];
  }, [promptId]);

  // Group benchmarkable prompts by command for the task picker (like RunForm).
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

  function onTaskChange(id: string) {
    setPromptId(id);
    setVars({}); // fields change with the task — start fresh
  }

  function setVar(name: string, value: string) {
    setVars((prev) => ({ ...prev, [name]: value }));
  }

  const allFieldsFilled = fields.every((f) => (vars[f] ?? "").trim() !== "");
  const canSubmit =
    label.trim() !== "" &&
    suite.trim() !== "" &&
    fields.length > 0 &&
    allFieldsFilled &&
    !submitting;

  async function submit() {
    if (!canSubmit) return;
    // Only send the fields this task declares, trimmed.
    const cleanVars: Record<string, string> = {};
    for (const f of fields) cleanVars[f] = (vars[f] ?? "").trim();

    setSubmitting(true);
    setError("");
    try {
      const newSlug = await createFixture({
        promptId,
        suite: suite.trim(),
        label: label.trim(),
        vars: cleanVars,
        slug: slug.trim() || undefined,
        note: note.trim() || undefined,
      });
      onCreated(newSlug);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
      setSubmitting(false);
    }
  }

  const inputClass =
    "w-full rounded-md border border-stone-300 px-3 py-1.5 text-sm text-stone-800 focus:border-stone-500 focus:outline-none";

  return (
    <div>
      <button
        onClick={onCancel}
        className="text-sm text-stone-500 hover:text-stone-800"
      >
        ← Back
      </button>

      <h2 className="mt-3 text-lg font-semibold text-stone-900">New fixture</h2>
      <p className="mt-1 text-sm text-stone-500">
        A fixture is a fixed input for a task. Its fields are the task prompt’s
        template variables.
      </p>

      <div className="mt-6 max-w-2xl space-y-4 rounded-lg border border-stone-200 bg-white p-5">
        {/* Task */}
        <div>
          <label className="mb-1 block text-xs font-medium text-stone-600">
            Task
          </label>
          <select
            value={promptId}
            onChange={(e) => onTaskChange(e.target.value)}
            className={inputClass}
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

        {/* Dynamic fields = template placeholders */}
        {fields.map((name) => (
          <div key={name}>
            <label className="mb-1 block text-xs font-medium text-stone-600">
              {name}
            </label>
            {LONG_FORM_FIELDS.has(name) ? (
              <textarea
                value={vars[name] ?? ""}
                onChange={(e) => setVar(name, e.target.value)}
                rows={8}
                className={`${inputClass} font-mono leading-relaxed`}
              />
            ) : (
              <input
                value={vars[name] ?? ""}
                onChange={(e) => setVar(name, e.target.value)}
                className={inputClass}
              />
            )}
          </div>
        ))}

        {/* Label */}
        <div>
          <label className="mb-1 block text-xs font-medium text-stone-600">
            Label
          </label>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Human-readable name for this fixture"
            className={inputClass}
          />
        </div>

        {/* Suite */}
        <div>
          <label className="mb-1 block text-xs font-medium text-stone-600">
            Suite
          </label>
          <input
            value={suite}
            onChange={(e) => setSuite(e.target.value)}
            list="fixture-suites"
            placeholder="e.g. definitions, structure"
            className={inputClass}
          />
          <datalist id="fixture-suites">
            {existingSuites.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </div>

        {/* Note (optional) */}
        <div>
          <label className="mb-1 block text-xs font-medium text-stone-600">
            Note <span className="text-stone-400">(optional)</span>
          </label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={inputClass}
          />
        </div>

        {/* Slug (optional, advanced) */}
        <div>
          <label className="mb-1 block text-xs font-medium text-stone-600">
            Slug{" "}
            <span className="text-stone-400">
              (optional — derived from the label if blank)
            </span>
          </label>
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="auto"
            className={`${inputClass} font-mono`}
          />
        </div>

        <div className="flex items-center gap-3 pt-1">
          <button
            onClick={submit}
            disabled={!canSubmit}
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-900 disabled:opacity-50"
          >
            {submitting ? "Creating…" : "Create fixture"}
          </button>
          <button
            onClick={onCancel}
            className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-50"
          >
            Cancel
          </button>
        </div>

        {error && (
          <p className="whitespace-pre-wrap text-xs text-red-600">{error}</p>
        )}
      </div>
    </div>
  );
}
