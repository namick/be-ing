"use client";

import React, { useState, useRef, useEffect } from "react";

export function ChapterNav({
  chapters,
  currentChapter,
  onSelect,
}: {
  chapters: Array<{ key: string; title: string; hasContent: boolean }>;
  currentChapter: string;
  onSelect: (key: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const currentIndex = chapters.findIndex((ch) => ch.key === currentChapter);
  const prev = currentIndex > 0 ? chapters[currentIndex - 1] : null;
  const next =
    currentIndex < chapters.length - 1 ? chapters[currentIndex + 1] : null;

  // Close on outside click
  useEffect(() => {
    if (!expanded) return;
    const handleClick = (e: MouseEvent) => {
      if (listRef.current && !listRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [expanded]);

  return (
    <div ref={listRef} className="text-sm relative">
      {/* Prev / Current / Next bar */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => prev && onSelect(prev.key)}
          disabled={!prev}
          className="shrink-0 w-8 h-8 flex items-center justify-center rounded border border-line bg-sheet text-ink-muted transition-colors cursor-pointer disabled:opacity-20 disabled:cursor-default hover:border-line-strong hover:text-ink"
          aria-label="Previous chapter"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M10 3L5 8L10 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>

        <button
          onClick={() => setExpanded(!expanded)}
          className="flex-1 min-w-0 flex items-center justify-between gap-2 px-4 py-2 rounded border border-line bg-sheet text-ink transition-colors cursor-pointer hover:border-line-strong"
        >
          <span className="truncate font-mono text-[0.6875rem] uppercase tracking-[0.12em]">
            {chapters[currentIndex]?.title ?? "Chapter"}
          </span>
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
            className={`shrink-0 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
          >
            <path d="M3 5.5L7 9.5L11 5.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>

        <button
          onClick={() => next && onSelect(next.key)}
          disabled={!next}
          className="shrink-0 w-8 h-8 flex items-center justify-center rounded border border-line bg-sheet text-ink-muted transition-colors cursor-pointer disabled:opacity-20 disabled:cursor-default hover:border-line-strong hover:text-ink"
          aria-label="Next chapter"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M6 3L11 8L6 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      </div>

      {/* Expanded chapter list */}
      {expanded && (
        <div className="absolute left-0 right-0 top-full mt-2 z-50 bg-sheet rounded-md shadow-lg border border-line overflow-hidden animate-fade-in">
          <div className="max-h-80 overflow-y-auto py-1.5">
            {chapters.map((ch, i) => (
              <button
                key={ch.key}
                onClick={() => {
                  onSelect(ch.key);
                  setExpanded(false);
                }}
                className={`w-full text-left px-4 py-2.5 transition-colors cursor-pointer flex items-start gap-3 ${
                  currentChapter === ch.key
                    ? "text-ink font-medium"
                    : ch.hasContent
                      ? "text-ink-muted hover:bg-paper hover:text-ink"
                      : "text-ink-faint hover:bg-paper"
                }`}
              >
                <span className="shrink-0 w-5 text-right font-mono text-xs leading-6 text-ink-faint tabular-nums">
                  {i + 1}
                </span>
                <span className="font-serif leading-6">
                  {currentChapter === ch.key && (
                    <span className="text-rubric">&#8251;&nbsp;</span>
                  )}
                  {ch.title}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
