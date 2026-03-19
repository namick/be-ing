"use client";

import { useState } from "react";
import Link from "next/link";
import { useAction, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

const statusBadgeColors: Record<string, string> = {
  draft: "bg-stone-100 text-stone-600",
  processing: "bg-blue-100 text-blue-700",
  review: "bg-yellow-100 text-yellow-700",
  published: "bg-green-100 text-green-700",
};

function ProcessingIndicator({
  chapterId,
}: {
  chapterId: Id<"chapters">;
}) {
  const job = useQuery(api.review.getProcessingStatus, { chapterId });

  const statusLabels: Record<string, string> = {
    pending: "Starting...",
    splitting: "Splitting into sections...",
    annotating: "Annotating & defining...",
    matching_videos: "Matching videos...",
    completed: "Complete",
    failed: "Failed",
  };

  return (
    <span className="flex items-center gap-2 text-xs text-blue-600">
      <svg
        className="h-3.5 w-3.5 animate-spin"
        viewBox="0 0 24 24"
        fill="none"
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
        />
      </svg>
      {job ? statusLabels[job.status] ?? job.status : "Processing..."}
    </span>
  );
}

export default function ChapterStatusRow({
  chapter,
  bookSlug,
  bookId,
  basePath,
}: {
  chapter: {
    _id: Id<"chapters">;
    title: string;
    slug: string;
    order: number;
    status: string;
  };
  bookSlug: string;
  bookId: Id<"books">;
  basePath: string; // e.g. "/admin/books" or "/my-books"
}) {
  const processChapter = useAction(api.aiProcess.processChapter);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  async function handleProcess() {
    setProcessing(true);
    setError("");
    try {
      await processChapter({ chapterId: chapter._id });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Processing failed");
    }
    setProcessing(false);
  }

  return (
    <div className="flex items-center justify-between rounded-lg border border-stone-200 bg-white px-5 py-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3">
          <span className="shrink-0 text-xs font-medium text-stone-400">
            {chapter.order}
          </span>
          <span className="font-medium text-stone-900">{chapter.title}</span>
        </div>
        <p className="mt-0.5 pl-7 text-xs text-stone-400">
          /{bookSlug}/{chapter.slug}
        </p>
        {error && (
          <p className="mt-1 pl-7 text-xs text-red-600">{error}</p>
        )}
      </div>
      <div className="flex items-center gap-3">
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusBadgeColors[chapter.status] ?? ""}`}
        >
          {chapter.status}
        </span>

        {chapter.status === "draft" && (
          <button
            onClick={handleProcess}
            disabled={processing}
            className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            {processing ? "Processing..." : "Process with AI"}
          </button>
        )}

        {chapter.status === "processing" && (
          <ProcessingIndicator chapterId={chapter._id} />
        )}

        {chapter.status === "review" && (
          <Link
            href={`${basePath}/${bookId}/chapters/${chapter._id}/review`}
            className="rounded-md border border-yellow-300 bg-yellow-50 px-3 py-1.5 text-xs font-medium text-yellow-700 transition-colors hover:bg-yellow-100"
          >
            Review
          </Link>
        )}

        {chapter.status === "published" && (
          <Link
            href={`/${bookSlug}/${chapter.slug}`}
            className="text-xs text-stone-500 transition-colors hover:text-stone-900"
          >
            Read
          </Link>
        )}

        <Link
          href={`${basePath}/${bookId}/chapters/${chapter._id}/inspect`}
          className="text-xs text-stone-400 transition-colors hover:text-stone-700"
        >
          Inspect
        </Link>
      </div>
    </div>
  );
}
