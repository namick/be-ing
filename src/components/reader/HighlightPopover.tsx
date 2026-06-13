"use client";

import React, { useState } from "react";

const COLOR_OPTIONS = [
  { name: "yellow", bg: "bg-yellow-300", ring: "ring-yellow-500" },
  { name: "blue", bg: "bg-blue-300", ring: "ring-blue-500" },
  { name: "green", bg: "bg-green-300", ring: "ring-green-500" },
  { name: "pink", bg: "bg-pink-300", ring: "ring-pink-500" },
] as const;

interface HighlightPopoverProps {
  position: { top: number; left: number };
  onSave: (
    startOffset: number,
    endOffset: number,
    text: string,
    note?: string,
    color?: string,
  ) => void;
  onCancel: () => void;
  startOffset: number;
  endOffset: number;
  selectedText: string;
}

export function HighlightPopover({
  position,
  onSave,
  onCancel,
  startOffset,
  endOffset,
  selectedText,
}: HighlightPopoverProps) {
  const [color, setColor] = useState("yellow");
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);

  const handleSave = () => {
    onSave(
      startOffset,
      endOffset,
      selectedText,
      note.trim() || undefined,
      color,
    );
  };

  return (
    <div
      className="absolute z-50 bg-sheet rounded-md shadow-lg border border-line p-3 min-w-[200px]"
      style={{
        top: position.top,
        left: position.left,
        transform: "translate(-50%, -100%) translateY(-8px)",
      }}
    >
      {/* Color picker */}
      <div className="flex items-center gap-2 mb-2">
        {COLOR_OPTIONS.map((opt) => (
          <button
            key={opt.name}
            className={`w-6 h-6 rounded-full ${opt.bg} cursor-pointer transition-all ${
              color === opt.name ? `ring-2 ${opt.ring} ring-offset-1` : ""
            }`}
            onClick={() => setColor(opt.name)}
            aria-label={`${opt.name} highlight`}
          />
        ))}
      </div>

      {/* Note toggle/input */}
      {showNote ? (
        <textarea
          className="w-full font-serif text-sm text-ink border border-line rounded p-2 mb-2 resize-y min-h-[60px] bg-paper placeholder:text-ink-faint focus:outline-none focus:border-line-strong"
          placeholder="Add a note..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
          autoFocus
        />
      ) : (
        <button
          className="font-mono text-[0.6875rem] uppercase tracking-[0.1em] text-ink-muted hover:text-ink mb-2 cursor-pointer transition-colors"
          onClick={() => setShowNote(true)}
        >
          + Add note
        </button>
      )}

      {/* Actions */}
      <div className="flex justify-end gap-2">
        <button
          className="font-mono text-[0.6875rem] uppercase tracking-[0.1em] px-3 py-1.5 text-ink-muted hover:text-ink cursor-pointer transition-colors"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          className="font-mono text-[0.6875rem] uppercase tracking-[0.1em] px-3 py-1.5 rounded bg-ink text-paper hover:bg-night cursor-pointer transition-colors"
          onClick={handleSave}
        >
          Save
        </button>
      </div>
    </div>
  );
}
