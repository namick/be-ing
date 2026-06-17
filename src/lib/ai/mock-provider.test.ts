import { describe, test, expect } from "vitest";
import { MockAIProvider } from "./mock-provider";
import type { SectionContent } from "./types";

const provider = new MockAIProvider();

describe("splitIntoSections", () => {
  test("splits text on double newlines and returns SectionBoundary[] with startMarker", async () => {
    const rawText =
      "First paragraph about Eudaimonia.\n\nSecond paragraph about Logos.\n\nThird paragraph about Virtue.";

    const sections = await provider.splitIntoSections(rawText, {
      title: "Test Book",
      author: "Test Author",
    });

    expect(sections).toHaveLength(3);
    expect(sections[0]).toEqual({
      sectionKey: "first-paragraph-about",
      title: "Section 1",
      description: "First paragraph about Eudaimonia.",
      startMarker: "First paragraph about Eudaimonia.",
    });
    expect(sections[1].sectionKey).toBe("second-paragraph-about");
    expect(sections[1].startMarker).toBe("Second paragraph about Logos.");
    expect(sections[2].sectionKey).toBe("third-paragraph-about");
  });

  test("startMarker is first 10 words when paragraph is long", async () => {
    const longParagraph =
      "One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen.";
    const sections = await provider.splitIntoSections(longParagraph, {
      title: "Test",
      author: "Author",
    });

    expect(sections).toHaveLength(1);
    expect(sections[0].startMarker).toBe(
      "One two three four five six seven eight nine ten",
    );
  });

  test("handles single paragraph", async () => {
    const rawText = "Just one paragraph here.";
    const sections = await provider.splitIntoSections(rawText, {
      title: "Test",
      author: "Author",
    });

    expect(sections).toHaveLength(1);
    expect(sections[0].sectionKey).toBe("just-one-paragraph");
    expect(sections[0].startMarker).toBe("Just one paragraph here.");
  });

  test("handles empty string", async () => {
    const sections = await provider.splitIntoSections("", {
      title: "Test",
      author: "Author",
    });
    expect(sections).toHaveLength(0);
  });

  test("bookContext is accepted but does not affect mock behavior", async () => {
    const rawText = "Some paragraph content.";
    const sectionsA = await provider.splitIntoSections(rawText, {
      title: "Book A",
      author: "Author A",
      structureType: "chapters",
    });
    const sectionsB = await provider.splitIntoSections(rawText, {
      title: "Book B",
      author: "Author B",
    });

    expect(sectionsA).toEqual(sectionsB);
  });

  test("description truncates long paragraphs to 100 chars with ellipsis", async () => {
    const longParagraph = "A".repeat(150);
    const sections = await provider.splitIntoSections(longParagraph, {
      title: "Test",
      author: "Author",
    });

    expect(sections[0].description).toBe("A".repeat(100) + "...");
  });
});

describe("annotateAndDefine", () => {
  const makeSections = (texts: string[]): SectionContent[] =>
    texts.map((content, i) => ({
      sectionKey: `section-${i + 1}`,
      title: `Section ${i + 1}`,
      description: content.slice(0, 100),
      content,
      order: i,
    }));

  test("finds capitalized words in target sections only, not context sections", async () => {
    const sections = makeSections([
      "Context section mentions Aristotle and Plato.",
      "Target section mentions Eudaimonia and Virtue.",
    ]);

    const result = await provider.annotateAndDefine(
      sections,
      ["section-2"], // only target the second section
      "Test Author",
    );

    const termNames = result.terms.map((t) => t.term);
    expect(termNames).toContain("Eudaimonia");
    expect(termNames).toContain("Virtue");
    // Context-only terms should NOT appear
    expect(termNames).not.toContain("Aristotle");
    expect(termNames).not.toContain("Plato");
  });

  test("returns terms, definitions, and annotatedSections", async () => {
    const sections = makeSections([
      "The concept of Eudaimonia is central to Ethics.",
    ]);

    const result = await provider.annotateAndDefine(
      sections,
      ["section-1"],
      "Test Author",
    );

    expect(result.terms.length).toBeGreaterThan(0);
    expect(result.definitions.length).toBeGreaterThan(0);
    expect(result.annotatedSections.length).toBe(1);
    expect(result.annotatedSections[0].sectionKey).toBe("section-1");
  });

  test("annotatedSections only includes target sections", async () => {
    const sections = makeSections([
      "Context mentions Aristotle.",
      "Target mentions Eudaimonia.",
      "Another context mentions Logos.",
    ]);

    const result = await provider.annotateAndDefine(
      sections,
      ["section-2"],
      "Test Author",
    );

    expect(result.annotatedSections).toHaveLength(1);
    expect(result.annotatedSections[0].sectionKey).toBe("section-2");
  });

  test("annotatedSections have [term](#def-slug) links added", async () => {
    const sections = makeSections([
      "The concept of Eudaimonia is central.",
    ]);

    const result = await provider.annotateAndDefine(
      sections,
      ["section-1"],
      "Test Author",
    );

    const annotated = result.annotatedSections[0].markdownContent;
    expect(annotated).toContain("[Eudaimonia](#def-eudaimonia)");
  });

  test("generates proper anchor IDs (def-slug, def-slug-2, etc.)", async () => {
    const sections = makeSections([
      "Eudaimonia is the highest good.",
      "Eudaimonia appears again here.",
    ]);

    const result = await provider.annotateAndDefine(
      sections,
      ["section-1", "section-2"],
      "Test Author",
    );

    const eudDef = result.definitions.find((d) => d.term === "Eudaimonia");
    expect(eudDef).toBeDefined();
    expect(eudDef!.occurrences).toHaveLength(2);
    expect(eudDef!.occurrences[0].anchorId).toBe("def-eudaimonia");
    expect(eudDef!.occurrences[1].anchorId).toBe("def-eudaimonia-2");
  });

  test("existingDefinitions are accepted without error", async () => {
    const sections = makeSections([
      "The concept of Eudaimonia is central.",
    ]);

    const result = await provider.annotateAndDefine(
      sections,
      ["section-1"],
      "Test Author",
      "book-123",
      [{ slug: "eudaimonia", term: "Eudaimonia", description: "Existing def" }],
    );

    // Mock ignores existingDefinitions but should not throw
    expect(result.terms.length).toBeGreaterThan(0);
  });

  test("collects occurrences across multiple target sections into one term", async () => {
    const sections = makeSections([
      "Eudaimonia is important.",
      "Eudaimonia appears again here.",
    ]);

    const result = await provider.annotateAndDefine(
      sections,
      ["section-1", "section-2"],
      "Test Author",
    );

    const eudTerms = result.terms.filter((t) => t.term === "Eudaimonia");
    expect(eudTerms).toHaveLength(1);
    expect(eudTerms[0].occurrences).toHaveLength(2);
    expect(eudTerms[0].occurrences[0].sectionKey).toBe("section-1");
    expect(eudTerms[0].occurrences[1].sectionKey).toBe("section-2");
  });

  test("links every occurrence of each term per section with sequential anchors", async () => {
    const sections = makeSections([
      "Eudaimonia is great. Eudaimonia is the best.",
    ]);

    const result = await provider.annotateAndDefine(
      sections,
      ["section-1"],
      "Test Author",
    );

    const annotated = result.annotatedSections[0].markdownContent;
    // Both occurrences should be linked, each to its own anchor
    expect(annotated).toBe(
      "[Eudaimonia](#def-eudaimonia) is great. [Eudaimonia](#def-eudaimonia-2) is the best.",
    );
  });
});

describe("annotateAndDefineBatched", () => {
  const makeSections = (texts: string[]): SectionContent[] =>
    texts.map((content, i) => ({
      sectionKey: `section-${i + 1}`,
      title: `Section ${i + 1}`,
      description: content.slice(0, 100),
      content,
      order: i,
    }));

  test("processes every section in the batch (no context sections)", async () => {
    const sections = makeSections([
      "First section mentions Aristotle.",
      "Second section mentions Eudaimonia.",
      "Third section mentions Logos.",
    ]);

    const result = await provider.annotateAndDefineBatched(
      sections,
      "Test Author",
    );

    const termNames = result.terms.map((t) => t.term);
    expect(termNames).toContain("Aristotle");
    expect(termNames).toContain("Eudaimonia");
    expect(termNames).toContain("Logos");

    expect(result.annotatedSections).toHaveLength(3);
    expect(result.annotatedSections.map((a) => a.sectionKey)).toEqual([
      "section-1",
      "section-2",
      "section-3",
    ]);
  });

  test("inserts [term](#def-slug) links via annotateLinks", async () => {
    const sections = makeSections([
      "The concept of Eudaimonia is central.",
    ]);

    const result = await provider.annotateAndDefineBatched(
      sections,
      "Test Author",
    );

    const annotated = result.annotatedSections[0].markdownContent;
    expect(annotated).toContain("[Eudaimonia](#def-eudaimonia)");
  });

  test("assigns sequential anchor IDs across sections (def-slug, def-slug-2)", async () => {
    const sections = makeSections([
      "Eudaimonia is the highest good.",
      "Eudaimonia appears again here.",
    ]);

    const result = await provider.annotateAndDefineBatched(
      sections,
      "Test Author",
    );

    const eudDef = result.definitions.find((d) => d.term === "Eudaimonia");
    expect(eudDef).toBeDefined();
    expect(eudDef!.occurrences).toHaveLength(2);
    expect(eudDef!.occurrences[0].anchorId).toBe("def-eudaimonia");
    expect(eudDef!.occurrences[1].anchorId).toBe("def-eudaimonia-2");
  });

  test("continues anchor numbering across batches via a shared slugCounts map", async () => {
    const slugCounts = new Map<string, number>();

    const batch1 = await provider.annotateAndDefineBatched(
      makeSections(["Eudaimonia is the highest good."]),
      "Test Author",
      slugCounts,
    );
    const batch2 = await provider.annotateAndDefineBatched(
      makeSections(["Eudaimonia returns in a later batch."]),
      "Test Author",
      slugCounts,
    );

    const occ1 = batch1.definitions.find((d) => d.slug === "eudaimonia")!.occurrences;
    const occ2 = batch2.definitions.find((d) => d.slug === "eudaimonia")!.occurrences;
    expect(occ1[0].anchorId).toBe("def-eudaimonia");
    // Second batch keeps climbing instead of restarting at def-eudaimonia.
    expect(occ2[0].anchorId).toBe("def-eudaimonia-2");
    expect(batch2.annotatedSections[0].markdownContent).toContain(
      "[Eudaimonia](#def-eudaimonia-2)",
    );
  });
});

describe("suggestVideoMatches", () => {
  test("returns matches cycling through video styles", async () => {
    const sections = [
      { sectionKey: "sec-1", title: "Section 1", description: "First section" },
      { sectionKey: "sec-2", title: "Section 2", description: "Second section" },
      { sectionKey: "sec-3", title: "Section 3", description: "Third section" },
    ];

    const videoStyles = [
      { style: "ground-of-being", category: "metaphysics" },
      { style: "dialectic-method", category: "epistemology" },
    ];

    const matches = await provider.suggestVideoMatches(sections, videoStyles);

    expect(matches).toHaveLength(3);
    expect(matches[0].videoStyle).toBe("metaphysics/ground-of-being");
    expect(matches[0].sectionKey).toBe("sec-1");
    expect(matches[1].videoStyle).toBe("epistemology/dialectic-method");
    expect(matches[1].sectionKey).toBe("sec-2");
    expect(matches[2].videoStyle).toBe("metaphysics/ground-of-being"); // cycles back
    expect(matches[2].sectionKey).toBe("sec-3");
    expect(matches[0].confidence).toBe(0.8);
    expect(matches[0].reasoning).toBe("Mock match based on index position.");
  });

  test("returns empty array for empty video styles", async () => {
    const sections = [
      { sectionKey: "sec-1", title: "Section 1", description: "Content" },
    ];

    const matches = await provider.suggestVideoMatches(sections, []);
    expect(matches).toHaveLength(0);
  });
});
