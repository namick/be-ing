"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useAction } from "convex/react";
import { api } from "../../../../../../../convex/_generated/api";
import { Id } from "../../../../../../../convex/_generated/dataModel";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function NewChapterPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const { bookId } = use(params);
  const router = useRouter();
  const addChapter = useMutation(api.userBooks.addChapter);
  const processChapter = useAction(api.aiProcess.processChapter);

  const [title, setTitle] = useState("");
  const [order, setOrder] = useState(1);
  const [rawText, setRawText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdChapterId, setCreatedChapterId] = useState<Id<"chapters"> | null>(null);
  const [processingNow, setProcessingNow] = useState(false);

  const slug = slugify(title);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    if (!rawText.trim()) {
      setError("Chapter text is required.");
      return;
    }

    setSubmitting(true);
    try {
      const chapterId = await addChapter({
        bookId: bookId as Id<"books">,
        title: title.trim(),
        slug,
        order,
        rawText: rawText.trim(),
      });
      setCreatedChapterId(chapterId);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create chapter.",
      );
      setSubmitting(false);
    }
  }

  async function handleProcessNow() {
    if (!createdChapterId) return;
    setProcessingNow(true);
    setError(null);
    try {
      await processChapter({ chapterId: createdChapterId });
      router.push(`/my-books/${bookId}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Processing failed.",
      );
      setProcessingNow(false);
    }
  }

  if (createdChapterId) {
    return (
      <div>
        <Link
          href={`/my-books/${bookId}`}
          className="text-sm text-stone-500 transition-colors hover:text-stone-900"
        >
          &larr; Back to Book
        </Link>

        <div className="mt-8 rounded-lg border border-green-200 bg-green-50 p-6">
          <h2 className="text-lg font-semibold text-green-900">
            Chapter created successfully
          </h2>
          <p className="mt-2 text-sm text-green-700">
            &ldquo;{title}&rdquo; has been added as a draft chapter. It can now
            be processed with AI to generate sections, definitions, and video
            suggestions.
          </p>

          {error && (
            <p className="mt-3 text-sm text-red-600">{error}</p>
          )}

          <div className="mt-4 flex gap-3">
            <button
              onClick={handleProcessNow}
              disabled={processingNow}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
            >
              {processingNow ? "Processing..." : "Process with AI Now"}
            </button>
            <Link
              href={`/my-books/${bookId}`}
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
    <div>
      <Link
        href={`/my-books/${bookId}`}
        className="text-sm text-stone-500 transition-colors hover:text-stone-900"
      >
        &larr; Back to Book
      </Link>

      <h1 className="mt-4 text-2xl font-bold tracking-tight text-stone-900">
        Add a Chapter
      </h1>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        <div className="flex gap-4">
          <div className="flex-1">
            <label
              htmlFor="title"
              className="block text-sm font-medium text-stone-700"
            >
              Title
            </label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
              placeholder="Book I: Justice in the City"
            />
            {slug && (
              <p className="mt-1 text-xs text-stone-400">
                Slug: <span className="font-mono">{slug}</span>
              </p>
            )}
          </div>
          <div className="w-24">
            <label
              htmlFor="order"
              className="block text-sm font-medium text-stone-700"
            >
              Order
            </label>
            <input
              id="order"
              type="number"
              min={1}
              value={order}
              onChange={(e) => setOrder(parseInt(e.target.value) || 1)}
              className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="rawText"
            className="block text-sm font-medium text-stone-700"
          >
            Chapter Text
          </label>
          <p className="mt-0.5 text-xs text-stone-400">
            Paste the raw chapter text. It will be processed into sections later.
          </p>
          <textarea
            id="rawText"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={20}
            className="mt-2 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 font-mono text-sm text-stone-900 shadow-sm focus:border-stone-500 focus:outline-none focus:ring-1 focus:ring-stone-500"
            placeholder="Paste the full chapter text here..."
          />
          {rawText && (
            <p className="mt-1 text-xs text-stone-400">
              {rawText.length.toLocaleString()} characters
            </p>
          )}
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-stone-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-stone-800 disabled:opacity-50"
        >
          {submitting ? "Adding..." : "Add Chapter"}
        </button>
      </form>
    </div>
  );
}
