"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";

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

function SkeletonCard() {
  return (
    <div className="animate-pulse rounded-lg border border-stone-200 bg-white p-6">
      <div className="h-5 w-3/4 rounded bg-stone-200" />
      <div className="mt-2 h-4 w-1/2 rounded bg-stone-100" />
      <div className="mt-4 h-12 w-full rounded bg-stone-100" />
      <div className="mt-4 flex gap-2">
        <div className="h-5 w-16 rounded-full bg-stone-100" />
        <div className="h-5 w-16 rounded-full bg-stone-100" />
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
    <div className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight text-stone-900">
        Browse
      </h1>

      {/* Filter bar */}
      <div className="mt-6 space-y-4">
        {/* Era chips */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-stone-500">Era</span>
          {ERA_OPTIONS.map((option) => (
            <button
              key={option}
              onClick={() => setEra(era === option ? undefined : option)}
              className={`rounded-full px-3 py-1 text-sm transition-colors ${
                era === option
                  ? "bg-stone-800 text-white"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              {option}
            </button>
          ))}
        </div>

        {/* Region chips */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-stone-500">Region</span>
          {REGION_OPTIONS.map((option) => (
            <button
              key={option}
              onClick={() =>
                setRegion(region === option ? undefined : option)
              }
              className={`rounded-full px-3 py-1 text-sm transition-colors ${
                region === option
                  ? "bg-stone-800 text-white"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              {option}
            </button>
          ))}
        </div>

        {/* School chips */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-stone-500">School</span>
          {SCHOOL_OPTIONS.map((option) => (
            <button
              key={option}
              onClick={() =>
                setSchool(school === option ? undefined : option)
              }
              className={`rounded-full px-3 py-1 text-sm transition-colors ${
                school === option
                  ? "bg-stone-800 text-white"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              {option}
            </button>
          ))}
        </div>

        {/* Topic chips */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-stone-500">Topic</span>
          {TOPIC_OPTIONS.map((option) => (
            <button
              key={option}
              onClick={() =>
                setTopic(topic === option ? undefined : option)
              }
              className={`rounded-full px-3 py-1 text-sm transition-colors ${
                topic === option
                  ? "bg-stone-800 text-white"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              {option}
            </button>
          ))}
        </div>

        {/* Clear filters */}
        {hasFilters && (
          <button
            onClick={clearFilters}
            className="text-sm text-stone-500 underline underline-offset-2 transition-colors hover:text-stone-800"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Loading state */}
      {books === undefined && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      {/* Empty state */}
      {books && books.length === 0 && (
        <p className="mt-8 text-stone-500">No books match your filters</p>
      )}

      {/* Book grid */}
      {books && books.length > 0 && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {books.map((book) => (
            <Link
              key={book._id}
              href={`/${book.slug}`}
              className="group rounded-lg border border-stone-200 bg-white p-6 transition-colors hover:border-stone-400"
            >
              <h2 className="font-serif text-xl font-semibold text-stone-900 group-hover:text-stone-700">
                {book.title}
              </h2>
              <p className="mt-1 text-sm text-stone-600">{book.author}</p>
              {book.description && (
                <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-stone-500">
                  {book.description}
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {book.era && (
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs text-stone-600">
                    {book.era}
                  </span>
                )}
                {book.region && (
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs text-stone-600">
                    {book.region}
                  </span>
                )}
                {book.school && (
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs text-stone-600">
                    {book.school}
                  </span>
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
