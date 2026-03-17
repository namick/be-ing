import { describe, test, expect } from "vitest";
import {
  splitIntoSections,
  identifyTerms,
  generateDefinitions,
  suggestVideoMatches,
} from "./aiProviders/mock";

describe("mock AI provider functions", () => {
  describe("splitIntoSections", () => {
    test("splits text on double newlines", () => {
      const rawText =
        "First paragraph here.\n\nSecond paragraph here.\n\nThird paragraph.";
      const sections = splitIntoSections(rawText);

      expect(sections).toHaveLength(3);
      expect(sections[0].markdownContent).toBe("First paragraph here.");
      expect(sections[1].markdownContent).toBe("Second paragraph here.");
      expect(sections[2].markdownContent).toBe("Third paragraph.");
    });

    test("generates section keys from first words", () => {
      const rawText = "Eudaimonia is the highest good.\n\nLogos and reason.";
      const sections = splitIntoSections(rawText);

      expect(sections[0].sectionKey).toBe("eudaimonia-is-the");
      expect(sections[1].sectionKey).toBe("logos-and-reason");
    });

    test("assigns sequential titles", () => {
      const rawText = "First.\n\nSecond.\n\nThird.";
      const sections = splitIntoSections(rawText);

      expect(sections[0].title).toBe("Section 1");
      expect(sections[1].title).toBe("Section 2");
      expect(sections[2].title).toBe("Section 3");
    });

    test("returns empty array for empty text", () => {
      expect(splitIntoSections("")).toHaveLength(0);
      expect(splitIntoSections("   ")).toHaveLength(0);
    });

    test("treats single paragraph as one section", () => {
      const sections = splitIntoSections("Just one paragraph here.");
      expect(sections).toHaveLength(1);
      expect(sections[0].markdownContent).toBe("Just one paragraph here.");
    });

    test("truncates description at 100 characters", () => {
      const longText = "A".repeat(200);
      const sections = splitIntoSections(longText);

      expect(sections[0].description.length).toBeLessThanOrEqual(103); // 100 + "..."
      expect(sections[0].description).toMatch(/\.\.\.$/);
    });

    test("handles multiple blank lines between paragraphs", () => {
      const rawText = "First.\n\n\n\nSecond.\n\n\n\n\nThird.";
      const sections = splitIntoSections(rawText);

      expect(sections).toHaveLength(3);
    });
  });

  describe("identifyTerms", () => {
    test("finds capitalized words with 4+ characters", () => {
      const sections = splitIntoSections(
        "Eudaimonia is the highest good.\n\nLogos is reason and order.",
      );
      const terms = identifyTerms(sections);

      const termNames = terms.map((t) => t.term);
      expect(termNames).toContain("Eudaimonia");
      expect(termNames).toContain("Logos");
    });

    test("deduplicates terms across sections", () => {
      const sections = splitIntoSections(
        "Eudaimonia is good.\n\nEudaimonia is great.",
      );
      const terms = identifyTerms(sections);

      const eudaimoniaTerms = terms.filter((t) => t.term === "Eudaimonia");
      expect(eudaimoniaTerms).toHaveLength(1);
    });

    test("generates slugs from terms", () => {
      const sections = splitIntoSections("Eudaimonia is the highest good.");
      const terms = identifyTerms(sections);

      const eudaimonia = terms.find((t) => t.term === "Eudaimonia");
      expect(eudaimonia?.slug).toBe("eudaimonia");
    });

    test("associates terms with their section", () => {
      const sections = splitIntoSections(
        "Eudaimonia is good.\n\nLogos is reason.",
      );
      const terms = identifyTerms(sections);

      const eudaimonia = terms.find((t) => t.term === "Eudaimonia");
      expect(eudaimonia?.sectionKey).toBe(sections[0].sectionKey);

      const logos = terms.find((t) => t.term === "Logos");
      expect(logos?.sectionKey).toBe(sections[1].sectionKey);
    });

    test("ignores short capitalized words (fewer than 4 chars)", () => {
      const sections = splitIntoSections("The Art of War.");
      const terms = identifyTerms(sections);

      const termNames = terms.map((t) => t.term);
      expect(termNames).not.toContain("The");
      expect(termNames).not.toContain("Art");
      expect(termNames).not.toContain("War");
    });

    test("returns empty array when no terms found", () => {
      const sections = splitIntoSections("all lowercase text here.");
      const terms = identifyTerms(sections);

      expect(terms).toHaveLength(0);
    });
  });

  describe("generateDefinitions", () => {
    test("creates a definition for each term", () => {
      const sections = splitIntoSections(
        "Eudaimonia is the highest good.\n\nLogos is reason.",
      );
      const terms = identifyTerms(sections);
      const definitions = generateDefinitions(terms);

      expect(definitions).toHaveLength(terms.length);
    });

    test("generates description text", () => {
      const sections = splitIntoSections("Eudaimonia is good.");
      const terms = identifyTerms(sections);
      const definitions = generateDefinitions(terms);

      const def = definitions.find((d) => d.term === "Eudaimonia");
      expect(def?.description).toBe("Definition of Eudaimonia.");
    });

    test("sets type to text", () => {
      const sections = splitIntoSections("Eudaimonia is good.");
      const terms = identifyTerms(sections);
      const definitions = generateDefinitions(terms);

      expect(definitions[0].type).toBe("text");
    });

    test("creates exactly one occurrence per definition", () => {
      const sections = splitIntoSections(
        "Eudaimonia is good.\n\nLogos is reason.",
      );
      const terms = identifyTerms(sections);
      const definitions = generateDefinitions(terms);

      for (const def of definitions) {
        expect(def.occurrences).toHaveLength(1);
      }
    });

    test("generates anchor IDs from slugs", () => {
      const sections = splitIntoSections("Eudaimonia is good.");
      const terms = identifyTerms(sections);
      const definitions = generateDefinitions(terms);

      const def = definitions.find((d) => d.term === "Eudaimonia");
      expect(def?.occurrences[0].anchorId).toBe("def-eudaimonia");
    });
  });

  describe("suggestVideoMatches", () => {
    test("returns empty array when no videos available", () => {
      const sections = splitIntoSections("Some text.\n\nMore text.");
      const matches = suggestVideoMatches(sections, []);

      expect(matches).toHaveLength(0);
    });

    test("returns one match per section", () => {
      const sections = splitIntoSections("First.\n\nSecond.\n\nThird.");
      const videos = [
        { id: "v1", title: "Video 1", tags: ["tag1"] },
        { id: "v2", title: "Video 2", tags: ["tag2"] },
      ];
      const matches = suggestVideoMatches(sections, videos);

      expect(matches).toHaveLength(3);
    });

    test("cycles through videos when more sections than videos", () => {
      const sections = splitIntoSections("A.\n\nB.\n\nC.\n\nD.");
      const videos = [
        { id: "v1", title: "Video 1", tags: [] },
        { id: "v2", title: "Video 2", tags: [] },
      ];
      const matches = suggestVideoMatches(sections, videos);

      expect(matches[0].videoId).toBe("v1");
      expect(matches[1].videoId).toBe("v2");
      expect(matches[2].videoId).toBe("v1"); // cycles back
      expect(matches[3].videoId).toBe("v2");
    });

    test("assigns confidence of 0.8", () => {
      const sections = splitIntoSections("Text here.");
      const videos = [{ id: "v1", title: "Video 1", tags: [] }];
      const matches = suggestVideoMatches(sections, videos);

      expect(matches[0].confidence).toBe(0.8);
    });

    test("maps section keys correctly", () => {
      const sections = splitIntoSections("First paragraph.\n\nSecond paragraph.");
      const videos = [{ id: "v1", title: "Video 1", tags: [] }];
      const matches = suggestVideoMatches(sections, videos);

      expect(matches[0].sectionKey).toBe(sections[0].sectionKey);
      expect(matches[1].sectionKey).toBe(sections[1].sectionKey);
    });
  });
});
