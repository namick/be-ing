"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../convex/_generated/dataModel";
import ChapterStatusRow from "@/components/admin/ChapterStatusRow";

const statusColors: Record<string, string> = {
  draft: "bg-stone-100 text-stone-600",
  processing: "bg-blue-100 text-blue-700",
  review: "bg-yellow-100 text-yellow-700",
  published: "bg-green-100 text-green-700",
};

export default function BookDetailPage() {
  const params = useParams();
  const bookId = params.bookId as Id<"books">;

  const book = useQuery(api.books.getById, { bookId });
  const chapters = useQuery(api.chapters.listByBook, { bookId });
  const updateBook = useMutation(api.books.update);
  const removeBook = useMutation(api.books.remove);

  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Sync form state when Convex data loads/changes
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (book) {
      setTitle(book.title);
      setAuthor(book.author);
      setDescription(book.description ?? "");
      setStatus(book.status);
    }
  }, [book]);
  /* eslint-enable react-hooks/set-state-in-effect */

  if (book === undefined) {
    return <p className="text-sm text-stone-500">Loading...</p>;
  }

  if (book === null) {
    return <p className="text-sm text-stone-500">Book not found.</p>;
  }

  async function handleSave() {
    setSaving(true);
    setError("");
    try {
      await updateBook({
        bookId,
        title: title.trim(),
        author: author.trim(),
        description: description.trim() || undefined,
        status: status as "draft" | "processing" | "review" | "published",
      });
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update");
    }
    setSaving(false);
  }

  async function handleDelete() {
    if (!confirm("Delete this book and all its chapters, sections, and definitions?")) {
      return;
    }
    try {
      await removeBook({ bookId });
      window.location.href = "/admin/books";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete");
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <Link
          href="/admin/books"
          className="text-sm text-stone-500 hover:text-stone-700"
        >
          &larr; Back to Books
        </Link>
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Book details */}
      <div className="rounded-lg border border-stone-200 bg-white p-6">
        {editing ? (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Author
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
              >
                <option value="draft">Draft</option>
                <option value="processing">Processing</option>
                <option value="review">Review</option>
                <option value="published">Published</option>
              </select>
            </div>
            <div className="flex gap-3 pt-1">
              <button
                onClick={handleSave}
                disabled={saving}
                className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save"}
              </button>
              <button
                onClick={() => setEditing(false)}
                className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-start justify-between">
              <div>
                <h1 className="text-2xl font-bold text-stone-900">
                  {book.title}
                </h1>
                <p className="mt-1 text-sm text-stone-600">{book.author}</p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[book.status] ?? ""}`}
              >
                {book.status}
              </span>
            </div>
            {book.description && (
              <p className="mt-4 text-sm text-stone-600">{book.description}</p>
            )}
            <div className="mt-4 flex flex-wrap gap-2 text-xs text-stone-500">
              {book.era && (
                <span className="rounded-full bg-stone-100 px-2.5 py-0.5">
                  {book.era}
                </span>
              )}
              {book.region && (
                <span className="rounded-full bg-stone-100 px-2.5 py-0.5">
                  {book.region}
                </span>
              )}
              {book.school && (
                <span className="rounded-full bg-stone-100 px-2.5 py-0.5">
                  {book.school}
                </span>
              )}
              {book.topics?.map((t) => (
                <span
                  key={t}
                  className="rounded-full bg-stone-100 px-2.5 py-0.5"
                >
                  {t}
                </span>
              ))}
            </div>
            <p className="mt-3 text-xs text-stone-400">
              Slug: {book.slug} | Visibility: {book.visibility}
            </p>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setEditing(true)}
                className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                Edit
              </button>
              <button
                onClick={handleDelete}
                className="rounded-md border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                Delete Book
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Chapters */}
      <div className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-stone-900">Chapters</h2>
          <Link
            href={`/admin/books/${bookId}/chapters/new`}
            className="rounded-md bg-stone-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-stone-700"
          >
            Add Chapter
          </Link>
        </div>

        {chapters === undefined && (
          <p className="mt-4 text-sm text-stone-500">Loading chapters...</p>
        )}

        {chapters && chapters.length === 0 && (
          <p className="mt-4 text-sm text-stone-500">
            No chapters yet. Add one to get started.
          </p>
        )}

        {chapters && chapters.length > 0 && (
          <div className="mt-4 space-y-2">
            {chapters.map((ch) => (
              <ChapterStatusRow
                key={ch._id}
                chapter={ch}
                bookSlug={book.slug}
                bookId={bookId}
                basePath="/admin/books"
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
