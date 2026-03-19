"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import ReactMarkdown from "react-markdown";
import { api } from "@/../convex/_generated/api";
import type { Id } from "@/../convex/_generated/dataModel";
import { ProcessingStatus } from "@/components/review/ProcessingStatus";

export default function ChapterInspectPage({
  params,
}: {
  params: Promise<{ bookId: string; chapterId: string }>;
}) {
  const { bookId, chapterId } = use(params);
  const typedChapterId = chapterId as Id<"chapters">;

  const reviewData = useQuery(api.review.getChapterReview, {
    chapterId: typedChapterId,
  });

  const [rawTextExpanded, setRawTextExpanded] = useState(false);

  if (reviewData === undefined) {
    return (
      <div className="mx-auto max-w-4xl">
        <Link
          href={`/admin/books/${bookId}`}
          className="text-sm text-stone-500 hover:text-stone-700"
        >
          &larr; Back to Book
        </Link>
        <p className="mt-8 text-sm text-stone-500">Loading...</p>
      </div>
    );
  }

  if (reviewData === null) {
    return (
      <div className="mx-auto max-w-4xl">
        <Link
          href={`/admin/books/${bookId}`}
          className="text-sm text-stone-500 hover:text-stone-700"
        >
          &larr; Back to Book
        </Link>
        <p className="mt-8 text-sm text-stone-500">Chapter not found.</p>
      </div>
    );
  }

  const { chapter, book, sections, processingJob } = reviewData;

  return (
    <div className="mx-auto max-w-4xl">
      {/* Navigation */}
      <div className="mb-6">
        <Link
          href={`/admin/books/${bookId}`}
          className="text-sm text-stone-500 hover:text-stone-700"
        >
          &larr; Back to Book
        </Link>
      </div>

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-stone-900">{chapter.title}</h1>
          <p className="mt-0.5 text-sm text-stone-500">
            Chapter data inspector
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
            {
              draft: "bg-stone-100 text-stone-600",
              processing: "bg-blue-100 text-blue-700",
              review: "bg-yellow-100 text-yellow-700",
              published: "bg-green-100 text-green-700",
            }[chapter.status] ?? ""
          }`}
        >
          {chapter.status}
        </span>
      </div>

      {/* Chapter metadata */}
      <div className="mt-6 rounded-lg border border-stone-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-stone-700">
          Chapter Metadata
        </h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <div>
            <dt className="text-stone-400">Slug</dt>
            <dd className="font-mono text-stone-700">{chapter.slug}</dd>
          </div>
          <div>
            <dt className="text-stone-400">Order</dt>
            <dd className="text-stone-700">{chapter.order}</dd>
          </div>
          <div>
            <dt className="text-stone-400">Type</dt>
            <dd className="text-stone-700">
              {chapter.chapterType ?? "content"}
            </dd>
          </div>
          <div>
            <dt className="text-stone-400">Book</dt>
            <dd className="text-stone-700">
              {book?.title ?? "Unknown"}{" "}
              <span className="text-stone-400">by {book?.author}</span>
            </dd>
          </div>
          <div>
            <dt className="text-stone-400">ID</dt>
            <dd className="font-mono text-xs text-stone-400">{chapter._id}</dd>
          </div>
        </dl>
      </div>

      {/* Processing job */}
      {processingJob && (
        <div className="mt-4 rounded-lg border border-stone-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-stone-700">
            Processing Job
          </h2>
          <ProcessingStatus
            status={processingJob.status}
            error={processingJob.error ?? undefined}
          />
          <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
            <div>
              <dt className="text-stone-400">Provider</dt>
              <dd className="text-stone-700">
                {processingJob.provider ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-stone-400">Requested by</dt>
              <dd className="font-mono text-xs text-stone-600">
                {processingJob.requestedBy}
              </dd>
            </div>
            {processingJob.startedAt && (
              <div>
                <dt className="text-stone-400">Started</dt>
                <dd className="text-stone-700">
                  {new Date(processingJob.startedAt).toLocaleString()}
                </dd>
              </div>
            )}
            {processingJob.completedAt && (
              <div>
                <dt className="text-stone-400">Completed</dt>
                <dd className="text-stone-700">
                  {new Date(processingJob.completedAt).toLocaleString()}
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}

      {/* Raw text */}
      {chapter.rawText && (
        <div className="mt-4 rounded-lg border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-stone-700">
              Raw Text{" "}
              <span className="font-normal text-stone-400">
                ({chapter.rawText.length.toLocaleString()} chars)
              </span>
            </h2>
            <button
              onClick={() => setRawTextExpanded(!rawTextExpanded)}
              className="text-xs text-stone-500 hover:text-stone-700"
            >
              {rawTextExpanded ? "Collapse" : "Expand"}
            </button>
          </div>
          {rawTextExpanded ? (
            <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-md bg-stone-50 p-4 font-mono text-xs text-stone-700">
              {chapter.rawText}
            </pre>
          ) : (
            <pre className="mt-3 whitespace-pre-wrap rounded-md bg-stone-50 p-4 font-mono text-xs text-stone-500">
              {chapter.rawText.slice(0, 500)}
              {chapter.rawText.length > 500 && "..."}
            </pre>
          )}
        </div>
      )}

      {/* Sections */}
      <div className="mt-6">
        <h2 className="text-sm font-semibold text-stone-700">
          Sections{" "}
          <span className="font-normal text-stone-400">
            ({sections.length})
          </span>
        </h2>

        {sections.length === 0 && (
          <p className="mt-3 text-sm text-stone-400">
            No sections have been created yet.
          </p>
        )}

        <div className="mt-4 space-y-4">
          {sections.map((section, idx) => (
            <SectionInspect key={section._id} section={section} index={idx} />
          ))}
        </div>
      </div>
    </div>
  );
}

function SectionInspect({
  section,
  index,
}: {
  section: {
    _id: string;
    sectionKey: string;
    title?: string;
    description?: string;
    markdownContent: string;
    order: number;
    videoStyle?: string;
    aiSuggestedVideoStyle?: string;
    definitionOccurrences: Array<{
      _id: string;
      anchorId: string;
      inContext: string;
      order?: number;
      definition: {
        _id: string;
        term: string;
        slug: string;
        description: string;
        type: string;
      } | null;
    }>;
  };
  index: number;
}) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="rounded-lg border border-stone-200 bg-white">
      {/* Section header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between px-5 py-3 text-left hover:bg-stone-50"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-stone-100 text-xs font-medium text-stone-500">
            {index + 1}
          </span>
          <div>
            <span className="font-medium text-stone-900">
              {section.title || section.sectionKey}
            </span>
            {section.title && (
              <span className="ml-2 font-mono text-xs text-stone-400">
                {section.sectionKey}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          {section.videoStyle && (
            <span className="rounded-full bg-purple-50 px-2 py-0.5 text-xs text-purple-600">
              {section.videoStyle}
            </span>
          )}
          <span className="text-xs text-stone-400">
            {section.definitionOccurrences.length} def
            {section.definitionOccurrences.length !== 1 ? "s" : ""}
          </span>
          <svg
            className={`h-4 w-4 text-stone-400 transition-transform ${expanded ? "rotate-180" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </div>
      </button>

      {expanded && (
        <div className="border-t border-stone-100 px-5 pb-5">
          {/* Section metadata */}
          <dl className="mt-3 grid grid-cols-3 gap-x-4 gap-y-1 text-xs">
            <div>
              <dt className="text-stone-400">Order</dt>
              <dd className="text-stone-600">{section.order}</dd>
            </div>
            {section.videoStyle && (
              <div>
                <dt className="text-stone-400">Video Style</dt>
                <dd className="text-stone-600">{section.videoStyle}</dd>
              </div>
            )}
            {section.aiSuggestedVideoStyle && (
              <div>
                <dt className="text-stone-400">AI Suggested Style</dt>
                <dd className="text-stone-600">
                  {section.aiSuggestedVideoStyle}
                </dd>
              </div>
            )}
          </dl>

          {/* Description */}
          {section.description && (
            <div className="mt-3">
              <p className="text-xs font-medium text-stone-400">Description</p>
              <p className="mt-1 text-sm italic text-stone-600">
                {section.description}
              </p>
            </div>
          )}

          {/* Rendered content */}
          <div className="mt-4 rounded-md border border-stone-100 bg-stone-50 p-4">
            <div className="prose prose-sm prose-stone max-w-none">
              <ReactMarkdown>{section.markdownContent}</ReactMarkdown>
            </div>
          </div>

          {/* Definition occurrences */}
          {section.definitionOccurrences.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-medium text-stone-400">
                Definition Occurrences
              </p>
              <div className="mt-2 space-y-2">
                {section.definitionOccurrences.map((occ) => (
                  <div
                    key={occ._id}
                    className="rounded-md border border-stone-100 bg-stone-50 px-3 py-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-sm font-medium text-stone-800">
                          {occ.definition?.term ?? "Unknown"}
                        </span>
                        <span className="ml-2 font-mono text-xs text-stone-400">
                          #{occ.anchorId}
                        </span>
                      </div>
                      {occ.definition?.type && (
                        <span className="shrink-0 rounded bg-stone-200 px-1.5 py-0.5 text-xs text-stone-500">
                          {occ.definition.type}
                        </span>
                      )}
                    </div>
                    {occ.definition?.description && (
                      <p className="mt-1 text-xs text-stone-600">
                        {occ.definition.description}
                      </p>
                    )}
                    {occ.inContext && (
                      <p className="mt-1 text-xs italic text-stone-500">
                        In context: {occ.inContext}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
