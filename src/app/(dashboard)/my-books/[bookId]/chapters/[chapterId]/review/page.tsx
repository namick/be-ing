"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../../../convex/_generated/dataModel";
import { SectionReview } from "../../../../../../../components/review/SectionReview";
import type { SectionData } from "../../../../../../../components/review/SectionReview";
import { ProcessingStatus } from "../../../../../../../components/review/ProcessingStatus";

const backLinkClass =
  "font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted transition-colors hover:text-ink";

const STATUS_TONE: Record<string, string> = {
  draft: "text-ink-faint",
  processing: "text-rubric",
  review: "text-ink-muted",
  published: "text-laurel",
};

export default function UserChapterReviewPage({
  params,
}: {
  params: Promise<{ bookId: string; chapterId: string }>;
}) {
  const { bookId, chapterId } = use(params);
  const typedBookId = bookId as Id<"books">;
  const typedChapterId = chapterId as Id<"chapters">;

  // Verify ownership through getMyBook
  const myBook = useQuery(api.userBooks.getMyBook, { bookId: typedBookId });

  const reviewData = useQuery(api.review.getChapterReview, {
    chapterId: typedChapterId,
  });
  const processingStatus = useQuery(api.review.getProcessingStatus, {
    chapterId: typedChapterId,
  });

  const approveChapter = useMutation(api.processing.approveChapter);
  const rejectChapter = useMutation(api.processing.rejectChapter);
  const updateSection = useMutation(api.review.updateSection);
  const updateDefinitionOccurrence = useMutation(
    api.review.updateDefinitionOccurrence,
  );
  const updateDefinition = useMutation(api.review.updateDefinition);
  const removeSection = useMutation(api.review.removeSection);
  const removeDefinitionOccurrence = useMutation(
    api.review.removeDefinitionOccurrence,
  );

  const [actionError, setActionError] = useState("");
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [confirmingReject, setConfirmingReject] = useState(false);

  // Loading state
  if (myBook === undefined || reviewData === undefined) {
    return (
      <div>
        <Link href={`/my-books/${bookId}`} className={backLinkClass}>
          &larr; Back to book
        </Link>
        <p className="mt-8 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint">
          Loading review&hellip;
        </p>
      </div>
    );
  }

  // Ownership check: if myBook is null, the user doesn't own this book
  if (myBook === null) {
    return (
      <div>
        <Link href="/my-books" className={backLinkClass}>
          &larr; Back to my books
        </Link>
        <p className="mt-8 text-ink-muted">
          Book not found or you don&apos;t have access.
        </p>
      </div>
    );
  }

  if (reviewData === null) {
    return (
      <div>
        <Link href={`/my-books/${bookId}`} className={backLinkClass}>
          &larr; Back to book
        </Link>
        <p className="mt-8 text-sm text-ink-muted">Chapter not found.</p>
      </div>
    );
  }

  const { chapter, sections } = reviewData;

  async function handleApprove() {
    setApproving(true);
    setActionError("");
    try {
      await approveChapter({ chapterId: typedChapterId });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to approve",
      );
    }
    setApproving(false);
  }

  async function handleReject() {
    if (!confirmingReject) {
      setConfirmingReject(true);
      return;
    }
    setRejecting(true);
    setActionError("");
    try {
      await rejectChapter({ chapterId: typedChapterId });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to reject");
    }
    setRejecting(false);
    setConfirmingReject(false);
  }

  function handleUpdateSection(
    sectionId: string,
    fields: {
      title?: string;
      description?: string;
      markdownContent?: string;
      sectionKey?: string;
    },
  ) {
    updateSection({
      sectionId: sectionId as Id<"sections">,
      ...fields,
    }).catch((err) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to update section",
      );
    });
  }

  function handleRemoveSection(sectionId: string) {
    removeSection({ sectionId: sectionId as Id<"sections"> }).catch((err) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to remove section",
      );
    });
  }

  function handleUpdateOccurrence(occurrenceId: string, inContext: string) {
    updateDefinitionOccurrence({
      occurrenceId: occurrenceId as Id<"definitionOccurrences">,
      inContext,
    }).catch((err) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to update occurrence",
      );
    });
  }

  function handleUpdateDefinition(
    definitionId: string,
    fields: { term?: string; description?: string },
  ) {
    updateDefinition({
      definitionId: definitionId as Id<"definitions">,
      ...fields,
    }).catch((err) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to update definition",
      );
    });
  }

  function handleRemoveOccurrence(occurrenceId: string) {
    removeDefinitionOccurrence({
      occurrenceId: occurrenceId as Id<"definitionOccurrences">,
    }).catch((err) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to remove occurrence",
      );
    });
  }

  const isProcessing = chapter.status === "processing";
  const isReview = chapter.status === "review";

  return (
    <div>
      {/* Navigation */}
      <div className="mb-6">
        <Link href={`/my-books/${bookId}`} className={backLinkClass}>
          &larr; Back to book
        </Link>
      </div>

      {/* Error */}
      {actionError && (
        <div className="mb-4 flex flex-wrap items-baseline gap-3 rounded-md border border-line-strong bg-sheet px-4 py-3 text-sm text-rubric">
          <span className="min-w-0 flex-1">{actionError}</span>
          <button
            onClick={() => setActionError("")}
            className="font-mono text-[0.625rem] uppercase tracking-[0.12em] text-ink-muted transition-colors hover:text-ink"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-serif text-2xl font-medium tracking-tight text-ink">
            {chapter.title}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Review the AI-generated gloss
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`inline-flex items-center rounded border border-line px-2 py-0.5 font-mono text-[0.625rem] uppercase tracking-[0.12em] ${
              STATUS_TONE[chapter.status] ?? "text-ink-faint"
            }`}
          >
            {chapter.status}
          </span>
          {isReview && (
            <>
              <button
                onClick={handleApprove}
                disabled={approving}
                className="btn btn-primary disabled:cursor-default disabled:opacity-50"
              >
                {approving ? "Approving…" : "Approve & publish"}
              </button>
              {confirmingReject ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleReject}
                    disabled={rejecting}
                    className="inline-flex items-center rounded border border-rubric px-4 py-2 font-mono text-[0.8125rem] uppercase tracking-[0.1em] text-rubric transition-colors hover:text-rubric-bright disabled:cursor-default disabled:opacity-50"
                  >
                    {rejecting ? "Rejecting…" : "Confirm reject"}
                  </button>
                  <button
                    onClick={() => setConfirmingReject(false)}
                    className="btn btn-outline"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={handleReject}
                  className="inline-flex items-center rounded border border-line-strong px-4 py-2 font-mono text-[0.8125rem] uppercase tracking-[0.1em] text-rubric transition-colors hover:border-rubric"
                >
                  Reject & re-process
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Processing status */}
      {isProcessing && processingStatus && (
        <div className="mt-6">
          <ProcessingStatus
            status={processingStatus.status}
            error={processingStatus.error ?? undefined}
          />
        </div>
      )}

      {/* Published state */}
      {chapter.status === "published" && (
        <div className="mt-6 rounded-md border border-line bg-sheet p-4">
          <p className="text-sm text-laurel">
            This chapter has been approved and published.
          </p>
        </div>
      )}

      {/* Draft state */}
      {chapter.status === "draft" && (
        <div className="mt-6 rounded-md border border-line bg-vellum/60 p-4">
          <p className="text-sm text-ink-muted">
            This chapter is still a draft. Start processing to generate
            content for review.
          </p>
        </div>
      )}

      {/* Review content */}
      {(isReview || chapter.status === "published") && sections.length > 0 && (
        <div className="mt-8 space-y-4">
          <p className="eyebrow">
            <span className="text-rubric">¶</span> Sections ({sections.length})
          </p>
          {sections.map((section) => (
            <SectionReview
              key={section._id}
              section={section as unknown as SectionData}
              onUpdateSection={handleUpdateSection}
              onRemoveSection={handleRemoveSection}
              onUpdateOccurrence={handleUpdateOccurrence}
              onUpdateDefinition={handleUpdateDefinition}
              onRemoveOccurrence={handleRemoveOccurrence}
            />
          ))}
        </div>
      )}

      {(isReview || chapter.status === "published") &&
        sections.length === 0 && (
          <div className="mt-8 rounded-md border border-line bg-vellum/60 p-4">
            <p className="text-sm text-ink-muted">
              No sections found. The processing may not have generated any
              content.
            </p>
          </div>
        )}
    </div>
  );
}
