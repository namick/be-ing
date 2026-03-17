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
      className="absolute z-50 bg-white rounded-lg shadow-lg border border-stone-200 p-3 min-w-[200px]"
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
          className="w-full text-sm border border-stone-200 rounded p-2 mb-2 resize-y min-h-[60px] font-sans focus:outline-none focus:ring-1 focus:ring-stone-400"
          placeholder="Add a note..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
          autoFocus
        />
      ) : (
        <button
          className="text-xs text-stone-500 hover:text-stone-700 mb-2 cursor-pointer font-sans"
          onClick={() => setShowNote(true)}
        >
          + Add note
        </button>
      )}

      {/* Actions */}
      <div className="flex justify-end gap-2">
        <button
          className="text-xs px-3 py-1.5 text-stone-500 hover:text-stone-700 cursor-pointer font-sans"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          className="text-xs px-3 py-1.5 bg-stone-800 text-white rounded hover:bg-stone-700 cursor-pointer font-sans"
          onClick={handleSave}
        >
          Save
        </button>
      </div>
    </div>
  );
}
