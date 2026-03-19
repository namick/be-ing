import { describe, test, expect } from "vitest";
import { computeWindows } from "./sliding-window";
import type { SectionContent } from "../../src/lib/ai/types";

/** Helper: generate n SectionContent objects with sequential keys. */
function makeSections(n: number): SectionContent[] {
  return Array.from({ length: n }, (_, i) => ({
    sectionKey: `section-${i + 1}`,
    title: `Section ${i + 1}`,
    description: `Description for section ${i + 1}`,
    content: `Content of section ${i + 1}`,
    order: i,
  }));
}

describe("computeWindows", () => {
  test("15 sections, windowSize=8, targetSize=5 → 3 windows", () => {
    const sections = makeSections(15);
    const windows = computeWindows(sections, 8, 5);

    expect(windows).toHaveLength(3);
  });

  test("every section appears as a target exactly once (15 sections)", () => {
    const sections = makeSections(15);
    const windows = computeWindows(sections, 8, 5);

    const allTargetKeys = windows.flatMap((w) => w.targetSectionKeys);
    const allSectionKeys = sections.map((s) => s.sectionKey);

    // Every section is targeted
    expect(allTargetKeys.sort()).toEqual(allSectionKeys.sort());
    // No duplicates
    expect(new Set(allTargetKeys).size).toBe(allTargetKeys.length);
  });

  test("each window has the correct sections and target keys (15 sections)", () => {
    const sections = makeSections(15);
    const windows = computeWindows(sections, 8, 5);

    // Window 1: targets sections 1-5, context trailing (sections 6-7 at least)
    expect(windows[0].targetSectionKeys).toEqual([
      "section-1",
      "section-2",
      "section-3",
      "section-4",
      "section-5",
    ]);
    // Targets must be a subset of sections in the window
    for (const key of windows[0].targetSectionKeys) {
      expect(windows[0].sections.map((s) => s.sectionKey)).toContain(key);
    }

    // Window 2: targets sections 6-10
    expect(windows[1].targetSectionKeys).toEqual([
      "section-6",
      "section-7",
      "section-8",
      "section-9",
      "section-10",
    ]);
    for (const key of windows[1].targetSectionKeys) {
      expect(windows[1].sections.map((s) => s.sectionKey)).toContain(key);
    }

    // Window 3: targets sections 11-15
    expect(windows[2].targetSectionKeys).toEqual([
      "section-11",
      "section-12",
      "section-13",
      "section-14",
      "section-15",
    ]);
    for (const key of windows[2].targetSectionKeys) {
      expect(windows[2].sections.map((s) => s.sectionKey)).toContain(key);
    }
  });

  test("small chapter: 3 sections, windowSize=8, targetSize=5 → 1 window with all 3 as targets", () => {
    const sections = makeSections(3);
    const windows = computeWindows(sections, 8, 5);

    expect(windows).toHaveLength(1);
    expect(windows[0].targetSectionKeys).toEqual([
      "section-1",
      "section-2",
      "section-3",
    ]);
    expect(windows[0].sections).toHaveLength(3);
  });

  test("exact fit: 5 sections, windowSize=8, targetSize=5 → 1 window", () => {
    const sections = makeSections(5);
    const windows = computeWindows(sections, 8, 5);

    expect(windows).toHaveLength(1);
    expect(windows[0].targetSectionKeys).toEqual([
      "section-1",
      "section-2",
      "section-3",
      "section-4",
      "section-5",
    ]);
    expect(windows[0].sections).toHaveLength(5);
  });

  test("edge case: 1 section → 1 window with that section as target", () => {
    const sections = makeSections(1);
    const windows = computeWindows(sections, 8, 5);

    expect(windows).toHaveLength(1);
    expect(windows[0].targetSectionKeys).toEqual(["section-1"]);
    expect(windows[0].sections).toHaveLength(1);
    expect(windows[0].sections[0].sectionKey).toBe("section-1");
  });

  test("edge case: empty sections array → empty windows array", () => {
    const windows = computeWindows([], 8, 5);
    expect(windows).toEqual([]);
  });

  test("context overlap: first window includes trailing context", () => {
    const sections = makeSections(15);
    const windows = computeWindows(sections, 8, 5);

    const firstWindowKeys = windows[0].sections.map((s) => s.sectionKey);
    // First window targets sections 1-5, and should include some trailing context
    expect(firstWindowKeys.length).toBeGreaterThan(5);
    // The extra sections should come after the targets (trailing context)
    const lastKey = firstWindowKeys[firstWindowKeys.length - 1];
    expect(["section-6", "section-7", "section-8"]).toContain(lastKey);
  });

  test("context overlap: middle windows have both leading and trailing context", () => {
    const sections = makeSections(15);
    const windows = computeWindows(sections, 8, 5);

    const middleWindowKeys = windows[1].sections.map((s) => s.sectionKey);
    // Middle window targets sections 6-10
    // Should include leading context (before section-6) and trailing context (after section-10)
    expect(middleWindowKeys.length).toBeGreaterThan(5);
    // Should include at least one section before section-6
    expect(middleWindowKeys[0]).not.toBe("section-6");
    // Should include at least one section after section-10
    expect(middleWindowKeys[middleWindowKeys.length - 1]).not.toBe(
      "section-10"
    );
  });

  test("context overlap: last window includes leading context", () => {
    const sections = makeSections(15);
    const windows = computeWindows(sections, 8, 5);

    const lastWindowKeys = windows[2].sections.map((s) => s.sectionKey);
    // Last window targets sections 11-15
    // Should include leading context (before section-11)
    expect(lastWindowKeys.length).toBeGreaterThan(5);
    expect(lastWindowKeys[0]).not.toBe("section-11");
  });

  test("every section is a target in exactly one window (no double-processing, no missed sections) — 20 sections", () => {
    const sections = makeSections(20);
    const windows = computeWindows(sections, 8, 5);

    const allTargetKeys = windows.flatMap((w) => w.targetSectionKeys);
    const allSectionKeys = sections.map((s) => s.sectionKey);

    expect(allTargetKeys.sort()).toEqual(allSectionKeys.sort());
    expect(new Set(allTargetKeys).size).toBe(allTargetKeys.length);
  });

  test("every section is a target in exactly one window — 6 sections", () => {
    const sections = makeSections(6);
    const windows = computeWindows(sections, 8, 5);

    const allTargetKeys = windows.flatMap((w) => w.targetSectionKeys);
    const allSectionKeys = sections.map((s) => s.sectionKey);

    expect(allTargetKeys.sort()).toEqual(allSectionKeys.sort());
    expect(new Set(allTargetKeys).size).toBe(allTargetKeys.length);
  });

  test("all target keys reference sections actually in the window", () => {
    const sections = makeSections(15);
    const windows = computeWindows(sections, 8, 5);

    for (const window of windows) {
      const windowKeys = new Set(window.sections.map((s) => s.sectionKey));
      for (const targetKey of window.targetSectionKeys) {
        expect(windowKeys.has(targetKey)).toBe(true);
      }
    }
  });

  test("window sections are contiguous and ordered", () => {
    const sections = makeSections(15);
    const windows = computeWindows(sections, 8, 5);

    for (const window of windows) {
      // Check ordering
      for (let i = 1; i < window.sections.length; i++) {
        expect(window.sections[i].order).toBeGreaterThan(
          window.sections[i - 1].order
        );
      }
    }
  });

  test("window size does not exceed windowSize parameter", () => {
    const sections = makeSections(15);
    const windows = computeWindows(sections, 8, 5);

    for (const window of windows) {
      expect(window.sections.length).toBeLessThanOrEqual(8);
    }
  });
});
