"use client";

import { use } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import { Id } from "../../../../../convex/_generated/dataModel";
import ChapterStatusRow from "@/components/admin/ChapterStatusRow";

const backLinkClass =
  "font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink";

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

export default function BookDetailPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const { bookId } = use(params);
  const book = useQuery(api.userBooks.getMyBook, {
    bookId: bookId as Id<"books">,
  });

  if (book === undefined) {
    return (
      <div>
        <Link href="/my-books" className={backLinkClass}>
          &larr; Back to my books
        </Link>
        <p className="mt-8 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint">
          Loading&hellip;
        </p>
      </div>
    );
  }

  if (book === null) {
    return (
      <div>
        <Link href="/my-books" className={backLinkClass}>
          &larr; Back to my books
        </Link>
        <p className="mt-8 text-ink-muted">
          Book not found — head back to your shelf.
        </p>
      </div>
    );
  }

  return (
    <div>
      <Link href="/my-books" className={backLinkClass}>
        &larr; Back to my books
      </Link>

      <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-serif text-3xl font-medium tracking-tight text-ink">
            {book.title}
          </h1>
          <p className="mt-2 font-serif text-sm uppercase tracking-[0.12em] text-ink-muted">
            {book.author}
          </p>
        </div>
        <div className="shrink-0 pt-1.5">
          <StatusBadge status={book.status} />
        </div>
      </div>

      {book.description && (
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-muted">
          {book.description}
        </p>
      )}

      <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-8">
        <p className="eyebrow">
          <span className="text-rubric">¶</span> Chapters
        </p>
        <Link
          href={`/my-books/${bookId}/chapters/new`}
          className="btn btn-primary"
        >
          Add chapter
        </Link>
      </div>

      {book.chapters.length === 0 ? (
        <div className="mt-6 rounded-md border border-line bg-sheet px-6 py-10 text-center">
          <p className="font-serif text-lg font-medium tracking-tight text-ink">
            No chapters yet
          </p>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Add the first chapter to start the gloss.
          </p>
        </div>
      ) : (
        <div className="mt-5 space-y-2">
          {book.chapters.map((chapter) => (
            <ChapterStatusRow
              key={chapter._id}
              chapter={chapter}
              bookSlug={book.slug}
              bookId={bookId as Id<"books">}
              basePath="/my-books"
            />
          ))}
        </div>
      )}
    </div>
  );
}
