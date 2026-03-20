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
  const [publishingId, setPublishingId] = useState<Id<"books"> | null>(null);
  const [reviewBookId, setReviewBookId] = useState<Id<"books"> | null>(null);

  async function handlePublish(bookId: Id<"books">) {
    setPublishingId(bookId);
    try {
      await publishBook({ bookId });
    } finally {
      setPublishingId(null);
    }
  }

  const reviewBook = books?.find((b) => b._id === reviewBookId);

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">
          Books
        </h1>
        <Link
          href="/admin/books/new"
          className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-700"
        >
          Add Book
        </Link>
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
        <div className="mt-6 overflow-hidden rounded-lg border border-stone-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50">
              <tr>
                <th className="px-4 py-3 font-medium text-stone-600">Title</th>
                <th className="hidden px-4 py-3 font-medium text-stone-600 sm:table-cell">
                  Author
                </th>
                <th className="hidden px-4 py-3 font-medium text-stone-600 md:table-cell">
                  Era
                </th>
                <th className="hidden px-4 py-3 font-medium text-stone-600 md:table-cell">
                  Region
                </th>
                <th className="px-4 py-3 font-medium text-stone-600">
                  Status
                </th>
                <th className="px-4 py-3 font-medium text-stone-600">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {books.map((book) => (
                <tr
                  key={book._id}
                  className="transition-colors hover:bg-stone-50"
                >
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/books/${book._id}`}
                      className="font-medium text-stone-900 hover:underline"
                    >
                      {book.title}
                    </Link>
                  </td>
                  <td className="hidden px-4 py-3 text-stone-600 sm:table-cell">
                    {book.author}
                  </td>
                  <td className="hidden px-4 py-3 text-stone-500 md:table-cell">
                    {book.era ?? "-"}
                  </td>
                  <td className="hidden px-4 py-3 text-stone-500 md:table-cell">
                    {book.region ?? "-"}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[book.status] ?? ""}`}
                    >
                      {book.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        onClick={() => setReviewBookId(book._id)}
                        className="rounded-md bg-stone-200 px-3 py-1 text-xs font-medium text-stone-700 transition-colors hover:bg-stone-300"
                      >
                        Reviews
                      </button>
                      {book.status !== "published" && (
                        <button
                          onClick={() => handlePublish(book._id)}
                          disabled={publishingId === book._id}
                          className="rounded-md bg-green-600 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-green-500 disabled:opacity-50"
                        >
                          {publishingId === book._id
                            ? "Publishing..."
                            : "Publish"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
