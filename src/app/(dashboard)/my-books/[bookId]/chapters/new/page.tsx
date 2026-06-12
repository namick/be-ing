"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useAction } from "convex/react";
import { api } from "../../../../../../../convex/_generated/api";
import { Id } from "../../../../../../../convex/_generated/dataModel";

const backLinkClass =
  "font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink";
const labelClass =
  "block font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted";
const inputClass =
  "mt-2 block w-full rounded border border-line bg-sheet px-3 py-2 font-serif text-[0.9375rem] text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none";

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
        <Link href={`/my-books/${bookId}`} className={backLinkClass}>
          &larr; Back to book
        </Link>

        <div className="mt-8 rounded-md border border-line bg-sheet p-6">
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-laurel">
            Chapter created
          </p>
          <h2 className="mt-3 font-serif text-xl font-medium tracking-tight text-ink">
            &ldquo;{title}&rdquo; is on the shelf.
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-muted">
            It was added as a draft chapter. Process it now to generate
            sections, definitions, and video suggestions — or come back to it
            later.
          </p>

          {error && <p className="mt-3 text-sm text-rubric">{error}</p>}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              onClick={handleProcessNow}
              disabled={processingNow}
              className="btn btn-primary disabled:cursor-default disabled:opacity-50"
            >
              {processingNow ? "Processing…" : "Process now"}
            </button>
            <Link href={`/my-books/${bookId}`} className="btn btn-outline">
              Process later
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Link href={`/my-books/${bookId}`} className={backLinkClass}>
        &larr; Back to book
      </Link>

      <p className="eyebrow mt-6">
        <span className="text-rubric">¶</span> New chapter
      </p>
      <h1 className="mt-3 font-serif text-3xl font-medium tracking-tight text-ink">
        Add a chapter
      </h1>

      <form onSubmit={handleSubmit} className="mt-8 space-y-6">
        <div className="flex flex-wrap gap-4">
          <div className="min-w-0 flex-1 basis-56">
            <label htmlFor="title" className={labelClass}>
              Title
            </label>
            <input
              id="title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={inputClass}
              placeholder="Book I: Justice in the City"
            />
            {slug && (
              <p className="mt-2 font-mono text-[0.625rem] tracking-[0.08em] text-ink-faint">
                slug: {slug}
              </p>
            )}
          </div>
          <div className="w-24">
            <label htmlFor="order" className={labelClass}>
              Order
            </label>
            <input
              id="order"
              type="number"
              min={1}
              value={order}
              onChange={(e) => setOrder(parseInt(e.target.value) || 1)}
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label htmlFor="rawText" className={labelClass}>
            Chapter text
          </label>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-faint">
            Paste the raw chapter text. It will be split into sections when
            processed.
          </p>
          <textarea
            id="rawText"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={20}
            className="mt-2 block w-full rounded border border-line bg-sheet px-3 py-2 font-mono text-xs leading-relaxed text-ink placeholder:text-ink-faint focus:border-line-strong focus:outline-none"
            placeholder="Paste the full chapter text here&hellip;"
          />
          {rawText && (
            <p className="mt-2 font-mono text-[0.625rem] tracking-[0.08em] text-ink-faint">
              {rawText.length.toLocaleString()} characters
            </p>
          )}
        </div>

        {error && <p className="text-sm text-rubric">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="btn btn-primary disabled:cursor-default disabled:opacity-50"
        >
          {submitting ? "Adding…" : "Add chapter"}
        </button>
      </form>
    </div>
  );
}
