"use client";

import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useState } from "react";

export default function SeedPage() {
  const seedMutation = useMutation(api.seed.seedDemoContent);
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSeed = async () => {
    setLoading(true);
    setStatus(null);
    try {
      const result = await seedMutation();
      setStatus(
        result.status === "skipped"
          ? "Skipped — book already exists."
          : "Seeded successfully!",
      );
    } catch (err) {
      setStatus(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-stone-50 gap-6">
      <h1 className="text-2xl font-bold text-stone-900">Seed Database</h1>
      <p className="text-stone-500 max-w-md text-center">
        Populate the database with sample content from Plato&apos;s
        &ldquo;Theaetetus&rdquo; (trans. Jowett, public domain) for development
        testing.
      </p>
      <button
        onClick={handleSeed}
        disabled={loading}
        className="px-6 py-3 bg-stone-900 text-white rounded-lg hover:bg-stone-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
      >
        {loading ? "Seeding..." : "Seed Content"}
      </button>
      {status && (
        <p
          className={`text-sm ${status.startsWith("Error") ? "text-red-600" : "text-green-700"}`}
        >
          {status}
        </p>
      )}
    </div>
  );
}
