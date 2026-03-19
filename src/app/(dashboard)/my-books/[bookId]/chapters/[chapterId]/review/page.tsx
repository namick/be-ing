"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../../../../../../../convex/_generated/api";
import type { Id } from "../../../../../../../../convex/_generated/dataModel";
import { SectionReview } from "../../../../../../../components/review/SectionReview";
import type { SectionData } from "../../../../../../../components/review/SectionReview";
import { ProcessingStatus } from "../../../../../../../components/review/ProcessingStatus";

const statusColors: Record<string, string> = {
  draft: "bg-stone-100 text-stone-600",
  processing: "bg-blue-100 text-blue-700",
  review: "bg-amber-50 text-amber-700",
  published: "bg-green-50 text-green-700",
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
        <Link
          href={`/my-books/${bookId}`}
          className="text-sm text-stone-500 transition-colors hover:text-stone-900"
        >
          &larr; Back to Book
        </Link>
        <p className="mt-8 text-sm text-stone-500">Loading review data...</p>
      </div>
    );
  }

  // Ownership check: if myBook is null, the user doesn't own this book
  if (myBook === null) {
    return (
      <div>
        <Link
          href="/my-books"
          className="text-sm text-stone-500 transition-colors hover:text-stone-900"
        >
          &larr; Back to My Books
        </Link>
        <p className="mt-8 text-stone-500">
          Book not found or you don&apos;t have access.
        </p>
      </div>
    );
  }

  if (reviewData === null) {
    return (
      <div>
        <Link
          href={`/my-books/${bookId}`}
          className="text-sm text-stone-500 transition-colors hover:text-stone-900"
        >
          &larr; Back to Book
        </Link>
        <p className="mt-8 text-sm text-stone-500">Chapter not found.</p>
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
        <Link
          href={`/my-books/${bookId}`}
          className="text-sm text-stone-500 transition-colors hover:text-stone-900"
        >
          &larr; Back to Book
        </Link>
      </div>

      {/* Error */}
      {actionError && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {actionError}
          <button
            onClick={() => setActionError("")}
            className="ml-2 text-red-500 hover:text-red-700"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-xl font-bold tracking-tight text-stone-900">
            {chapter.title}
          </h1>
          <p className="mt-0.5 text-sm text-stone-500">
            Review AI-generated content
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColors[chapter.status] ?? ""}`}
          >
            {chapter.status}
          </span>
          {isReview && (
            <>
              <button
                onClick={handleApprove}
                disabled={approving}
                className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
              >
                {approving ? "Approving..." : "Approve & Publish"}
              </button>
              {confirmingReject ? (
                <div className="flex items-center gap-1">
                  <button
                    onClick={handleReject}
                    disabled={rejecting}
                    className="rounded-md bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {rejecting ? "Rejecting..." : "Confirm Reject"}
                  </button>
                  <button
                    onClick={() => setConfirmingReject(false)}
                    className="rounded-md border border-stone-300 px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-50"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={handleReject}
                  className="rounded-md border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                >
                  Reject & Re-process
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
        <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-4">
          <p className="text-sm text-green-800">
            This chapter has been approved and published.
          </p>
        </div>
      )}

      {/* Draft state */}
      {chapter.status === "draft" && (
        <div className="mt-6 rounded-lg border border-stone-200 bg-stone-50 p-4">
          <p className="text-sm text-stone-600">
            This chapter is in draft status. Start processing to generate
            content for review.
          </p>
        </div>
      )}

      {/* Review content */}
      {(isReview || chapter.status === "published") && sections.length > 0 && (
        <div className="mt-6 space-y-4">
          <h2 className="text-sm font-semibold text-stone-700">
            Sections ({sections.length})
          </h2>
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
          <div className="mt-6 rounded-lg border border-stone-200 bg-stone-50 p-4">
            <p className="text-sm text-stone-600">
              No sections found. The processing may not have generated any
              content.
            </p>
          </div>
        )}
    </div>
  );
}
