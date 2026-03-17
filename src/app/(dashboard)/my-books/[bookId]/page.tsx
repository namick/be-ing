"use client";

import { use } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import { Id } from "../../../../../convex/_generated/dataModel";
import ChapterStatusRow from "@/components/admin/ChapterStatusRow";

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
        <Link
          href="/my-books"
          className="text-sm text-stone-500 transition-colors hover:text-stone-900"
        >
          &larr; Back to My Books
        </Link>
        <p className="mt-8 text-sm text-stone-500">Loading...</p>
      </div>
    );
  }

  if (book === null) {
    return (
      <div>
        <Link
          href="/my-books"
          className="text-sm text-stone-500 transition-colors hover:text-stone-900"
        >
          &larr; Back to My Books
        </Link>
        <p className="mt-8 text-stone-500">Book not found.</p>
      </div>
    );
  }

  return (
    <div>
      <Link
        href="/my-books"
        className="text-sm text-stone-500 transition-colors hover:text-stone-900"
      >
        &larr; Back to My Books
      </Link>

      <div className="mt-4 flex items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-bold tracking-tight text-stone-900">
            {book.title}
          </h1>
          <p className="mt-1 text-stone-600">{book.author}</p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${
            book.status === "published"
              ? "bg-green-50 text-green-700"
              : book.status === "review"
                ? "bg-amber-50 text-amber-700"
                : book.status === "processing"
                  ? "bg-blue-50 text-blue-700"
                  : "bg-stone-100 text-stone-600"
          }`}
        >
          {book.status}
        </span>
      </div>

      {book.description && (
        <p className="mt-3 text-sm text-stone-500">{book.description}</p>
      )}

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-stone-900">Chapters</h2>
        <Link
          href={`/my-books/${bookId}/chapters/new`}
          className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-800"
        >
          Add Chapter
        </Link>
      </div>

      {book.chapters.length === 0 ? (
        <div className="mt-6 text-center">
          <p className="text-stone-500">No chapters yet.</p>
          <p className="mt-1 text-sm text-stone-400">
            Add your first chapter to get started.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-2">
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
