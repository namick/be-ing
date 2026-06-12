"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { useParams } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { api } from "../../../../convex/_generated/api";

export default function BookPage() {
  const params = useParams<{ bookSlug: string }>();
  const bookSlug = params.bookSlug;
  const { userId } = useAuth();

  const book = useQuery(api.books.getBySlug, { slug: bookSlug });
  const chapters = useQuery(
    api.chapters.listByBook,
    book ? { bookId: book._id } : "skip",
  );

  const isOwner = book && userId && book.ownerId === userId;

  if (book === undefined) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper">
        <p className="font-mono text-xs uppercase tracking-[0.14em] text-ink-faint">
          Loading...
        </p>
      </div>
    );
  }

  if (book === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-paper">
        <h1 className="font-serif text-2xl font-medium tracking-tight text-ink">
          Book not found
        </h1>
        <Link
          href="/browse"
          className="mt-6 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink"
        >
          &larr; Back to library
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper">
      <div className="mx-auto max-w-2xl px-6 py-16 sm:py-20">
        {isOwner && (
          <div className="flex justify-end">
            <Link
              href={`/my-books/${book._id}`}
              className="rounded border border-line px-2.5 py-1 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:border-line-strong hover:text-ink"
            >
              Manage
            </Link>
          </div>
        )}

        {/* Title page */}
        <header className="mt-16 text-center sm:mt-24">
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-ink-muted">
            {book.era || "From the library"}
          </p>
          <h1 className="mt-6 font-serif text-4xl font-medium tracking-tight text-ink sm:text-5xl">
            {book.title}
          </h1>
          <p className="mt-5 text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted">
            {book.author}
          </p>
          <div className="mx-auto mt-8 h-0.5 w-12 bg-rubric" />
          {book.description && (
            <p className="mx-auto mt-8 max-w-xl text-left text-[1.0625rem] leading-relaxed text-ink-muted">
              {book.description}
            </p>
          )}
        </header>

        {/* Contents */}
        <section className="mt-20 sm:mt-24">
          <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-ink-muted">
            <span className="text-rubric">&para;</span> Contents
          </h2>

          {chapters === undefined ? (
            <p className="mt-6 italic text-ink-faint">Loading chapters...</p>
          ) : chapters.length === 0 ? (
            <p className="mt-6 italic text-ink-faint">
              No chapters yet — check back soon
            </p>
          ) : (
            <ol className="mt-6 space-y-3">
              {chapters.map((chapter, index) => (
                <li key={chapter._id}>
                  <Link
                    href={`/${bookSlug}/${chapter.slug}`}
                    className="group flex items-baseline gap-3 py-1"
                  >
                    <span className="w-6 shrink-0 text-right font-mono text-xs tabular-nums text-rubric">
                      {index + 1}
                    </span>
                    <span className="font-serif text-lg text-ink decoration-rubric underline-offset-4 group-hover:underline">
                      {chapter.title}
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex-1 border-b border-dotted border-line-strong"
                    />
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
