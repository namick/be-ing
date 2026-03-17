"use client";

import { useState } from "react";
import { ALL_PROMPTS, type PromptDefinition } from "@/lib/ai/prompts";

function PromptCard({
  prompt: p,
  isExpanded,
  onToggle,
}: {
  prompt: PromptDefinition;
  isExpanded: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white">
      <button
        onClick={onToggle}
        className="flex w-full items-start justify-between px-5 py-4 text-left"
      >
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-stone-900">{p.name}</h3>
            {p.hasTools && (
              <span className="rounded bg-blue-100 px-1.5 py-0.5 text-xs font-medium text-blue-700">
                tools
              </span>
            )}
            <span className="rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-500">
              maxTurns: {p.maxTurns}
            </span>
          </div>
          <p className="mt-1 text-sm text-stone-600">{p.description}</p>
          <div className="mt-2 flex items-center gap-3 text-xs text-stone-400">
            <span className="font-mono">{p.source}</span>
            <span>|</span>
            <span className="font-mono">{p.command}</span>
          </div>
        </div>
        <svg
          className={`mt-1 h-5 w-5 shrink-0 text-stone-400 transition-transform ${isExpanded ? "rotate-180" : ""}`}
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
      {isExpanded && (
        <div className="border-t border-stone-100 px-5 py-4">
          <pre className="max-h-[600px] overflow-auto whitespace-pre-wrap rounded-md bg-stone-50 p-4 font-mono text-xs leading-relaxed text-stone-800">
            {p.template}
          </pre>
        </div>
      )}
    </div>
  );
}

export default function PromptsPage() {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  function toggle(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function expandAll() {
    setExpandedIds(new Set(ALL_PROMPTS.map((p) => p.id)));
  }

  function collapseAll() {
    setExpandedIds(new Set());
  }

  const grouped = {
    import: ALL_PROMPTS.filter((p) => p.command === "pnpm import-book"),
    process: ALL_PROMPTS.filter((p) => p.command === "pnpm process-chapter"),
    review: ALL_PROMPTS.filter((p) => p.command === "pnpm review-book"),
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">AI Prompts</h1>
          <p className="mt-1 text-sm text-stone-500">
            All prompts used by the CLI processing pipeline.{" "}
            {ALL_PROMPTS.length} prompts across{" "}
            {new Set(ALL_PROMPTS.map((p) => p.source)).size} files.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={expandAll}
            className="rounded-md border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Expand All
          </button>
          <button
            onClick={collapseAll}
            className="rounded-md border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
          >
            Collapse All
          </button>
        </div>
      </div>

      <div className="mt-8">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-stone-400">
          Import Pipeline
        </h2>
        <p className="mb-4 text-xs text-stone-500">
          Used by{" "}
          <code className="rounded bg-stone-100 px-1 py-0.5">
            pnpm import-book
          </code>{" "}
          when downloading and importing books from Project Gutenberg.
        </p>
        <div className="space-y-3">
          {grouped.import.map((p) => (
            <PromptCard
              key={p.id}
              prompt={p}
              isExpanded={expandedIds.has(p.id)}
              onToggle={() => toggle(p.id)}
            />
          ))}
        </div>
      </div>

      <div className="mt-10">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-stone-400">
          Chapter Processing
        </h2>
        <p className="mb-4 text-xs text-stone-500">
          Used by{" "}
          <code className="rounded bg-stone-100 px-1 py-0.5">
            pnpm process-chapter
          </code>{" "}
          when processing a chapter with AI for sections, terms, and
          definitions.
        </p>
        <div className="space-y-3">
          {grouped.process.map((p) => (
            <PromptCard
              key={p.id}
              prompt={p}
              isExpanded={expandedIds.has(p.id)}
              onToggle={() => toggle(p.id)}
            />
          ))}
        </div>
      </div>

      <div className="mt-10">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-stone-400">
          Book Review
        </h2>
        <p className="mb-4 text-xs text-stone-500">
          Used by{" "}
          <code className="rounded bg-stone-100 px-1 py-0.5">
            pnpm review-book
          </code>{" "}
          to review all definitions for consistency after processing.
        </p>
        <div className="space-y-3">
          {grouped.review.map((p) => (
            <PromptCard
              key={p.id}
              prompt={p}
              isExpanded={expandedIds.has(p.id)}
              onToggle={() => toggle(p.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
