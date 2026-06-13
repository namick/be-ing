"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { BookCard, BookCardSkeleton } from "@/components/site/BookCard";

const ERA_OPTIONS = ["Ancient", "Medieval", "Early Modern", "Modern", "Contemporary"];
const REGION_OPTIONS = ["Western", "Indian", "Chinese", "Japanese", "African", "Latin American", "Middle Eastern", "Indigenous"];
const SCHOOL_OPTIONS = ["Analytic", "Continental", "Pragmatist", "Existentialist", "Scholastic", "Stoic", "Buddhist", "Islamic", "Christian", "Jewish", "Confucian", "Daoist", "Phenomenological"];
const TOPIC_OPTIONS = [
  "Metaphysics", "Ontology", "Epistemology", "Ethics", "Logic", "Aesthetics",
  "Political Philosophy", "Philosophy of Mind", "Philosophy of Language",
  "Philosophy of Science", "Philosophy of Religion", "Consciousness Studies",
  "Free Will", "Virtue Ethics", "Justice", "Phenomenology of Embodiment",
  "Theology", "Mysticism", "Nihilism", "Skepticism",
];

function FilterRow({
  label,
  options,
  value,
  onSelect,
}: {
  label: string;
  options: string[];
  value: string | undefined;
  onSelect: (option: string | undefined) => void;
}) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-2 sm:flex-nowrap">
      <span className="w-full shrink-0 pt-1 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint sm:w-14">
        {label}
      </span>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = value === option;
          return (
            <button
              key={option}
              onClick={() => onSelect(active ? undefined : option)}
              aria-pressed={active}
              className={`rounded border px-3 py-1 font-mono text-[0.6875rem] uppercase tracking-[0.14em] transition-colors ${
                active
                  ? "border-rubric text-rubric"
                  : "border-line text-ink-muted hover:border-line-strong hover:text-ink"
              }`}
            >
              {option}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function BrowsePage() {
  const [era, setEra] = useState<string | undefined>(undefined);
  const [region, setRegion] = useState<string | undefined>(undefined);
  const [school, setSchool] = useState<string | undefined>(undefined);
  const [topic, setTopic] = useState<string | undefined>(undefined);

  const books = useQuery(api.library.browse, { era, region, school, topic });

  const hasFilters = era !== undefined || region !== undefined || school !== undefined || topic !== undefined;

  function clearFilters() {
    setEra(undefined);
    setRegion(undefined);
    setSchool(undefined);
    setTopic(undefined);
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
      {/* Page header */}
      <p className="eyebrow">
        <span className="text-rubric">§</span> The library
      </p>
      <h1 className="mt-4 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl">
        Browse the shelves.
      </h1>
      <p className="mt-4 max-w-xl text-[1.0625rem] leading-relaxed text-ink-muted">
        Every book here is public domain, fully glossed, and free to read.
      </p>

      {/* Filter bar */}
      <div className="mt-10 space-y-4 border-t border-line pt-8">
        <FilterRow label="Era" options={ERA_OPTIONS} value={era} onSelect={setEra} />
        <FilterRow label="Region" options={REGION_OPTIONS} value={region} onSelect={setRegion} />
        <FilterRow label="School" options={SCHOOL_OPTIONS} value={school} onSelect={setSchool} />
        <FilterRow label="Topic" options={TOPIC_OPTIONS} value={topic} onSelect={setTopic} />

        {hasFilters && (
          <button
            onClick={clearFilters}
            className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Loading state */}
      {books === undefined && (
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <BookCardSkeleton key={i} />
          ))}
        </div>
      )}

      {/* Empty state */}
      {books && books.length === 0 && (
        <div className="mt-16 max-w-md">
          <p className="font-serif text-xl italic leading-relaxed text-ink-muted">
            {hasFilters
              ? "No books match these filters."
              : "The shelves are being stocked — check back soon."}
          </p>
          {hasFilters && (
            <button
              onClick={clearFilters}
              className="mt-4 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
            >
              Clear filters and see everything
            </button>
          )}
        </div>
      )}

      {/* Book grid */}
      {books && books.length > 0 && (
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {books.map((book) => (
            <BookCard key={book._id} book={book} />
          ))}
        </div>
      )}
    </div>
  );
}
