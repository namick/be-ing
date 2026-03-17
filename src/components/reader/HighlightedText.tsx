"use client";

import React, { useState, ReactNode, useMemo, useCallback } from "react";

interface Highlight {
  _id: string;
  startOffset: number;
  endOffset: number;
  highlightedText: string;
  note?: string;
  color?: string;
  userId: string;
}

const COLOR_MAP: Record<string, string> = {
  yellow: "bg-yellow-200/60",
  blue: "bg-blue-200/60",
  green: "bg-green-200/60",
  pink: "bg-pink-200/60",
};

interface HighlightedTextProps {
  highlights: Highlight[];
  children: ReactNode;
  onHighlightClick?: (highlight: Highlight) => void;
}

export function HighlightedText({
  highlights,
  children,
  onHighlightClick,
}: HighlightedTextProps) {
  const [activeNote, setActiveNote] = useState<string | null>(null);

  const handleClick = useCallback(
    (highlight: Highlight) => {
      if (highlight.note) {
        setActiveNote(activeNote === highlight._id ? null : highlight._id);
      }
      onHighlightClick?.(highlight);
    },
    [activeNote, onHighlightClick],
  );

  // Sort highlights by start offset for consistent rendering
  const sortedHighlights = useMemo(
    () => [...highlights].sort((a, b) => a.startOffset - b.startOffset),
    [highlights],
  );

  return (
    <div className="relative">
      {children}

      {/* Render highlight overlays as CSS-based markers */}
      {sortedHighlights.map((highlight) => {
        const colorClass = COLOR_MAP[highlight.color ?? "yellow"] ?? COLOR_MAP.yellow;

        return (
          <span
            key={highlight._id}
            data-highlight-id={highlight._id}
            data-start={highlight.startOffset}
            data-end={highlight.endOffset}
            className="hidden"
          >
            {/* This hidden span serves as metadata for JS-based highlight rendering */}
            <span className={colorClass} />
          </span>
        );
      })}

      {/* Active note tooltip */}
      {activeNote && (
        <NoteTooltip
          highlight={sortedHighlights.find((h) => h._id === activeNote)!}
          onClose={() => setActiveNote(null)}
        />
      )}
    </div>
  );
}

function NoteTooltip({
  highlight,
  onClose,
}: {
  highlight: Highlight;
  onClose: () => void;
}) {
  if (!highlight?.note) return null;

  return (
    <div className="absolute z-40 bg-white rounded-lg shadow-lg border border-stone-200 p-3 max-w-xs">
      <div className="flex justify-between items-start gap-2">
        <p className="text-sm text-stone-700 font-sans">{highlight.note}</p>
        <button
          className="text-stone-400 hover:text-stone-600 text-xs cursor-pointer flex-shrink-0"
          onClick={onClose}
        >
          x
        </button>
      </div>
    </div>
  );
}
