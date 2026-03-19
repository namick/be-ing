import { describe, test, expect } from "vitest";
import {
  splitIntoSections,
  splitTextAtBoundaries,
  annotateAndDefine,
  suggestVideoMatches,
} from "./aiProviders/mock";

describe("mock AI provider functions", () => {
  describe("splitIntoSections", () => {
    test("splits text on double newlines and returns boundaries", () => {
      const rawText =
        "First paragraph here.\n\nSecond paragraph here.\n\nThird paragraph.";
      const boundaries = splitIntoSections(rawText);

      expect(boundaries).toHaveLength(3);
      expect(boundaries[0].startMarker).toBeTruthy();
      expect(boundaries[1].startMarker).toBeTruthy();
      expect(boundaries[2].startMarker).toBeTruthy();
    });

    test("generates section keys from first words", () => {
      const rawText = "Eudaimonia is the highest good.\n\nLogos and reason.";
      const boundaries = splitIntoSections(rawText);

      expect(boundaries[0].sectionKey).toBe("eudaimonia-is-the");
      expect(boundaries[1].sectionKey).toBe("logos-and-reason");
    });

    test("assigns sequential titles", () => {
      const rawText = "First.\n\nSecond.\n\nThird.";
      const boundaries = splitIntoSections(rawText);

      expect(boundaries[0].title).toBe("Section 1");
      expect(boundaries[1].title).toBe("Section 2");
      expect(boundaries[2].title).toBe("Section 3");
    });

    test("returns empty array for empty text", () => {
      expect(splitIntoSections("")).toHaveLength(0);
      expect(splitIntoSections("   ")).toHaveLength(0);
    });

    test("treats single paragraph as one boundary", () => {
      const boundaries = splitIntoSections("Just one paragraph here.");
      expect(boundaries).toHaveLength(1);
      expect(boundaries[0].startMarker).toBeTruthy();
    });

    test("truncates description at 100 characters", () => {
      const longText = "A".repeat(200);
      const boundaries = splitIntoSections(longText);

      expect(boundaries[0].description.length).toBeLessThanOrEqual(103); // 100 + "..."
      expect(boundaries[0].description).toMatch(/\.\.\.$/);
    });

    test("handles multiple blank lines between paragraphs", () => {
      const rawText = "First.\n\n\n\nSecond.\n\n\n\n\nThird.";
      const boundaries = splitIntoSections(rawText);

      expect(boundaries).toHaveLength(3);
    });
  });

  describe("splitTextAtBoundaries", () => {
    test("splits text into content sections", () => {
      const rawText = "First paragraph here.\n\nSecond paragraph here.\n\nThird paragraph.";
      const boundaries = splitIntoSections(rawText);
      const sections = splitTextAtBoundaries(rawText, boundaries);

      expect(sections).toHaveLength(3);
      expect(sections[0].content).toBe("First paragraph here.");
      expect(sections[1].content).toBe("Second paragraph here.");
      expect(sections[2].content).toBe("Third paragraph.");
    });

    test("assigns sequential order", () => {
      const rawText = "First.\n\nSecond.\n\nThird.";
      const boundaries = splitIntoSections(rawText);
      const sections = splitTextAtBoundaries(rawText, boundaries);

      expect(sections[0].order).toBe(0);
      expect(sections[1].order).toBe(1);
      expect(sections[2].order).toBe(2);
    });
  });

  describe("annotateAndDefine", () => {
    test("finds capitalized words with 4+ characters in targets", () => {
      const rawText = "Eudaimonia is the highest good.\n\nLogos is reason and order.";
      const boundaries = splitIntoSections(rawText);
      const sections = splitTextAtBoundaries(rawText, boundaries);
      const allKeys = sections.map((s) => s.sectionKey);

      const result = annotateAndDefine(sections, allKeys);

      const termNames = result.terms.map((t) => t.term);
      expect(termNames).toContain("Eudaimonia");
      expect(termNames).toContain("Logos");
    });

    test("deduplicates terms across sections", () => {
      const rawText = "Eudaimonia is good.\n\nEudaimonia is great.";
      const boundaries = splitIntoSections(rawText);
      const sections = splitTextAtBoundaries(rawText, boundaries);
      const allKeys = sections.map((s) => s.sectionKey);

      const result = annotateAndDefine(sections, allKeys);

      const eudaimoniaTerms = result.terms.filter((t) => t.term === "Eudaimonia");
      expect(eudaimoniaTerms).toHaveLength(1);
      expect(eudaimoniaTerms[0].occurrences).toHaveLength(2);
    });

    test("generates definitions with slugs and anchor IDs", () => {
      const rawText = "Eudaimonia is the highest good.";
      const boundaries = splitIntoSections(rawText);
      const sections = splitTextAtBoundaries(rawText, boundaries);
      const allKeys = sections.map((s) => s.sectionKey);

      const result = annotateAndDefine(sections, allKeys);

      const def = result.definitions.find((d) => d.term === "Eudaimonia");
      expect(def).toBeDefined();
      expect(def!.slug).toBe("eudaimonia");
      expect(def!.description).toBe("Definition of Eudaimonia.");
      expect(def!.type).toBe("text");
      expect(def!.occurrences[0].anchorId).toBe("def-eudaimonia");
    });

    test("only processes target sections", () => {
      const rawText = "Eudaimonia is good.\n\nLogos is reason.";
      const boundaries = splitIntoSections(rawText);
      const sections = splitTextAtBoundaries(rawText, boundaries);
      // Only target the first section
      const result = annotateAndDefine(sections, [sections[0].sectionKey]);

      // Should only find terms from first section
      const termNames = result.terms.map((t) => t.term);
      expect(termNames).toContain("Eudaimonia");
      expect(termNames).not.toContain("Logos");

      // annotatedSections should only include the target
      expect(result.annotatedSections).toHaveLength(1);
      expect(result.annotatedSections[0].sectionKey).toBe(sections[0].sectionKey);
    });

    test("returns annotated sections with definition links", () => {
      const rawText = "Eudaimonia is the highest good.";
      const boundaries = splitIntoSections(rawText);
      const sections = splitTextAtBoundaries(rawText, boundaries);
      const allKeys = sections.map((s) => s.sectionKey);

      const result = annotateAndDefine(sections, allKeys);

      expect(result.annotatedSections).toHaveLength(1);
      expect(result.annotatedSections[0].markdownContent).toContain("[Eudaimonia](#def-eudaimonia)");
    });

    test("ignores short capitalized words (fewer than 4 chars)", () => {
      const rawText = "The Art of War.";
      const boundaries = splitIntoSections(rawText);
      const sections = splitTextAtBoundaries(rawText, boundaries);
      const allKeys = sections.map((s) => s.sectionKey);

      const result = annotateAndDefine(sections, allKeys);

      const termNames = result.terms.map((t) => t.term);
      expect(termNames).not.toContain("The");
      expect(termNames).not.toContain("Art");
      expect(termNames).not.toContain("War");
    });

    test("returns empty arrays when no terms found", () => {
      const rawText = "all lowercase text here.";
      const boundaries = splitIntoSections(rawText);
      const sections = splitTextAtBoundaries(rawText, boundaries);
      const allKeys = sections.map((s) => s.sectionKey);

      const result = annotateAndDefine(sections, allKeys);

      expect(result.terms).toHaveLength(0);
      expect(result.definitions).toHaveLength(0);
    });
  });

  describe("suggestVideoMatches", () => {
    test("returns empty array when no styles available", () => {
      const sections = [
        { sectionKey: "s1", title: "Section 1", description: "Some text." },
        { sectionKey: "s2", title: "Section 2", description: "More text." },
      ];
      const matches = suggestVideoMatches(sections, []);

      expect(matches).toHaveLength(0);
    });

    test("returns one match per section", () => {
      const sections = [
        { sectionKey: "s1", title: "Section 1", description: "First." },
        { sectionKey: "s2", title: "Section 2", description: "Second." },
        { sectionKey: "s3", title: "Section 3", description: "Third." },
      ];
      const styles = [
        { style: "ground-of-being", category: "metaphysics" },
        { style: "dialectic-method", category: "epistemology" },
      ];
      const matches = suggestVideoMatches(sections, styles);

      expect(matches).toHaveLength(3);
    });

    test("cycles through styles when more sections than styles", () => {
      const sections = [
        { sectionKey: "s1", title: "A", description: "A." },
        { sectionKey: "s2", title: "B", description: "B." },
        { sectionKey: "s3", title: "C", description: "C." },
        { sectionKey: "s4", title: "D", description: "D." },
      ];
      const styles = [
        { style: "ground-of-being", category: "metaphysics" },
        { style: "dialectic-method", category: "epistemology" },
      ];
      const matches = suggestVideoMatches(sections, styles);

      expect(matches[0].videoStyle).toBe("metaphysics/ground-of-being");
      expect(matches[1].videoStyle).toBe("epistemology/dialectic-method");
      expect(matches[2].videoStyle).toBe("metaphysics/ground-of-being"); // cycles back
      expect(matches[3].videoStyle).toBe("epistemology/dialectic-method");
    });

    test("assigns confidence of 0.8", () => {
      const sections = [{ sectionKey: "s1", title: "Text", description: "here." }];
      const styles = [{ style: "ground-of-being", category: "metaphysics" }];
      const matches = suggestVideoMatches(sections, styles);

      expect(matches[0].confidence).toBe(0.8);
    });

    test("maps section keys correctly", () => {
      const sections = [
        { sectionKey: "first-paragraph", title: "First", description: "First." },
        { sectionKey: "second-paragraph", title: "Second", description: "Second." },
      ];
      const styles = [{ style: "ground-of-being", category: "metaphysics" }];
      const matches = suggestVideoMatches(sections, styles);

      expect(matches[0].sectionKey).toBe("first-paragraph");
      expect(matches[1].sectionKey).toBe("second-paragraph");
    });
  });
});
