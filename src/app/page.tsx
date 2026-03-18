"use client";

import Link from "next/link";
import { Show, UserButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

function SkeletonCard() {
  return (
    <div className="animate-pulse rounded-lg border border-stone-200 bg-white p-6">
      <div className="h-5 w-3/4 rounded bg-stone-200" />
      <div className="mt-2 h-4 w-1/2 rounded bg-stone-100" />
      <div className="mt-4 flex gap-2">
        <div className="h-5 w-16 rounded-full bg-stone-100" />
      </div>
    </div>
  );
}

function SkeletonCollectionCard() {
  return (
    <div className="animate-pulse rounded-lg border border-stone-200 bg-white p-6">
      <div className="h-6 w-2/3 rounded bg-stone-200" />
      <div className="mt-3 h-4 w-full rounded bg-stone-100" />
      <div className="mt-2 h-4 w-3/4 rounded bg-stone-100" />
    </div>
  );
}

export default function Home() {
  const featured = useQuery(api.library.getFeatured);

  return (
    <div className="min-h-screen bg-stone-50">
      <div className="absolute right-6 top-6 flex items-center gap-4">
        <Show when="signed-in">
          <Link
            href="/my-books"
            className="text-sm text-stone-500 transition-colors hover:text-stone-900"
          >
            My Books
          </Link>
          <UserButton />
        </Show>
        <Show when="signed-out">
          <Link
            href="/sign-in"
            className="text-sm text-stone-500 transition-colors hover:text-stone-900"
          >
            Sign In
          </Link>
          <Link
            href="/sign-up"
            className="text-sm text-stone-500 transition-colors hover:text-stone-900"
          >
            Sign Up
          </Link>
        </Show>
      </div>

      {/* Hero */}
      <div className="flex flex-col items-center justify-center pb-16 pt-32">
        <h1 className="font-serif text-6xl font-light tracking-tight text-stone-900 sm:text-7xl">
          Be-ing
        </h1>
        <p className="mt-4 text-lg text-stone-500">
          Philosophy with context
        </p>
        <Link
          href="/browse"
          className="mt-12 border border-stone-300 px-8 py-3 text-sm tracking-wide text-stone-700 transition-colors hover:border-stone-500 hover:text-stone-900"
        >
          Browse Library
        </Link>
      </div>

      {/* Featured collections */}
      {featured === undefined && (
        <div className="mx-auto max-w-5xl px-6 pb-16">
          <div className="h-7 w-48 animate-pulse rounded bg-stone-200" />
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <SkeletonCollectionCard key={i} />
            ))}
          </div>
        </div>
      )}

      {featured && featured.collections.length > 0 && (
        <div className="mx-auto max-w-5xl px-6 pb-16">
          <h2 className="text-2xl font-bold tracking-tight text-stone-900">
            Featured Collections
          </h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.collections.map((collection) => (
              <Link
                key={collection._id}
                href={`/collections/${collection.slug}`}
                className="group rounded-lg border border-stone-200 bg-white p-6 transition-colors hover:border-stone-400"
              >
                <h3 className="font-serif text-xl font-semibold text-stone-900 group-hover:text-stone-700">
                  {collection.title}
                </h3>
                <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-stone-500">
                  {collection.description}
                </p>
                <p className="mt-3 text-xs text-stone-400">
                  {collection.bookIds.length}{" "}
                  {collection.bookIds.length === 1 ? "book" : "books"}
                </p>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Recent books */}
      {featured === undefined && (
        <div className="mx-auto max-w-5xl px-6 pb-20">
          <div className="h-7 w-40 animate-pulse rounded bg-stone-200" />
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        </div>
      )}

      {featured && featured.recentBooks.length > 0 && (
        <div className="mx-auto max-w-5xl px-6 pb-20">
          <h2 className="text-2xl font-bold tracking-tight text-stone-900">
            Recent Books
          </h2>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.recentBooks.map((book) => (
              <Link
                key={book._id}
                href={`/${book.slug}`}
                className="group rounded-lg border border-stone-200 bg-white p-6 transition-colors hover:border-stone-400"
              >
                <h3 className="font-serif text-xl font-semibold text-stone-900 group-hover:text-stone-700">
                  {book.title}
                </h3>
                <p className="mt-1 text-sm text-stone-600">{book.author}</p>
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
          <div className="mt-8 text-center">
            <Link
              href="/browse"
              className="text-sm text-stone-500 underline underline-offset-2 transition-colors hover:text-stone-800"
            >
              View full library
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
