"use client";

import { useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import { Id } from "../../../../../convex/_generated/dataModel";

export default function AdminCollectionsPage() {
  const collections = useQuery(api.collections.listAll);
  const books = useQuery(api.books.listAll);
  const createCollection = useMutation(api.collections.create);
  const updateCollection = useMutation(api.collections.update);
  const publishCollection = useMutation(api.collections.publish);
  const removeCollection = useMutation(api.collections.remove);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<Id<"collections"> | null>(null);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [curatedBy, setCuratedBy] = useState("");
  const [selectedBookIds, setSelectedBookIds] = useState<Id<"books">[]>([]);

  function resetForm() {
    setTitle("");
    setSlug("");
    setDescription("");
    setCuratedBy("");
    setSelectedBookIds([]);
    setShowForm(false);
    setEditingId(null);
  }

  function startEdit(collection: NonNullable<typeof collections>[number]) {
    setTitle(collection.title);
    setSlug(collection.slug);
    setDescription(collection.description);
    setCuratedBy(collection.curatedBy);
    setSelectedBookIds([...collection.bookIds]);
    setEditingId(collection._id);
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (editingId) {
      await updateCollection({
        collectionId: editingId,
        title,
        slug,
        description,
        curatedBy,
        bookIds: selectedBookIds,
      });
    } else {
      await createCollection({
        title,
        slug,
        description,
        curatedBy,
        bookIds: selectedBookIds,
      });
    }
    resetForm();
  }

  function toggleBook(bookId: Id<"books">) {
    setSelectedBookIds((prev) =>
      prev.includes(bookId)
        ? prev.filter((id) => id !== bookId)
        : [...prev, bookId],
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">
          Collections
        </h1>
        {!showForm && (
          <button
            onClick={() => setShowForm(true)}
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-700"
          >
            New Collection
          </button>
        )}
      </div>

      {/* Create / Edit form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-6 rounded-lg border border-stone-200 bg-white p-6"
        >
          <h2 className="text-lg font-semibold text-stone-900">
            {editingId ? "Edit Collection" : "New Collection"}
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-stone-700">
                Slug
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                required
                className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
              />
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-sm font-medium text-stone-700">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              rows={3}
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            />
          </div>

          <div className="mt-4">
            <label className="block text-sm font-medium text-stone-700">
              Curated By
            </label>
            <input
              type="text"
              value={curatedBy}
              onChange={(e) => setCuratedBy(e.target.value)}
              required
              className="mt-1 w-full rounded-md border border-stone-300 px-3 py-2 text-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            />
          </div>

          {/* Book selection */}
          <div className="mt-4">
            <label className="block text-sm font-medium text-stone-700">
              Books ({selectedBookIds.length} selected)
            </label>
            <div className="mt-2 max-h-48 overflow-y-auto rounded-md border border-stone-200 p-2">
              {books === undefined && (
                <p className="p-2 text-sm text-stone-400">Loading books...</p>
              )}
              {books && books.length === 0 && (
                <p className="p-2 text-sm text-stone-400">No books available.</p>
              )}
              {books &&
                books.map((book) => (
                  <label
                    key={book._id}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-stone-50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedBookIds.includes(book._id)}
                      onChange={() => toggleBook(book._id)}
                      className="rounded border-stone-300"
                    />
                    <span className="text-stone-900">{book.title}</span>
                    <span className="text-xs text-stone-400">
                      {book.author}
                    </span>
                  </label>
                ))}
            </div>
          </div>

          <div className="mt-6 flex gap-3">
            <button
              type="submit"
              className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-700"
            >
              {editingId ? "Update" : "Create"}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Collections list */}
      {collections === undefined && (
        <p className="mt-8 text-sm text-stone-500">Loading...</p>
      )}

      {collections && collections.length === 0 && !showForm && (
        <p className="mt-8 text-sm text-stone-500">
          No collections yet. Create your first one.
        </p>
      )}

      {collections && collections.length > 0 && (
        <div className="mt-6 overflow-hidden rounded-lg border border-stone-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-stone-200 bg-stone-50">
              <tr>
                <th className="px-4 py-3 font-medium text-stone-600">Title</th>
                <th className="hidden px-4 py-3 font-medium text-stone-600 sm:table-cell">
                  Books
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
              {collections.map((collection) => (
                <tr
                  key={collection._id}
                  className="transition-colors hover:bg-stone-50"
                >
                  <td className="px-4 py-3">
                    <span className="font-medium text-stone-900">
                      {collection.title}
                    </span>
                    <p className="mt-0.5 line-clamp-1 text-xs text-stone-400">
                      {collection.description}
                    </p>
                  </td>
                  <td className="hidden px-4 py-3 text-stone-600 sm:table-cell">
                    {collection.bookIds.length}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        collection.isPublished
                          ? "bg-green-100 text-green-700"
                          : "bg-stone-100 text-stone-600"
                      }`}
                    >
                      {collection.isPublished ? "Published" : "Draft"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <button
                        onClick={() => startEdit(collection)}
                        className="text-xs text-stone-500 underline underline-offset-2 hover:text-stone-800"
                      >
                        Edit
                      </button>
                      {!collection.isPublished && (
                        <button
                          onClick={() =>
                            publishCollection({
                              collectionId: collection._id,
                            })
                          }
                          className="text-xs text-green-600 underline underline-offset-2 hover:text-green-800"
                        >
                          Publish
                        </button>
                      )}
                      <button
                        onClick={() =>
                          removeCollection({ collectionId: collection._id })
                        }
                        className="text-xs text-red-500 underline underline-offset-2 hover:text-red-700"
                      >
                        Delete
                      </button>
                    </div>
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
