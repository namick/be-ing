"use client";

import React, { useCallback, useRef, useState, useEffect } from "react";
import type { Section } from "@/lib/markdown";
import type { Id } from "../../../convex/_generated/dataModel";
import { useHighlights } from "@/hooks/useHighlights";
import { SectionBlock, type HighlightData } from "./SectionBlock";
import { HighlightPopover } from "./HighlightPopover";

interface HighlightableSectionProps {
  section: Section;
  sectionTitle?: string;
  registerRef: (id: string, el: HTMLDivElement | null) => void;
  onLinkActivate: (id: string) => void;
  isScrollingRef: React.RefObject<boolean>;
  sectionId: string; // Convex section _id as a string
  isAuthenticated: boolean;
}

export function HighlightableSection({
  section,
  sectionTitle,
  registerRef,
  onLinkActivate,
  isScrollingRef,
  sectionId,
  isAuthenticated,
}: HighlightableSectionProps) {
  const typedSectionId = sectionId as Id<"sections">;
  const {
    highlights,
    createHighlight,
    removeHighlight,
    selectionState,
    setSelectionState,
  } = useHighlights(typedSectionId);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const [activeHighlight, setActiveHighlight] = useState<HighlightData | null>(
    null,
  );

  // Compute text offsets from a DOM selection within this section
  const computeOffsets = useCallback(
    (selection: Selection): { start: number; end: number; text: string } | null => {
      const wrapper = wrapperRef.current;
      if (!wrapper) return null;

      const contentEl = wrapper.querySelector("[data-section-content]");
      if (!contentEl) return null;

      const selectedText = selection.toString().trim();
      if (!selectedText) return null;

      // Walk text nodes within the content element to compute character offsets
      const range = selection.getRangeAt(0);

      // Verify the selection is within our content element
      if (
        !contentEl.contains(range.startContainer) ||
        !contentEl.contains(range.endContainer)
      ) {
        return null;
      }

      const walker = document.createTreeWalker(
        contentEl,
        NodeFilter.SHOW_TEXT,
        null,
      );

      let charIndex = 0;
      let startOffset = -1;
      let endOffset = -1;
      let textNode: Text | null;

      while ((textNode = walker.nextNode() as Text | null)) {
        const len = textNode.textContent?.length ?? 0;

        if (textNode === range.startContainer) {
          startOffset = charIndex + range.startOffset;
        }
        if (textNode === range.endContainer) {
          endOffset = charIndex + range.endOffset;
        }

        charIndex += len;

        if (startOffset >= 0 && endOffset >= 0) break;
      }

      if (startOffset < 0 || endOffset < 0 || startOffset >= endOffset) {
        return null;
      }

      return { start: startOffset, end: endOffset, text: selectedText };
    },
    [],
  );

  // Handle text selection
  const handleMouseUp = useCallback(() => {
    if (!isAuthenticated) return;

    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return;

    const offsets = computeOffsets(selection);
    if (!offsets) return;

    // Get position for the popover
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const wrapperRect = wrapperRef.current?.getBoundingClientRect();

    if (!wrapperRect) return;

    const position = {
      top: rect.top - wrapperRect.top,
      left: rect.left - wrapperRect.left + rect.width / 2,
    };

    setSelectionState({
      startOffset: offsets.start,
      endOffset: offsets.end,
      text: offsets.text,
      position,
    });
  }, [isAuthenticated, computeOffsets, setSelectionState]);

  // Listen for mouseup and touchend events
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !isAuthenticated) return;

    const handleTouchEnd = () => {
      // Small delay so the selection is finalized
      setTimeout(() => handleMouseUp(), 10);
    };

    wrapper.addEventListener("mouseup", handleMouseUp);
    wrapper.addEventListener("touchend", handleTouchEnd);

    return () => {
      wrapper.removeEventListener("mouseup", handleMouseUp);
      wrapper.removeEventListener("touchend", handleTouchEnd);
    };
  }, [handleMouseUp, isAuthenticated]);

  // Dismiss popover on click outside or Escape
  useEffect(() => {
    if (!selectionState) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectionState(null);
        window.getSelection()?.removeAllRanges();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [selectionState, setSelectionState]);

  const handleSave = useCallback(
    async (
      startOffset: number,
      endOffset: number,
      text: string,
      note?: string,
      color?: string,
    ) => {
      await createHighlight(startOffset, endOffset, text, note, color);
      window.getSelection()?.removeAllRanges();
    },
    [createHighlight],
  );

  const handleCancel = useCallback(() => {
    setSelectionState(null);
    window.getSelection()?.removeAllRanges();
  }, [setSelectionState]);

  const handleHighlightClick = useCallback(
    (highlight: HighlightData) => {
      setActiveHighlight(
        activeHighlight?._id === highlight._id ? null : highlight,
      );
    },
    [activeHighlight],
  );

  const handleRemoveHighlight = useCallback(
    async (highlightId: string) => {
      await removeHighlight(highlightId as Id<"highlights">);
      setActiveHighlight(null);
    },
    [removeHighlight],
  );

  return (
    <div ref={wrapperRef} className="relative">
      <SectionBlock
        section={section}
        sectionTitle={sectionTitle}
        registerRef={registerRef}
        onLinkActivate={onLinkActivate}
        isScrollingRef={isScrollingRef}
        highlights={highlights as HighlightData[]}
        onHighlightClick={isAuthenticated ? handleHighlightClick : undefined}
      />

      {/* Highlight creation popover */}
      {selectionState && isAuthenticated && (
        <HighlightPopover
          position={selectionState.position}
          onSave={handleSave}
          onCancel={handleCancel}
          startOffset={selectionState.startOffset}
          endOffset={selectionState.endOffset}
          selectedText={selectionState.text}
        />
      )}

      {/* Active highlight note tooltip */}
      {activeHighlight && activeHighlight.note && (
        <div
          className="absolute z-40 bg-sheet rounded-md shadow-lg border border-line p-3 max-w-xs"
          style={{ top: 0, left: 0 }}
          ref={(el) => {
            if (!el) return;
            // Position the tooltip near the highlight mark in the DOM
            const mark = wrapperRef.current?.querySelector(
              `mark[data-highlight-id="${activeHighlight._id}"]`,
            );
            if (mark) {
              const markRect = mark.getBoundingClientRect();
              const wrapperRect =
                wrapperRef.current?.getBoundingClientRect();
              if (wrapperRect) {
                el.style.top = `${markRect.bottom - wrapperRect.top + 4}px`;
                el.style.left = `${markRect.left - wrapperRect.left + markRect.width / 2}px`;
                el.style.transform = "translateX(-50%)";
              }
            }
          }}
        >
          <div className="flex justify-between items-start gap-2">
            <p className="font-serif text-sm leading-relaxed text-ink">
              {activeHighlight.note}
            </p>
            <div className="flex gap-2 flex-shrink-0">
              {isAuthenticated && (
                <button
                  className="font-mono text-[0.625rem] uppercase tracking-[0.1em] text-rubric hover:text-rubric-bright cursor-pointer transition-colors"
                  onClick={() => handleRemoveHighlight(activeHighlight._id)}
                >
                  Remove
                </button>
              )}
              <button
                className="font-mono text-[0.625rem] uppercase tracking-[0.1em] text-ink-faint hover:text-ink cursor-pointer flex-shrink-0 transition-colors"
                onClick={() => setActiveHighlight(null)}
              >
                x
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
