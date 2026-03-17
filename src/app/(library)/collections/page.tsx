"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";

function SkeletonCollection() {
  return (
    <div className="animate-pulse rounded-lg border border-stone-200 bg-white p-6">
      <div className="h-6 w-2/3 rounded bg-stone-200" />
      <div className="mt-3 h-4 w-full rounded bg-stone-100" />
      <div className="mt-2 h-4 w-3/4 rounded bg-stone-100" />
      <div className="mt-4 h-4 w-24 rounded bg-stone-100" />
    </div>
  );
}

export default function CollectionsPage() {
  const collections = useQuery(api.library.listCollections);

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight text-stone-900">
        Collections
      </h1>
      <p className="mt-2 text-stone-500">
        Curated selections of books on related themes.
      </p>

      {/* Loading */}
      {collections === undefined && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <SkeletonCollection key={i} />
          ))}
        </div>
      )}

      {/* Empty */}
      {collections && collections.length === 0 && (
        <p className="mt-8 text-stone-500">No collections yet.</p>
      )}

      {/* Collection cards */}
      {collections && collections.length > 0 && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {collections.map((collection) => (
            <Link
              key={collection._id}
              href={`/collections/${collection.slug}`}
              className="group rounded-lg border border-stone-200 bg-white p-6 transition-colors hover:border-stone-400"
            >
              <h2 className="font-serif text-xl font-semibold text-stone-900 group-hover:text-stone-700">
                {collection.title}
              </h2>
              <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-stone-500">
                {collection.description}
              </p>
              <p className="mt-4 text-xs text-stone-400">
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
