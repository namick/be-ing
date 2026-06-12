"use client";

import React, {
  useState,
  useRef,
  useCallback,
  useEffect,
  Fragment,
} from "react";
import type { Section } from "@/lib/markdown";
import type { ContentItem } from "@/types/content";
import { computeVideoOpacities } from "@/lib/video";
import { SectionBlock } from "./SectionBlock";
import { HighlightableSection } from "./HighlightableSection";
import { VideoBackground } from "./VideoBackground";
import { SideContent } from "./SideContent";
import { ChapterNav } from "./ChapterNav";
import { MobileResizeHandle } from "./MobileResizeHandle";

export function ReadingPane({
  sections,
  content,
  videoMap,
  chapters,
  currentChapter,
  onChapterSelect,
  sectionIds,
  isAuthenticated,
}: {
  sections: Section[];
  content: Record<string, ContentItem>;
  videoMap: Record<string, string>;
  chapters: Array<{ key: string; title: string; hasContent: boolean }>;
  currentChapter: string;
  onChapterSelect: (key: string) => void;
  sectionIds?: Record<string, string>;
  isAuthenticated?: boolean;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [sectionRatios, setSectionRatios] = useState<Map<string, number>>(
    new Map()
  );
  const [topPaneRatio, setTopPaneRatio] = useState(0.45);
  const [contentView, setContentView] = useState<"context" | "definition">(
    "definition"
  );

  const sectionRefsMap = useRef<Map<string, HTMLDivElement>>(new Map());
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef<number>(0);
  const defScrollOrigin = useRef<number | null>(null);

  // Reset state when sections change (chapter switch)
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setActiveId(null);
    setActiveSectionId(sections[0]?.id ?? null);
    setSectionRatios(new Map());
    scrollContainerRef.current?.scrollTo({ top: 0 });
  }, [sections]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Scroll-driven section tracking
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || sections.length === 0) return;

    let rafId: number;

    const computeRatios = () => {
      const refs = sectionRefsMap.current;
      if (refs.size === 0) return;

      const containerRect = container.getBoundingClientRect();
      const containerTop = containerRect.top;
      const containerBottom = containerRect.bottom;
      const containerHeight = containerRect.height;

      const ratios = new Map<string, number>();
      let bestId: string | null = null;
      let bestRatio = 0;
      let bestTop = Infinity;

      for (const [id, el] of refs) {
        const rect = el.getBoundingClientRect();
        const visibleTop = Math.max(rect.top, containerTop);
        const visibleBottom = Math.min(rect.bottom, containerBottom);
        const visibleHeight = Math.max(0, visibleBottom - visibleTop);
        const ratio =
          rect.height > 0
            ? visibleHeight / Math.min(rect.height, containerHeight)
            : 0;
        ratios.set(id, ratio);

        if (ratio > bestRatio || (ratio === bestRatio && rect.top < bestTop)) {
          bestId = id;
          bestRatio = ratio;
          bestTop = rect.top;
        }
      }

      if (bestId) {
        setActiveSectionId(bestId);
      }
      setSectionRatios(new Map(ratios));

      // Dismiss definition after scrolling ~1.5x the container height
      if (defScrollOrigin.current !== null) {
        const scrollDist = Math.abs(
          container.scrollTop - defScrollOrigin.current
        );
        if (scrollDist > containerHeight * 1.5) {
          setActiveId(null);
          defScrollOrigin.current = null;
        }
      }
    };

    const handleScroll = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(computeRatios);
      isScrollingRef.current = true;
      clearTimeout(scrollTimeoutRef.current);
      scrollTimeoutRef.current = window.setTimeout(() => {
        isScrollingRef.current = false;
      }, 150);
    };

    // Compute initial ratios after child refs have registered
    requestAnimationFrame(computeRatios);

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      container.removeEventListener("scroll", handleScroll);
      cancelAnimationFrame(rafId);
    };
  }, [sections]);

  const registerSectionRef = useCallback(
    (id: string, el: HTMLDivElement | null) => {
      if (el) {
        sectionRefsMap.current.set(id, el);
      } else {
        sectionRefsMap.current.delete(id);
      }
    },
    []
  );

  const handleLinkActivate = useCallback((id: string) => {
    setActiveId(id);
    defScrollOrigin.current = scrollContainerRef.current?.scrollTop ?? null;
  }, []);

  const handlePaneResize = useCallback((clientY: number) => {
    setTopPaneRatio(
      Math.min(0.8, Math.max(0.2, clientY / window.innerHeight))
    );
  }, []);

  const displayId = activeId ?? activeSectionId;
  const activeContent: ContentItem | undefined =
    displayId ? content[displayId] : undefined;

  const hasVideos = Object.keys(videoMap).length > 0;

  const computedVideoOpacities = computeVideoOpacities(sectionRatios, videoMap);
  let videoOpacities = computedVideoOpacities;
  // If no section ratios yet (initial load), show the first section's video.
  if (computedVideoOpacities.size === 0 && sections.length > 0) {
    for (const section of sections) {
      const src = videoMap[section.id];
      if (src) {
        videoOpacities = new Map([[src, 1]]);
        break;
      }
    }
  }

  return (
    <div
      className="flex flex-col md:flex-row h-dvh bg-paper text-ink font-serif overflow-hidden"
      style={{ "--pane-split": topPaneRatio } as React.CSSProperties}
    >
      {/* Text Pane */}
      <div
        ref={scrollContainerRef}
        className="order-3 md:order-1 w-full md:w-1/2 pane-text md:h-full overflow-y-auto px-6 py-6 md:px-20 md:py-24 lg:px-32 text-[1.0625rem] md:text-lg leading-[1.8] md:border-r border-line hide-scrollbar scroll-smooth relative"
      >
        <div className="max-w-prose mx-auto mb-8 md:mb-16">
          <ChapterNav
            chapters={chapters}
            currentChapter={currentChapter}
            onSelect={onChapterSelect}
          />
        </div>

        <div className="max-w-prose mx-auto">
          {sections.length > 0 ? (
            sections.map((section, i) => {
              const convexSectionId = sectionIds?.[section.id];
              return (
                <Fragment key={section.id}>
                  {i > 0 && <div className="section-divider" />}
                  {convexSectionId ? (
                    <HighlightableSection
                      section={section}
                      sectionTitle={content[section.id]?.title || undefined}
                      registerRef={registerSectionRef}
                      onLinkActivate={handleLinkActivate}
                      isScrollingRef={isScrollingRef}
                      sectionId={convexSectionId}
                      isAuthenticated={isAuthenticated ?? false}
                    />
                  ) : (
                    <SectionBlock
                      section={section}
                      sectionTitle={content[section.id]?.title || undefined}
                      registerRef={registerSectionRef}
                      onLinkActivate={handleLinkActivate}
                      isScrollingRef={isScrollingRef}
                    />
                  )}
                </Fragment>
              );
            })
          ) : (
            <div className="text-center text-ink-faint py-24">
              <p className="text-2xl italic">Coming soon</p>
            </div>
          )}

          <div className="py-16 border-t border-line mt-16">
            <ChapterNav
              chapters={chapters}
              currentChapter={currentChapter}
              onSelect={onChapterSelect}
            />
          </div>

          <div className="h-96" />
        </div>
      </div>

      {/* Mobile Resize Handle */}
      <MobileResizeHandle onResize={handlePaneResize} />

      {/* Content Pane */}
      {hasVideos ? (
        <div className="order-1 md:order-2 w-full md:w-1/2 pane-content md:h-full relative overflow-hidden">
          <VideoBackground
            videoOpacities={videoOpacities}
            title={activeId != null ? "" : (activeContent?.title ?? "")}
            description={
              activeId != null ? "" : (activeContent?.description ?? "")
            }
          />
          {activeId != null && activeContent && (
            <div className="absolute inset-0 z-20 bg-night/40 backdrop-blur-sm flex items-center justify-center p-4 pt-12 md:hidden">
              <SideContent
                item={activeContent}
                activeId={activeId}
                dark
                view={contentView}
              />
            </div>
          )}
          {activeId != null && activeContent && (
            <div className="absolute inset-0 z-20 bg-night/40 backdrop-blur-sm items-center justify-center p-12 lg:p-24 hidden md:flex">
              <SideContent
                item={activeContent}
                activeId={activeId}
                dark
              />
            </div>
          )}
          {activeId != null && (
            <div className="absolute top-3 left-0 right-0 z-30 flex items-center justify-center px-3 md:hidden">
              <div className="flex bg-night/50 backdrop-blur-md rounded p-0.5 font-mono text-[0.6875rem] uppercase tracking-[0.1em]">
                <button
                  className={`px-3 py-1.5 rounded transition-all cursor-pointer ${contentView === "context" ? "bg-paper/20 text-paper" : "text-paper/50"}`}
                  onClick={() => setContentView("context")}
                >
                  Context
                </button>
                <button
                  className={`px-3 py-1.5 rounded transition-all cursor-pointer ${contentView === "definition" ? "bg-paper/20 text-paper" : "text-paper/50"}`}
                  onClick={() => setContentView("definition")}
                >
                  Definition
                </button>
              </div>
              <button
                className="absolute right-3 flex items-center justify-center w-7 h-7 rounded bg-night/50 backdrop-blur-md text-paper/70 active:bg-paper/20 cursor-pointer text-sm font-mono"
                onClick={() => {
                  setActiveId(null);
                  defScrollOrigin.current = null;
                }}
              >
                ✕
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="order-1 md:order-2 w-full md:w-1/2 pane-content md:h-full bg-night p-8 md:p-12 lg:p-24 flex flex-col items-center justify-center relative transition-all duration-500">
          {activeContent ? (
            <SideContent
              item={activeContent}
              activeId={displayId!}
              dark
            />
          ) : (
            <div className="text-center opacity-40 transition-opacity">
              <h2 className="font-mono text-xs uppercase tracking-[0.16em] text-paper mb-3">
                <span className="text-rubric-bright">&#8251;</span> Gloss
              </h2>
              <p className="text-paper/80 text-base leading-relaxed">
                Read the text on the left.
                <br />
                Definitions, videos, and context will appear here.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
