"use client";

import React from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { useParams } from "next/navigation";
import { HighlightedText } from "@/components/reader/HighlightedText";

export default function SharedReadingPage() {
  const params = useParams<{ token: string }>();
  const result = useQuery(api.sharedReadings.getByToken, {
    shareToken: params.token,
  });

  // Loading state
  if (result === undefined) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-stone-50">
        <p className="text-stone-400 text-lg italic font-serif">Loading...</p>
      </div>
    );
  }

  // Not found state
  if (result === null) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-stone-50">
        <div className="text-center">
          <h1 className="text-2xl font-serif text-stone-600 mb-2">
            Not Found
          </h1>
          <p className="text-stone-400 font-serif">
            This shared reading does not exist or has been removed.
          </p>
        </div>
      </div>
    );
  }

  const { book, highlights, title, description, userId } = result;

  return (
    <div className="min-h-dvh bg-stone-50 text-stone-800 font-serif">
      {/* Header */}
      <header className="border-b border-stone-200 px-6 py-8 md:px-20 lg:px-32">
        <div className="max-w-prose mx-auto">
          {title && (
            <h1 className="text-3xl font-bold mb-2">{title}</h1>
          )}
          {description && (
            <p className="text-lg text-stone-600 mb-4">{description}</p>
          )}
          {book && (
            <p className="text-sm text-stone-500">
              From <span className="font-semibold">{book.title}</span> by{" "}
              {book.author}
            </p>
          )}
          <p className="text-xs text-stone-400 mt-2">
            Shared reading &middot; {highlights.length} highlight
            {highlights.length !== 1 ? "s" : ""}
          </p>
        </div>
      </header>

      {/* Highlights list */}
      <main className="px-6 py-8 md:px-20 lg:px-32">
        <div className="max-w-prose mx-auto space-y-6">
          {highlights.length === 0 ? (
            <p className="text-stone-400 italic text-center py-12">
              No highlights in this shared reading.
            </p>
          ) : (
            highlights.map((highlight) => {
              const colorClass = getHighlightBg(highlight.color ?? "yellow");
              return (
                <div
                  key={highlight._id}
                  className="border-l-4 border-stone-300 pl-4 py-2"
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
                    <p className="text-sm text-stone-600 mt-2 font-sans italic">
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
