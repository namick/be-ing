"use client";

import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";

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

export default function SearchPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const queryParam = searchParams.get("q") ?? "";
  const [inputValue, setInputValue] = useState(queryParam);

  const results = useQuery(
    api.library.search,
    queryParam.trim() ? { queryText: queryParam } : "skip",
  );

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Sync input value when URL param changes externally
  useEffect(() => {
    setInputValue(queryParam);
  }, [queryParam]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (trimmed) {
      router.push(`/search?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/search");
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight text-stone-900">
        Search
      </h1>

      <form onSubmit={handleSubmit} className="mt-6">
        <div className="flex gap-3">
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Search books..."
            className="flex-1 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
          />
          <button
            type="submit"
            className="rounded-lg bg-stone-800 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-stone-700"
          >
            Search
          </button>
        </div>
      </form>

      {/* Loading state */}
      {queryParam.trim() && results === undefined && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      {/* Empty query */}
      {!queryParam.trim() && (
        <p className="mt-8 text-stone-500">
          Enter a search term to find books.
        </p>
      )}

      {/* No results */}
      {queryParam.trim() && results && results.length === 0 && (
        <p className="mt-8 text-stone-500">
          No results for &ldquo;{queryParam}&rdquo;
        </p>
      )}

      {/* Results grid */}
      {results && results.length > 0 && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((book) => (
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
