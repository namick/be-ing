"use client";

const STEPS = [
  { key: "pending", label: "Pending" },
  { key: "splitting", label: "Splitting" },
  { key: "identifying_terms", label: "Identifying Terms" },
  { key: "generating_definitions", label: "Generating Definitions" },
  { key: "matching_videos", label: "Matching Videos" },
  { key: "completed", label: "Complete" },
] as const;

type JobStatus =
  | "pending"
  | "splitting"
  | "identifying_terms"
  | "generating_definitions"
  | "matching_videos"
  | "completed"
  | "failed";

interface ProcessingStatusProps {
  status: JobStatus;
  error?: string;
}

export function ProcessingStatus({ status, error }: ProcessingStatusProps) {
  if (status === "failed") {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-6">
        <h3 className="text-sm font-semibold text-red-800">
          Processing Failed
        </h3>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
      </div>
    );
  }

  const currentIndex = STEPS.findIndex((s) => s.key === status);
  const progressPercent =
    status === "completed" ? 100 : (currentIndex / (STEPS.length - 1)) * 100;

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-6">
      <h3 className="text-sm font-semibold text-stone-900">
        Processing in Progress
      </h3>

      {/* Progress bar */}
      <div className="mt-4">
        <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100">
          <div
            className="h-full rounded-full bg-blue-500 transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Step indicators */}
      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {STEPS.map((step, i) => {
          const isComplete = i < currentIndex;
          const isCurrent = i === currentIndex;

          return (
            <div key={step.key} className="flex flex-col items-center gap-1.5">
              <div
                className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium ${
                  isComplete
                    ? "bg-blue-500 text-white"
                    : isCurrent
                      ? "bg-blue-100 text-blue-700 ring-2 ring-blue-500"
                      : "bg-stone-100 text-stone-400"
                }`}
              >
                {isComplete ? (
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                ) : (
                  i + 1
                )}
              </div>
              <span
                className={`text-center text-xs leading-tight ${
                  isCurrent
                    ? "font-medium text-blue-700"
                    : isComplete
                      ? "text-stone-600"
                      : "text-stone-400"
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
