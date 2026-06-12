"use client";

import React, { useRef, useEffect, useCallback } from "react";
import ReactMarkdown from "react-markdown";
import type { Section } from "@/lib/markdown";

export interface HighlightData {
  _id: string;
  startOffset: number;
  endOffset: number;
  highlightedText: string;
  note?: string;
  color?: string;
  userId: string;
}

const HIGHLIGHT_COLOR_MAP: Record<string, string> = {
  yellow: "rgba(253, 224, 71, 0.4)",
  blue: "rgba(147, 197, 253, 0.4)",
  green: "rgba(134, 239, 172, 0.4)",
  pink: "rgba(249, 168, 212, 0.4)",
};

export function SectionBlock({
  section,
  sectionTitle,
  registerRef,
  onLinkActivate,
  isScrollingRef,
  highlights,
  onHighlightClick,
}: {
  section: Section;
  sectionTitle?: string;
  registerRef: (id: string, el: HTMLDivElement | null) => void;
  onLinkActivate: (id: string) => void;
  isScrollingRef: React.RefObject<boolean>;
  highlights?: HighlightData[];
  onHighlightClick?: (highlight: HighlightData) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (el) registerRef(section.id, el);
    return () => registerRef(section.id, null);
  }, [section.id, registerRef]);

  // Proximity-based link reveal
  useEffect(() => {
    const container = ref.current;
    if (!container) return;

    const RADIUS = 120;

    const handleMove = (e: MouseEvent) => {
      const links =
        container.querySelectorAll<HTMLAnchorElement>("a[data-proximity]");
      for (const link of links) {
        const rect = link.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
        const proximity = Math.max(0, 1 - dist / RADIUS);
        link.style.setProperty("--prox", String(proximity));
      }
    };

    const handleLeave = () => {
      const links =
        container.querySelectorAll<HTMLAnchorElement>("a[data-proximity]");
      for (const link of links) {
        link.style.setProperty("--prox", "0");
      }
    };

    container.addEventListener("mousemove", handleMove);
    container.addEventListener("mouseleave", handleLeave);
    return () => {
      container.removeEventListener("mousemove", handleMove);
      container.removeEventListener("mouseleave", handleLeave);
    };
  }, [section.id]);

  // Apply highlight overlays to rendered text nodes
  const applyHighlights = useCallback(() => {
    const container = contentRef.current;
    if (!container || !highlights || highlights.length === 0) return;

    // Remove any existing highlight marks
    container.querySelectorAll("mark[data-highlight-id]").forEach((el) => {
      const parent = el.parentNode;
      if (parent) {
        while (el.firstChild) {
          parent.insertBefore(el.firstChild, el);
        }
        parent.removeChild(el);
        parent.normalize();
      }
    });

    // Walk text nodes and build a flat text content to match offsets
    const textNodes: { node: Text; start: number; end: number }[] = [];
    let charIndex = 0;

    const walker = document.createTreeWalker(
      container,
      NodeFilter.SHOW_TEXT,
      null,
    );

    let textNode: Text | null;
    while ((textNode = walker.nextNode() as Text | null)) {
      const len = textNode.textContent?.length ?? 0;
      textNodes.push({ node: textNode, start: charIndex, end: charIndex + len });
      charIndex += len;
    }

    // Apply highlights in reverse order of startOffset to avoid invalidating earlier ranges
    const sorted = [...highlights].sort(
      (a, b) => b.startOffset - a.startOffset,
    );

    for (const highlight of sorted) {
      const { startOffset, endOffset } = highlight;
      const color =
        HIGHLIGHT_COLOR_MAP[highlight.color ?? "yellow"] ??
        HIGHLIGHT_COLOR_MAP.yellow;

      // Find text nodes that overlap with this highlight
      for (const tn of textNodes) {
        if (tn.end <= startOffset || tn.start >= endOffset) continue;

        const nodeStart = Math.max(0, startOffset - tn.start);
        const nodeEnd = Math.min(tn.node.textContent!.length, endOffset - tn.start);

        if (nodeStart >= nodeEnd) continue;

        try {
          const range = document.createRange();
          range.setStart(tn.node, nodeStart);
          range.setEnd(tn.node, nodeEnd);

          const mark = document.createElement("mark");
          mark.setAttribute("data-highlight-id", highlight._id);
          mark.style.backgroundColor = color;
          mark.style.borderRadius = "2px";
          mark.style.cursor = highlight.note ? "pointer" : "default";
          mark.className = "highlight-mark";

          range.surroundContents(mark);
        } catch {
          // surroundContents can fail if range crosses element boundaries; skip
        }
      }
    }
  }, [highlights]);

  useEffect(() => {
    applyHighlights();
  }, [applyHighlights]);

  // Handle click events on highlight marks
  useEffect(() => {
    const container = contentRef.current;
    if (!container || !onHighlightClick || !highlights || highlights.length === 0)
      return;

    const handleClick = (e: MouseEvent) => {
      const mark = (e.target as HTMLElement).closest?.(
        "mark[data-highlight-id]",
      );
      if (!mark) return;
      const id = mark.getAttribute("data-highlight-id");
      const highlight = highlights.find((h) => h._id === id);
      if (highlight) {
        onHighlightClick(highlight);
      }
    };

    container.addEventListener("click", handleClick);
    return () => container.removeEventListener("click", handleClick);
  }, [highlights, onHighlightClick]);

  return (
    <div ref={ref} id={section.id} data-section-id={section.id} className="section-block">
      {sectionTitle && (
        <h3 className="font-mono text-xs uppercase tracking-[0.16em] text-ink-faint mb-6">
          {sectionTitle}
        </h3>
      )}
      <div ref={contentRef} data-section-content>
        <ReactMarkdown
          components={{
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
            a: ({ node, ...props }) => (
              <a
                {...props}
                data-proximity
                className="proximity-link"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  const href = props.href?.replace("#", "");
                  if (href) onLinkActivate(href);
                }}
                onMouseEnter={() => {
                  if (isScrollingRef.current) return;
                  const href = props.href?.replace("#", "");
                  if (href) onLinkActivate(href);
                }}
              />
            ),
          }}
        >
          {section.text}
        </ReactMarkdown>
      </div>
    </div>
  );
}
