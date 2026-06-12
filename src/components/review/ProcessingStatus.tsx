"use client";

const STEPS = [
  { key: "pending", label: "Pending" },
  { key: "splitting", label: "Splitting" },
  { key: "annotating", label: "Annotating & Defining" },
  { key: "matching_videos", label: "Matching Videos" },
  { key: "completed", label: "Complete" },
] as const;

type JobStatus =
  | "pending"
  | "splitting"
  | "annotating"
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
      <div className="rounded-md border border-line-strong bg-sheet p-6">
        <h3 className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-rubric">
          Processing failed
        </h3>
        {error && (
          <p className="mt-3 text-sm leading-relaxed text-ink-muted">{error}</p>
        )}
      </div>
    );
  }

  const currentIndex = STEPS.findIndex((s) => s.key === status);
  const progressPercent =
    status === "completed" ? 100 : (currentIndex / (STEPS.length - 1)) * 100;

  return (
    <div className="rounded-md border border-line bg-sheet p-6">
      <h3 className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-muted">
        <span className="text-rubric">¶</span> Processing in progress
      </h3>

      {/* Progress rule */}
      <div className="mt-5 h-px w-full bg-line">
        <div
          className="h-px bg-rubric transition-all duration-500"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Step indicators */}
      <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-5">
        {STEPS.map((step, i) => {
          const isComplete = i < currentIndex || status === "completed";
          const isCurrent = i === currentIndex && status !== "completed";

          return (
            <div key={step.key} className="flex flex-col items-center gap-1.5">
              <div
                className={`flex h-6 w-6 items-center justify-center rounded-full border font-mono text-[0.625rem] ${
                  isComplete
                    ? "border-line-strong text-laurel"
                    : isCurrent
                      ? "border-rubric text-rubric"
                      : "border-line text-ink-faint"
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
                className={`text-center font-mono text-[0.625rem] uppercase leading-tight tracking-[0.08em] ${
                  isCurrent
                    ? "text-rubric"
                    : isComplete
                      ? "text-laurel"
                      : "text-ink-faint"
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
