import { useEffect, useState, useRef, useCallback } from "react";

export function useScrollTracking(
  scrollContainerRef: React.RefObject<HTMLDivElement | null>,
  sectionRefsMap: React.RefObject<Map<string, HTMLDivElement>>,
  sectionIds: string[]
): {
  activeSectionId: string | null;
  sectionRatios: Map<string, number>;
} {
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [sectionRatios, setSectionRatios] = useState<Map<string, number>>(
    () => new Map()
  );

  const sectionIdsRef = useRef(sectionIds);
  sectionIdsRef.current = sectionIds;

  const computeRatios = useCallback(() => {
    const container = scrollContainerRef.current;
    const refs = sectionRefsMap.current;
    if (!container || !refs) return;

    const ids = sectionIdsRef.current;
    const containerRect = container.getBoundingClientRect();
    const containerTop = containerRect.top;
    const containerBottom = containerRect.bottom;
    const containerHeight = containerRect.height;

    const newRatios = new Map<string, number>();
    let bestId: string | null = null;
    let bestRatio = 0;
    let bestTop = Infinity;

    for (const id of ids) {
      const el = refs.get(id);
      if (!el) {
        newRatios.set(id, 0);
        continue;
      }

      const rect = el.getBoundingClientRect();
      const visibleTop = Math.max(rect.top, containerTop);
      const visibleBottom = Math.min(rect.bottom, containerBottom);
      const visibleHeight = Math.max(0, visibleBottom - visibleTop);
      const denominator = Math.min(rect.height, containerHeight);
      const ratio = denominator === 0 ? 0 : visibleHeight / denominator;

      newRatios.set(id, ratio);

      if (
        ratio > bestRatio ||
        (ratio === bestRatio && ratio > 0 && rect.top < bestTop)
      ) {
        bestRatio = ratio;
        bestId = id;
        bestTop = rect.top;
      }
    }

    setSectionRatios(newRatios);
    setActiveSectionId(bestId);
  }, [scrollContainerRef, sectionRefsMap]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    let rafId: number;

    const handleScroll = () => {
      rafId = requestAnimationFrame(computeRatios);
    };

    // Initial computation
    computeRatios();

    container.addEventListener("scroll", handleScroll);
    return () => {
      container.removeEventListener("scroll", handleScroll);
      cancelAnimationFrame(rafId);
    };
  }, [scrollContainerRef, computeRatios]);

  return { activeSectionId, sectionRatios };
}
