"use client";

import Link from "next/link";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
import { useState } from "react";

const statusColors: Record<string, string> = {
  draft: "bg-stone-100 text-stone-600",
  processing: "bg-blue-100 text-blue-700",
  review: "bg-yellow-100 text-yellow-700",
  published: "bg-green-100 text-green-700",
};

export default function AdminBooksPage() {
  const books = useQuery(api.books.listAll);
  const publishBook = useMutation(api.books.publishBook);
  const [publishingId, setPublishingId] = useState<Id<"books"> | null>(null);

  async function handlePublish(bookId: Id<"books">) {
    setPublishingId(bookId);
    try {
      await publishBook({ bookId });
    } finally {
      setPublishingId(null);
    }
  }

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
                    {book.status !== "published" && (
                      <button
                        onClick={() => handlePublish(book._id)}
                        disabled={publishingId === book._id}
                        className="rounded-md bg-green-600 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-green-500 disabled:opacity-50"
                      >
                        {publishingId === book._id ? "Publishing..." : "Publish"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
