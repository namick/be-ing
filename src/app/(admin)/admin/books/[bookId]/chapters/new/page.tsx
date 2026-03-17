"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useMutation, useAction } from "convex/react";
import { api } from "../../../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../../../convex/_generated/dataModel";

function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export default function NewChapterPage() {
  const params = useParams();
  const bookId = params.bookId as Id<"books">;
  const router = useRouter();
  const createChapter = useMutation(api.chapters.create);
  const processChapter = useAction(api.aiProcess.processChapter);

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [order, setOrder] = useState(0);
  const [rawText, setRawText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [createdChapterId, setCreatedChapterId] = useState<Id<"chapters"> | null>(null);
  const [processingNow, setProcessingNow] = useState(false);

  function handleTitleChange(val: string) {
    setTitle(val);
    setSlug(slugify(val));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const chapterId = await createChapter({
        bookId,
        title: title.trim(),
        slug: slug || slugify(title),
        order,
        rawText: rawText.trim() || undefined,
      });
      setCreatedChapterId(chapterId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create chapter",
      );
      setSaving(false);
    }
  }

  async function handleProcessNow() {
    if (!createdChapterId) return;
    setProcessingNow(true);
    setError("");
    try {
      await processChapter({ chapterId: createdChapterId });
      router.push(`/admin/books/${bookId}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Processing failed",
      );
      setProcessingNow(false);
    }
  }

  if (createdChapterId) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="mb-6">
          <Link
            href={`/admin/books/${bookId}`}
            className="text-sm text-stone-500 hover:text-stone-700"
          >
            &larr; Back to Book
          </Link>
        </div>

        <div className="rounded-lg border border-green-200 bg-green-50 p-6">
          <h2 className="text-lg font-semibold text-green-900">
            Chapter created successfully
          </h2>
          <p className="mt-2 text-sm text-green-700">
            &ldquo;{title}&rdquo; has been added as a draft chapter.
            {rawText.trim()
              ? " It can now be processed with AI to generate sections, definitions, and video suggestions."
              : " Add raw text content first, then process it with AI."}
          </p>

          {error && (
            <p className="mt-3 text-sm text-red-600">{error}</p>
          )}

          <div className="mt-4 flex gap-3">
            {rawText.trim() && (
              <button
                onClick={handleProcessNow}
                disabled={processingNow}
                className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
              >
                {processingNow ? "Processing..." : "Process with AI Now"}
              </button>
            )}
            <Link
              href={`/admin/books/${bookId}`}
              className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50"
            >
              Process Later
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6">
        <Link
          href={`/admin/books/${bookId}`}
          className="text-sm text-stone-500 hover:text-stone-700"
        >
          &larr; Back to Book
        </Link>
      </div>

      <h1 className="text-2xl font-bold tracking-tight text-stone-900">
        Add Chapter
      </h1>

      <form onSubmit={handleSubmit} className="mt-6 space-y-5">
        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Title
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            required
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
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-500 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            placeholder="auto-generated from title"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Order
          </label>
          <input
            type="number"
            value={order}
            onChange={(e) => setOrder(Number(e.target.value))}
            className="mt-1 block w-32 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            min={0}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700">
            Raw Text
          </label>
          <p className="mt-0.5 text-xs text-stone-500">
            Paste the full chapter content here. It will be processed into
            sections later.
          </p>
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={16}
            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 font-mono text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-700 disabled:opacity-50"
          >
            {saving ? "Creating..." : "Create Chapter"}
          </button>
          <Link
            href={`/admin/books/${bookId}`}
            className="rounded-md border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 transition-colors hover:bg-stone-50"
          >
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
