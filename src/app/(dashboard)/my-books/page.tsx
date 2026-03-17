"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";

export default function MyBooksPage() {
  const books = useQuery(api.userBooks.listMyBooks);

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">
          My Books
        </h1>
        <Link
          href="/my-books/new"
          className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-800"
        >
          Add Book
        </Link>
      </div>

      {books === undefined && (
        <div className="mt-8">
          <p className="text-sm text-stone-500">Loading...</p>
        </div>
      )}

      {books !== undefined && books.length === 0 && (
        <div className="mt-12 text-center">
          <p className="text-stone-500">You have no books yet.</p>
          <p className="mt-1 text-sm text-stone-400">
            Add your first book to get started.
          </p>
        </div>
      )}

      {books !== undefined && books.length > 0 && (
        <div className="mt-6 space-y-3">
          {books.map((book) => (
            <Link
              key={book._id}
              href={`/my-books/${book._id}`}
              className="block rounded-lg border border-stone-200 bg-white p-5 transition-colors hover:border-stone-300"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <h2 className="font-serif text-lg font-semibold text-stone-900">
                    {book.title}
                  </h2>
                  <p className="mt-0.5 text-sm text-stone-600">{book.author}</p>
                  {book.description && (
                    <p className="mt-2 line-clamp-2 text-sm text-stone-500">
                      {book.description}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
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
                  <span className="text-xs text-stone-400">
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
