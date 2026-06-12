"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import { BookCard, BookCardSkeleton } from "@/components/site/BookCard";

export default function CollectionDetailPage() {
  const params = useParams();
  const slug = params.slug as string;

  const collection = useQuery(api.library.getCollection, { slug });

  if (collection === undefined) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
        <div className="animate-pulse">
          <div className="h-3 w-24 rounded bg-vellum" />
          <div className="mt-5 h-10 w-64 rounded bg-line" />
          <div className="mt-5 h-5 w-full max-w-xl rounded bg-vellum" />
          <div className="mt-2 h-5 w-2/3 max-w-md rounded bg-vellum" />
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <BookCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  if (collection === null) {
    return (
      <div className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
        <p className="eyebrow">
          <span className="text-rubric">‡</span> Collection
        </p>
        <p className="mt-6 max-w-md font-serif text-xl italic leading-relaxed text-ink-muted">
          This collection doesn&rsquo;t exist &mdash; it may have been moved or
          unpublished.
        </p>
        <Link href="/collections" className="btn btn-outline mt-8">
          Back to collections
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
      <Link
        href="/collections"
        className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink"
      >
        &larr; Collections
      </Link>

      {/* Frontispiece */}
      <div className="mt-10">
        <p className="eyebrow">
          <span className="text-rubric">‡</span> Collection
        </p>
        <h1 className="mt-4 font-serif text-4xl font-medium leading-[1.1] tracking-tight text-ink sm:text-5xl">
          {collection.title}
        </h1>
        <p className="mt-5 max-w-2xl text-[1.0625rem] leading-relaxed text-ink-muted">
          {collection.description}
        </p>
        <p className="mt-5 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint">
          {collection.books.length}{" "}
          {collection.books.length === 1 ? "book" : "books"}
        </p>
      </div>

      {collection.books.length === 0 && (
        <p className="mt-16 max-w-md font-serif text-xl italic leading-relaxed text-ink-muted">
          Nothing on this shelf yet &mdash;{" "}
          <Link
            href="/browse"
            className="not-italic underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
          >
            browse the library
          </Link>{" "}
          while it fills.
        </p>
      )}

      {collection.books.length > 0 && (
        <div className="mt-12 grid gap-5 border-t border-line pt-10 sm:grid-cols-2 lg:grid-cols-3">
          {collection.books.map(
            (book) => book && <BookCard key={book._id} book={book} />,
          )}
        </div>
      )}
    </div>
  );
}
