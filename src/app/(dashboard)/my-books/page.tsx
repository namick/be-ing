"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";

const STATUS_TONE: Record<string, string> = {
  draft: "text-ink-faint",
  processing: "text-rubric",
  review: "text-ink-muted",
  published: "text-laurel",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded border border-line px-2 py-0.5 font-mono text-[0.625rem] uppercase tracking-[0.12em] ${
        STATUS_TONE[status] ?? "text-ink-faint"
      }`}
    >
      {status}
    </span>
  );
}

export default function MyBooksPage() {
  const books = useQuery(api.userBooks.listMyBooks);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">
            <span className="text-rubric">†</span> Your shelf
          </p>
          <h1 className="mt-3 font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
            My books
          </h1>
        </div>
        <Link href="/my-books/new" className="btn btn-primary">
          Add a book
        </Link>
      </div>

      {books === undefined && (
        <div className="mt-10">
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint">
            Loading your shelf&hellip;
          </p>
        </div>
      )}

      {books !== undefined && books.length === 0 && (
        <div className="mt-14 rounded-md border border-line bg-sheet px-6 py-12 text-center">
          <p className="font-serif text-xl font-medium tracking-tight text-ink">
            Nothing on your shelf yet
          </p>
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-muted">
            Browse the open library, or bring a book of your own.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link href="/browse" className="btn btn-outline">
              Browse the library
            </Link>
            <Link href="/my-books/new" className="btn btn-primary">
              Add a book
            </Link>
          </div>
        </div>
      )}

      {books !== undefined && books.length > 0 && (
        <div className="mt-8 space-y-3">
          {books.map((book) => (
            <Link
              key={book._id}
              href={`/my-books/${book._id}`}
              className="block rounded-md border border-line bg-sheet p-5 transition-colors hover:border-line-strong"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <h2 className="font-serif text-lg font-medium tracking-tight text-ink">
                    {book.title}
                  </h2>
                  <p className="mt-1 font-serif text-sm uppercase tracking-[0.12em] text-ink-muted">
                    {book.author}
                  </p>
                  {book.description && (
                    <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-muted">
                      {book.description}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <StatusBadge status={book.status} />
                  <span className="font-mono text-[0.625rem] uppercase tracking-[0.12em] text-ink-faint">
                    {book.chapterCount}{" "}
                    {book.chapterCount === 1 ? "chapter" : "chapters"}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
