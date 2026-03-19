import { describe, it, expect } from "vitest";
import { splitTextAtBoundaries, indexOfNormalized } from "./split-text";
import type { SectionBoundary } from "../../src/lib/ai/types";

function boundary(
  sectionKey: string,
  startMarker: string,
  title?: string,
  description?: string
): SectionBoundary {
  return {
    sectionKey,
    title: title ?? sectionKey,
    description: description ?? `Description for ${sectionKey}`,
    startMarker,
  };
}

describe("splitTextAtBoundaries", () => {
  it("splits text into 3 sections with correct content and order", () => {
    const rawText = [
      "The dawn of philosophy began in ancient Greece.",
      "Thinkers questioned the nature of reality and existence.",
      "",
      "Socrates introduced the method of dialectical questioning.",
      "He believed that truth could be discovered through dialogue.",
      "",
      "Plato built upon his teacher's foundations with the Theory of Forms.",
      "He argued that the material world is a shadow of a higher reality.",
    ].join("\n");

    const boundaries: SectionBoundary[] = [
      boundary("dawn", "The dawn of philosophy began in ancient Greece."),
      boundary("socrates", "Socrates introduced the method of dialectical questioning."),
      boundary("plato", "Plato built upon his teacher's foundations with the Theory of Forms."),
    ];

    const result = splitTextAtBoundaries(rawText, boundaries);

    expect(result).toHaveLength(3);

    expect(result[0].sectionKey).toBe("dawn");
    expect(result[0].order).toBe(0);
    expect(result[0].content).toContain("The dawn of philosophy");
    expect(result[0].content).toContain("nature of reality and existence.");
    expect(result[0].content).not.toContain("Socrates introduced");

    expect(result[1].sectionKey).toBe("socrates");
    expect(result[1].order).toBe(1);
    expect(result[1].content).toContain("Socrates introduced");
    expect(result[1].content).toContain("discovered through dialogue.");
    expect(result[1].content).not.toContain("Plato built");

    expect(result[2].sectionKey).toBe("plato");
    expect(result[2].order).toBe(2);
    expect(result[2].content).toContain("Plato built upon");
    expect(result[2].content).toContain("shadow of a higher reality.");
  });

  it("returns the full text as a single section", () => {
    const rawText = "All of philosophy is but a footnote to Plato.";
    const boundaries: SectionBoundary[] = [
      boundary("whole", "All of philosophy is but a footnote to Plato."),
    ];

    const result = splitTextAtBoundaries(rawText, boundaries);

    expect(result).toHaveLength(1);
    expect(result[0].sectionKey).toBe("whole");
    expect(result[0].content).toBe("All of philosophy is but a footnote to Plato.");
    expect(result[0].order).toBe(0);
  });

  it("validates all text is covered (no gaps)", () => {
    const rawText = [
      "Section one content here.",
      "",
      "Section two content here.",
    ].join("\n");

    const boundaries: SectionBoundary[] = [
      boundary("one", "Section one content here."),
      boundary("two", "Section two content here."),
    ];

    const result = splitTextAtBoundaries(rawText, boundaries);

    // Combine all section contents (with a newline separator matching the gap)
    // The two sections together should cover the full text
    expect(result[0].content).toBe("Section one content here.");
    expect(result[1].content).toBe("Section two content here.");
  });

  it("handles boundaries with varying amounts of whitespace", () => {
    const rawText = [
      "First section starts here.",
      "More of the first section.",
      "",
      "",
      "   Second section starts here.",
      "More of the second section.",
    ].join("\n");

    const boundaries: SectionBoundary[] = [
      boundary("first", "First section starts here."),
      boundary("second", "Second section starts here."),
    ];

    const result = splitTextAtBoundaries(rawText, boundaries);

    expect(result).toHaveLength(2);
    expect(result[0].content).toContain("First section starts here.");
    expect(result[0].content).toContain("More of the first section.");
    expect(result[1].content).toContain("Second section starts here.");
    expect(result[1].content).toContain("More of the second section.");
  });

  it("throws if a startMarker is not found in the text", () => {
    const rawText = "Some text that does not contain the marker.";
    const boundaries: SectionBoundary[] = [
      boundary("missing", "This marker does not exist in the text"),
    ];

    expect(() => splitTextAtBoundaries(rawText, boundaries)).toThrow(
      /startMarker not found.*missing/i
    );
  });

  it("throws if startMarkers are found in wrong order", () => {
    // When boundaries are listed in an order that doesn't match the text,
    // sequential searching means the second marker won't be found after the
    // first marker's position — so this manifests as a "not found" error.
    const rawText = [
      "Second section appears first in text.",
      "First section appears second in text.",
    ].join("\n");

    const boundaries: SectionBoundary[] = [
      boundary("first", "First section appears second in text."),
      boundary("second", "Second section appears first in text."),
    ];

    expect(() => splitTextAtBoundaries(rawText, boundaries)).toThrow(
      /startMarker not found.*second/i
    );
  });

  it("handles the first section where startMarker matches the beginning of text", () => {
    const rawText = "In the beginning was the Word.\nAnd the Word was with God.";
    const boundaries: SectionBoundary[] = [
      boundary("beginning", "In the beginning was the Word."),
    ];

    const result = splitTextAtBoundaries(rawText, boundaries);

    expect(result).toHaveLength(1);
    expect(result[0].content).toBe("In the beginning was the Word.\nAnd the Word was with God.");
    expect(result[0].order).toBe(0);
  });

  it("trims whitespace from section content", () => {
    const rawText = [
      "  First section with leading space.  ",
      "",
      "",
      "  Second section with leading space.  ",
    ].join("\n");

    const boundaries: SectionBoundary[] = [
      boundary("first", "First section with leading space."),
      boundary("second", "Second section with leading space."),
    ];

    const result = splitTextAtBoundaries(rawText, boundaries);

    // Content should be trimmed
    expect(result[0].content).not.toMatch(/^\s/);
    expect(result[0].content).not.toMatch(/\s$/);
    expect(result[1].content).not.toMatch(/^\s/);
    expect(result[1].content).not.toMatch(/\s$/);
  });

  it("preserves paragraph breaks within sections", () => {
    const rawText = [
      "First paragraph of the section.",
      "",
      "Second paragraph of the section.",
      "",
      "Third paragraph of the section.",
    ].join("\n");

    const boundaries: SectionBoundary[] = [
      boundary("all", "First paragraph of the section."),
    ];

    const result = splitTextAtBoundaries(rawText, boundaries);

    expect(result[0].content).toBe(
      "First paragraph of the section.\n\nSecond paragraph of the section.\n\nThird paragraph of the section."
    );
  });

  it("handles duplicate phrases using sequential matching", () => {
    const rawText = [
      "The concept of being is fundamental to philosophy.",
      "Many thinkers have explored this idea over centuries.",
      "",
      "The concept of being is fundamental to philosophy.",
      "But Heidegger gave it a radical new interpretation.",
    ].join("\n");

    const boundaries: SectionBoundary[] = [
      boundary("first", "The concept of being is fundamental to philosophy."),
      boundary("second", "The concept of being is fundamental to philosophy."),
    ];

    const result = splitTextAtBoundaries(rawText, boundaries);

    expect(result).toHaveLength(2);
    expect(result[0].content).toContain("Many thinkers have explored");
    expect(result[0].content).not.toContain("Heidegger");
    expect(result[1].content).toContain("Heidegger");
  });

  it("matches markers with normalized whitespace (newlines/indentation)", () => {
    const rawText = [
      "But now let us notice what is the strangest thing about",
      "      the will,—this affair so extremely complex, for which the people",
      "      have only one name.",
      "",
      "Another section starts here.",
    ].join("\n");

    const boundaries: SectionBoundary[] = [
      boundary("will", "But now let us notice what is the strangest thing about the will,—this affair so extremely complex, for which the people have only one name."),
      boundary("another", "Another section starts here."),
    ];

    const result = splitTextAtBoundaries(rawText, boundaries);

    expect(result).toHaveLength(2);
    expect(result[0].sectionKey).toBe("will");
    expect(result[0].content).toContain("strangest thing about");
    expect(result[1].sectionKey).toBe("another");
  });

  it("copies title and description from boundaries to sections", () => {
    const rawText = "Some philosophy text here.";
    const boundaries: SectionBoundary[] = [
      boundary("intro", "Some philosophy text here.", "Introduction", "An overview of the chapter"),
    ];

    const result = splitTextAtBoundaries(rawText, boundaries);

    expect(result[0].title).toBe("Introduction");
    expect(result[0].description).toBe("An overview of the chapter");
    expect(result[0].sectionKey).toBe("intro");
  });
});
