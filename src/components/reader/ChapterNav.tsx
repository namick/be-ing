"use client";

import React from "react";

export function ChapterNav({
  chapters,
  currentChapter,
  onSelect,
}: {
  chapters: Array<{ key: string; title: string; hasContent: boolean }>;
  currentChapter: string;
  onSelect: (key: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-3 text-sm font-sans">
      {chapters.map((ch) => (
        <button
          key={ch.key}
          onClick={() => onSelect(ch.key)}
          className={`px-4 py-2 rounded-full transition-all duration-300 cursor-pointer ${
            currentChapter === ch.key
              ? "bg-stone-800 text-stone-50"
              : ch.hasContent
                ? "bg-stone-200 text-stone-600 hover:bg-stone-300"
                : "bg-stone-100 text-stone-400 hover:bg-stone-200"
          }`}
        >
          {ch.title}
        </button>
      ))}
    </div>
  );
}
