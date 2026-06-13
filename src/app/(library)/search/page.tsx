"use client";

import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { BookCard, BookCardSkeleton } from "@/components/site/BookCard";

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
    <div className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
      {/* Page header */}
      <p className="eyebrow">
        <span className="text-rubric">※</span> Search
      </p>
      <h1 className="mt-4 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl">
        {queryParam.trim() ? (
          <>
            Results for{" "}
            <span className="italic">&ldquo;{queryParam}&rdquo;</span>
          </>
        ) : (
          "Search the library."
        )}
      </h1>

      <form onSubmit={handleSubmit} className="mt-8 max-w-xl">
        <div className="flex gap-3">
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="A title or an author&hellip;"
            className="min-w-0 flex-1 rounded border border-line bg-sheet px-4 py-2.5 font-serif text-[1.0625rem] text-ink transition-colors placeholder:text-ink-faint hover:border-line-strong"
          />
          <button type="submit" className="btn btn-primary">
            Search
          </button>
        </div>
      </form>

      {/* Loading state */}
      {queryParam.trim() && results === undefined && (
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <BookCardSkeleton key={i} />
          ))}
        </div>
      )}

      {/* Empty query */}
      {!queryParam.trim() && (
        <p className="mt-12 max-w-md font-serif text-xl italic leading-relaxed text-ink-muted">
          Type a title or an author to search the shelves.
        </p>
      )}

      {/* No results */}
      {queryParam.trim() && results && results.length === 0 && (
        <p className="mt-12 max-w-md text-[1.0625rem] leading-relaxed text-ink-muted">
          No books match{" "}
          <span className="font-serif italic">&ldquo;{queryParam}&rdquo;</span>{" "}
          &mdash; try a broader term or{" "}
          <Link
            href="/browse"
            className="underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
          >
            browse the library
          </Link>
          .
        </p>
      )}

      {/* Results */}
      {results && results.length > 0 && (
        <>
          <p className="mt-12 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint">
            {results.length} {results.length === 1 ? "book" : "books"} found
          </p>
          <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((book) => (
              <BookCard key={book._id} book={book} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
