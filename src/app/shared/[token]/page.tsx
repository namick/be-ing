"use client";

import React from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { useParams } from "next/navigation";

export default function SharedReadingPage() {
  const params = useParams<{ token: string }>();
  const result = useQuery(api.sharedReadings.getByToken, {
    shareToken: params.token,
  });

  // Loading state
  if (result === undefined) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-paper">
        <p className="text-ink-faint text-lg italic font-serif">Loading...</p>
      </div>
    );
  }

  // Not found state
  if (result === null) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-paper">
        <div className="text-center">
          <h1 className="text-2xl font-serif font-medium tracking-tight text-ink mb-2">
            Not Found
          </h1>
          <p className="text-ink-muted font-serif">
            This shared reading does not exist or has been removed.
          </p>
        </div>
      </div>
    );
  }

  const { book, highlights, title, description } = result;

  return (
    <div className="min-h-dvh bg-paper text-ink font-serif">
      {/* Header */}
      <header className="border-b border-line px-6 py-8 md:px-20 lg:px-32">
        <div className="max-w-prose mx-auto">
          {title && (
            <h1 className="text-3xl font-medium tracking-tight mb-2">
              {title}
            </h1>
          )}
          {description && (
            <p className="text-lg text-ink-muted mb-4">{description}</p>
          )}
          {book && (
            <p className="text-sm text-ink-muted">
              From <span className="italic">{book.title}</span> by{" "}
              {book.author}
            </p>
          )}
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-ink-faint mt-3">
            Shared reading &middot; {highlights.length} highlight
            {highlights.length !== 1 ? "s" : ""}
          </p>
        </div>
      </header>

      {/* Highlights list */}
      <main className="px-6 py-8 md:px-20 lg:px-32">
        <div className="max-w-prose mx-auto space-y-6">
          {highlights.length === 0 ? (
            <p className="text-ink-faint italic text-center py-12">
              No highlights in this shared reading.
            </p>
          ) : (
            highlights.map((highlight) => {
              const colorClass = getHighlightBg(highlight.color ?? "yellow");
              return (
                <div
                  key={highlight._id}
                  className="border-l-4 border-line-strong pl-4 py-2"
                  style={{
                    borderLeftColor: getHighlightBorderColor(
                      highlight.color ?? "yellow",
                    ),
                  }}
                >
                  <blockquote
                    className={`text-lg leading-relaxed ${colorClass} px-2 py-1 rounded inline`}
                  >
                    {highlight.highlightedText}
                  </blockquote>
                  {highlight.note && (
                    <p className="text-sm text-ink-muted mt-2 italic">
                      {highlight.note}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </main>
    </div>
  );
}

function getHighlightBg(color: string): string {
  const map: Record<string, string> = {
    yellow: "bg-yellow-100",
    blue: "bg-blue-100",
    green: "bg-green-100",
    pink: "bg-pink-100",
  };
  return map[color] ?? map.yellow;
}

function getHighlightBorderColor(color: string): string {
  const map: Record<string, string> = {
    yellow: "#ca8a04",
    blue: "#2563eb",
    green: "#16a34a",
    pink: "#db2777",
  };
  return map[color] ?? map.yellow;
}
