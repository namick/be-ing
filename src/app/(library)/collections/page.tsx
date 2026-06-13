"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";

function SkeletonCollection() {
  return (
    <div className="min-h-44 animate-pulse rounded-md border border-line bg-sheet p-6">
      <div className="h-0.5 w-8 bg-line" />
      <div className="mt-5 h-6 w-2/3 rounded bg-line" />
      <div className="mt-3 h-4 w-full rounded bg-vellum" />
      <div className="mt-2 h-4 w-3/4 rounded bg-vellum" />
      <div className="mt-6 h-3 w-16 rounded bg-vellum" />
    </div>
  );
}

export default function CollectionsPage() {
  const collections = useQuery(api.library.listCollections);

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
      {/* Page header */}
      <p className="eyebrow">
        <span className="text-rubric">⁂</span> Collections
      </p>
      <h1 className="mt-4 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl">
        Curated shelves.
      </h1>
      <p className="mt-4 max-w-xl text-[1.0625rem] leading-relaxed text-ink-muted">
        Selections of books on related themes — places to start, and arguments
        to follow.
      </p>

      {/* Loading */}
      {collections === undefined && (
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <SkeletonCollection key={i} />
          ))}
        </div>
      )}

      {/* Empty */}
      {collections && collections.length === 0 && (
        <p className="mt-16 max-w-md font-serif text-xl italic leading-relaxed text-ink-muted">
          Nothing here yet &mdash;{" "}
          <Link
            href="/browse"
            className="not-italic underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
          >
            browse the library
          </Link>{" "}
          instead.
        </p>
      )}

      {/* Collection cards */}
      {collections && collections.length > 0 && (
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {collections.map((collection) => (
            <Link
              key={collection._id}
              href={`/collections/${collection.slug}`}
              className="group flex min-h-44 flex-col rounded-md border border-line bg-sheet p-6 transition-all duration-150 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[0_2px_12px_rgba(32,34,43,0.06)]"
            >
              <span className="h-0.5 w-8 bg-rubric transition-all duration-200 group-hover:w-12" />
              <h2 className="mt-5 font-serif text-xl font-medium leading-snug tracking-tight text-ink">
                {collection.title}
              </h2>
              <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-muted">
                {collection.description}
              </p>
              <p className="mt-auto pt-5 font-mono text-[0.625rem] uppercase tracking-[0.14em] text-ink-faint">
                {collection.bookIds.length}{" "}
                {collection.bookIds.length === 1 ? "book" : "books"}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
