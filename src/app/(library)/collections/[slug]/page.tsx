"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../../../convex/_generated/api";

function SkeletonCard() {
  return (
    <div className="animate-pulse rounded-lg border border-stone-200 bg-white p-6">
      <div className="h-5 w-3/4 rounded bg-stone-200" />
      <div className="mt-2 h-4 w-1/2 rounded bg-stone-100" />
      <div className="mt-4 h-12 w-full rounded bg-stone-100" />
    </div>
  );
}

export default function CollectionDetailPage() {
  const params = useParams();
  const slug = params.slug as string;

  const collection = useQuery(api.library.getCollection, { slug });

  if (collection === undefined) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-12">
        <div className="animate-pulse">
          <div className="h-8 w-64 rounded bg-stone-200" />
          <div className="mt-4 h-5 w-96 rounded bg-stone-100" />
        </div>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      </div>
    );
  }

  if (collection === null) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-12">
        <p className="text-stone-500">Collection not found.</p>
        <Link
          href="/collections"
          className="mt-4 inline-block text-sm text-stone-600 underline underline-offset-2 hover:text-stone-900"
        >
          Back to collections
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <Link
        href="/collections"
        className="text-sm text-stone-500 transition-colors hover:text-stone-800"
      >
        &larr; Back to collections
      </Link>

      <h1 className="mt-4 text-3xl font-bold tracking-tight text-stone-900">
        {collection.title}
      </h1>
      <p className="mt-2 text-stone-500">{collection.description}</p>

      {collection.books.length === 0 && (
        <p className="mt-8 text-stone-500">
          This collection has no books yet.
        </p>
      )}

      {collection.books.length > 0 && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {collection.books.map(
            (book) =>
              book && (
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
              ),
          )}
        </div>
      )}
    </div>
  );
}
