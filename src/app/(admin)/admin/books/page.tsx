"use client";

import Link from "next/link";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { useState } from "react";
import ReactMarkdown from "react-markdown";

const statusColors: Record<string, string> = {
  draft: "bg-stone-100 text-stone-600",
  processing: "bg-blue-100 text-blue-700",
  review: "bg-yellow-100 text-yellow-700",
  published: "bg-green-100 text-green-700",
};

function completionColor(value: number, total: number): string {
  if (total === 0) return "text-stone-400";
  if (value === total) return "text-green-700";
  if (value > 0) return "text-amber-600";
  return "text-red-600";
}

function StatBadge({
  label,
  value,
  total,
}: {
  label: string;
  value: number;
  total?: number;
}) {
  const color =
    total !== undefined ? completionColor(value, total) : "text-stone-700";

  return (
    <div className="text-center">
      <div className="text-xs text-stone-400">{label}</div>
      <div className={`text-sm font-medium ${color}`}>
        {total !== undefined ? `${value}/${total}` : value}
      </div>
    </div>
  );
}

function BookDetails({ bookId }: { bookId: Id<"books"> }) {
  const details = useQuery(api.stats.getBookDetails, { bookId });

  if (details === undefined) {
    return (
      <div className="border-t border-stone-100 bg-stone-50 px-4 py-3 text-xs text-stone-400">
        Loading details...
      </div>
    );
  }

  if (!details) return null;

  const { bookSlug, chapters } = details;

  return (
    <div className="border-t border-stone-100 bg-stone-50 px-4 py-3 text-xs">
      <div className="space-y-3">
        {chapters.map((ch) => {
          const isContent = ch.chapterType === "content";
          const isCompleted = ch.status === "review" || ch.status === "published";
          const chapterUrl = `/${bookSlug}/${ch.slug}`;

          return (
            <div key={ch._id} className="rounded border border-stone-200 bg-white">
              {/* Chapter header */}
              <div className="flex items-center gap-2 px-3 py-2">
                <a
                  href={chapterUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 flex-1 truncate font-medium text-stone-800 hover:text-blue-700 hover:underline"
                >
                  {ch.title}
                </a>
                {!isContent && (
                  <span className="shrink-0 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-400">
                    {ch.chapterType}
                  </span>
                )}
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${statusColors[ch.status] ?? ""}`}
                >
                  {ch.status}
                </span>
                {isContent && ch.definitionCount > 0 && (
                  <span
                    className={`shrink-0 text-[11px] font-medium ${completionColor(ch.definedCount, ch.definitionCount)}`}
                  >
                    {ch.definedCount}/{ch.definitionCount} terms
                  </span>
                )}
              </div>

              {/* Sections list */}
              {isContent && ch.sections.length > 0 && (
                <div className="border-t border-stone-100">
                  {ch.sections.map((sec, i) => {
                    const sectionUrl = `${chapterUrl}#${sec.sectionKey}`;
                    return (
                      <div
                        key={sec._id}
                        className={`flex items-center gap-2 px-3 py-1.5 ${
                          i > 0 ? "border-t border-stone-50" : ""
                        }`}
                      >
                        <a
                          href={sectionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-w-0 flex-1 truncate text-stone-500 hover:text-blue-600 hover:underline"
                        >
                          {sec.title}
                        </a>
                        {sec.definitionCount > 0 ? (
                          <span
                            className={`shrink-0 tabular-nums ${completionColor(sec.definedCount, sec.definitionCount)}`}
                          >
                            {sec.definedCount}/{sec.definitionCount}
                          </span>
                        ) : isCompleted ? (
                          <span className="shrink-0 text-stone-300">
                            0 terms
                          </span>
                        ) : (
                          <span className="shrink-0 text-stone-300">--</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Non-content chapters: no sections shown */}
              {!isContent && (
                <div className="border-t border-stone-100 px-3 py-1.5 text-stone-400 italic">
                  Supplementary material — not processed
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-3 flex gap-4 border-t border-stone-200 pt-2 text-[10px] text-stone-400">
        <span>
          <strong className="text-green-700">Green</strong> = complete
        </span>
        <span>
          <strong className="text-amber-600">Amber</strong> = in progress
        </span>
        <span>
          <strong className="text-red-600">Red</strong> = not started
        </span>
        <span className="flex-1" />
        <span>
          Sections = processed by AI &middot; Definitions = have real
          descriptions (not stubs)
        </span>
      </div>
    </div>
  );
}

function ReviewModal({
  bookId,
  bookTitle,
  onClose,
}: {
  bookId: Id<"books">;
  bookTitle: string;
  onClose: () => void;
}) {
  const reviews = useQuery(api.review.getBookReviews, { bookId });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      onClick={onClose}
    >
      <div
        className="mx-4 max-h-[80vh] w-full max-w-2xl overflow-hidden rounded-lg bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <h2 className="text-lg font-semibold text-stone-900">
            Reviews: {bookTitle}
          </h2>
          <button
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600"
          >
            &times;
          </button>
        </div>
        <div className="max-h-[calc(80vh-4rem)] overflow-y-auto px-6 py-4">
          {reviews === undefined && (
            <p className="text-sm text-stone-500">Loading...</p>
          )}
          {reviews && reviews.length === 0 && (
            <p className="text-sm text-stone-500">
              No reviews yet. Run{" "}
              <code className="rounded bg-stone-100 px-1.5 py-0.5 text-xs">
                pnpm review-book {bookId}
              </code>{" "}
              to generate one.
            </p>
          )}
          {reviews &&
            reviews.length > 0 &&
            reviews
              .slice()
              .sort((a, b) => b.reviewedAt - a.reviewedAt)
              .map((review) => (
                <div
                  key={review._id}
                  className="mb-4 rounded-lg border border-stone-200 p-4 last:mb-0"
                >
                  <div className="mb-3 flex items-center justify-between text-sm">
                    <span className="font-medium text-stone-700">
                      Score: {review.score}
                    </span>
                    <span className="text-stone-500">
                      {new Date(review.reviewedAt).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <div className="prose prose-sm prose-stone max-w-none">
                    <ReactMarkdown>{review.reviewText}</ReactMarkdown>
                  </div>
                </div>
              ))}
        </div>
      </div>
    </div>
  );
}

export default function AdminBooksPage() {
  const books = useQuery(api.books.listAll);
  const publishBook = useMutation(api.books.publishBook);
  const recalculateAll = useMutation(api.stats.recalculateAllBookStats);
  const [publishingId, setPublishingId] = useState<Id<"books"> | null>(null);
  const [reviewBookId, setReviewBookId] = useState<Id<"books"> | null>(null);
  const [recalculating, setRecalculating] = useState(false);
  const [expandedBookId, setExpandedBookId] = useState<Id<"books"> | null>(
    null,
  );

  async function handlePublish(bookId: Id<"books">) {
    setPublishingId(bookId);
    try {
      await publishBook({ bookId });
    } finally {
      setPublishingId(null);
    }
  }

  async function handleRecalculateAll() {
    setRecalculating(true);
    try {
      await recalculateAll({});
    } finally {
      setRecalculating(false);
    }
  }

  const reviewBook = books?.find((b) => b._id === reviewBookId);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">
          Books
        </h1>
        <div className="flex gap-2">
          <button
            onClick={handleRecalculateAll}
            disabled={recalculating}
            className="rounded-md bg-stone-200 px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-300 disabled:opacity-50"
          >
            {recalculating ? "Recalculating..." : "Refresh Stats"}
          </button>
          <Link
            href="/admin/books/new"
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-700"
          >
            Add Book
          </Link>
        </div>
      </div>

      {books === undefined && (
        <p className="mt-8 text-sm text-stone-500">Loading...</p>
      )}

      {books && books.length === 0 && (
        <p className="mt-8 text-sm text-stone-500">
          No books yet. Create your first one.
        </p>
      )}

      {books && books.length > 0 && (
        <div className="mt-6 space-y-2">
          {books.map((book) => {
            const s = book.stats;
            const isExpanded = expandedBookId === book._id;
            const isComplete = s
              ? s.completedSectionCount === s.sectionCount &&
                s.definedCount === s.definitionCount &&
                s.sectionCount > 0
              : false;

            return (
              <div
                key={book._id}
                className={`overflow-hidden rounded-lg border bg-white transition-colors ${
                  isComplete
                    ? "border-green-200"
                    : "border-stone-200 hover:border-stone-300"
                }`}
              >
                {/* Row 1: Title, status, actions */}
                <div className="flex items-center gap-3 px-4 py-2.5">
                  <Link
                    href={`/admin/books/${book._id}`}
                    className="min-w-0 flex-1 truncate font-medium text-stone-900 hover:underline"
                  >
                    {book.title}
                  </Link>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[book.status] ?? ""}`}
                  >
                    {book.status}
                  </span>
                  <div className="flex shrink-0 gap-1.5">
                    <button
                      onClick={() => setReviewBookId(book._id)}
                      className="rounded bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600 transition-colors hover:bg-stone-200"
                    >
                      Reviews
                    </button>
                    {book.status !== "published" && (
                      <button
                        onClick={() => handlePublish(book._id)}
                        disabled={publishingId === book._id}
                        className="rounded bg-green-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-green-500 disabled:opacity-50"
                      >
                        {publishingId === book._id ? "..." : "Publish"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Row 2: Author, metadata, stats */}
                <div className="flex items-center gap-4 border-t border-stone-100 bg-stone-50/50 px-4 py-2 text-xs">
                  <span className="min-w-0 shrink-0 text-stone-500">
                    {book.author}
                  </span>
                  {book.era && (
                    <span className="hidden text-stone-400 sm:inline">
                      {book.era}
                    </span>
                  )}
                  {book.region && (
                    <span className="hidden text-stone-400 md:inline">
                      {book.region}
                    </span>
                  )}
                  <div className="flex-1" />
                  {s ? (
                    <div className="flex items-center gap-4">
                      <StatBadge
                        label="Chapters"
                        value={s.completedChapterCount ?? s.contentChapterCount}
                        total={s.contentChapterCount}
                      />
                      <StatBadge
                        label="Sections"
                        value={s.completedSectionCount}
                        total={s.sectionCount}
                      />
                      <StatBadge
                        label="Definitions"
                        value={s.definedCount}
                        total={s.definitionCount}
                      />
                      <button
                        onClick={() =>
                          setExpandedBookId(isExpanded ? null : book._id)
                        }
                        className="ml-1 rounded p-0.5 text-stone-400 transition-colors hover:bg-stone-200 hover:text-stone-600"
                        title={isExpanded ? "Hide details" : "Show details"}
                      >
                        <svg
                          className={`h-4 w-4 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={2}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M19 9l-7 7-7-7"
                          />
                        </svg>
                      </button>
                    </div>
                  ) : (
                    <span className="text-stone-300">no stats</span>
                  )}
                </div>

                {/* Expandable detail panel */}
                {isExpanded && <BookDetails bookId={book._id} />}
              </div>
            );
          })}
        </div>
      )}

      {reviewBookId && reviewBook && (
        <ReviewModal
          bookId={reviewBookId}
          bookTitle={reviewBook.title}
          onClose={() => setReviewBookId(null)}
        />
      )}
    </div>
  );
}
