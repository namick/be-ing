"use client";

import { useState } from "react";
import { RunForm } from "./RunForm";
import { FixtureCompare } from "./FixtureCompare";
import { Leaderboard } from "./Leaderboard";

type Tab = "run" | "fixtures" | "leaderboard";

const TABS: { id: Tab; label: string }[] = [
  { id: "run", label: "Run" },
  { id: "fixtures", label: "Fixtures" },
  { id: "leaderboard", label: "Leaderboard" },
];

export default function BenchmarksPage() {
  const [tab, setTab] = useState<Tab>("run");

  return (
    <div className="mx-auto max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Benchmarks</h1>
        <p className="mt-1 text-sm text-stone-500">
          Compare models and prompts side by side. Runs execute locally against
          your dev environment.
        </p>
      </div>

      <div className="mt-6 flex gap-1 border-b border-stone-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              tab === t.id
                ? "border-stone-800 text-stone-900"
                : "border-transparent text-stone-500 hover:text-stone-800"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === "run" && <RunForm />}
        {tab === "fixtures" && <FixtureCompare />}
        {tab === "leaderboard" && <Leaderboard />}
      </div>
    </div>
  );
}
