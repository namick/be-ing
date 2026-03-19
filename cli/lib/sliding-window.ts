import type { SectionContent } from "../../src/lib/ai/types";

export type WindowGroup = {
  sections: SectionContent[]; // All sections in this window (targets + context)
  targetSectionKeys: string[]; // Which sections to actually process
};

/**
 * Compute sliding windows over a list of sections for AI processing.
 *
 * Steps through sections in increments of `targetSize`. For each step, the
 * target sections are the next batch to process. The window extends beyond
 * the targets to include context sections on both sides, up to `windowSize`
 * total sections.
 *
 * Every section appears as a target in exactly one window.
 */
export function computeWindows(
  sections: SectionContent[],
  windowSize: number,
  targetSize: number,
): WindowGroup[] {
  if (sections.length === 0) return [];

  const windows: WindowGroup[] = [];

  for (let targetStart = 0; targetStart < sections.length; targetStart += targetSize) {
    const targetEnd = Math.min(targetStart + targetSize, sections.length);
    const targetCount = targetEnd - targetStart;

    // Available budget for context sections
    const contextBudget = windowSize - targetCount;

    // Distribute context evenly on both sides, but:
    // - First window gets no leading context (only trailing)
    // - Last window gets no trailing context (only leading)
    // - Middle windows get both
    const isFirst = targetStart === 0;
    const isLast = targetEnd >= sections.length;

    let leadingContext: number;
    let trailingContext: number;

    if (isFirst && isLast) {
      // Only one window — no context needed beyond what's there
      leadingContext = 0;
      trailingContext = 0;
    } else if (isFirst) {
      leadingContext = 0;
      trailingContext = Math.min(contextBudget, sections.length - targetEnd);
    } else if (isLast) {
      trailingContext = 0;
      leadingContext = Math.min(contextBudget, targetStart);
    } else {
      // Middle window: split context budget, favoring even split
      const halfBudget = Math.floor(contextBudget / 2);
      const availableLeading = Math.min(halfBudget, targetStart);
      const availableTrailing = Math.min(contextBudget - availableLeading, sections.length - targetEnd);
      // If trailing couldn't use its full share, give remainder back to leading
      leadingContext = Math.min(availableLeading + (contextBudget - availableLeading - availableTrailing), targetStart);
      trailingContext = availableTrailing;
    }

    const windowStart = targetStart - leadingContext;
    const windowEnd = targetEnd + trailingContext;

    windows.push({
      sections: sections.slice(windowStart, windowEnd),
      targetSectionKeys: sections.slice(targetStart, targetEnd).map((s) => s.sectionKey),
    });
  }

  return windows;
}
