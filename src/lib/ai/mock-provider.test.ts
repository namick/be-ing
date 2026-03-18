import { describe, test, expect } from "vitest";
import { MockAIProvider } from "./mock-provider";

const provider = new MockAIProvider();

describe("splitIntoSections", () => {
  test("splits text on double newlines and returns correct structure", async () => {
    const rawText =
      "First paragraph about Eudaimonia.\n\nSecond paragraph about Logos.\n\nThird paragraph about Virtue.";

    const sections = await provider.splitIntoSections(rawText);

    expect(sections).toHaveLength(3);
    expect(sections[0]).toEqual({
      sectionKey: "first-paragraph-about",
      title: "Section 1",
      description: "First paragraph about Eudaimonia.",
      markdownContent: "First paragraph about Eudaimonia.",
    });
    expect(sections[1].sectionKey).toBe("second-paragraph-about");
    expect(sections[2].sectionKey).toBe("third-paragraph-about");
  });

  test("handles single paragraph", async () => {
    const rawText = "Just one paragraph here.";
    const sections = await provider.splitIntoSections(rawText);

    expect(sections).toHaveLength(1);
    expect(sections[0].sectionKey).toBe("just-one-paragraph");
    expect(sections[0].markdownContent).toBe("Just one paragraph here.");
  });

  test("handles empty string", async () => {
    const sections = await provider.splitIntoSections("");
    expect(sections).toHaveLength(0);
  });
});

describe("identifyTerms", () => {
  test("finds capitalized words with 4+ characters", async () => {
    const sections = await provider.splitIntoSections(
      "The concept of Eudaimonia is central.\n\nLogos guides the Cosmos.",
    );

    const terms = await provider.identifyTerms(sections);

    const termNames = terms.map((t) => t.term);
    expect(termNames).toContain("Eudaimonia");
    expect(termNames).toContain("Logos");
    expect(termNames).toContain("Cosmos");
    // "The" has only 3 chars -> should not be included
    expect(termNames).not.toContain("The");
  });

  test("collects all occurrences across sections into one term", async () => {
    const sections = await provider.splitIntoSections(
      "Eudaimonia is important.\n\nEudaimonia appears again here.",
    );

    const terms = await provider.identifyTerms(sections);

    const eudaimoniaTerms = terms.filter((t) => t.term === "Eudaimonia");
    expect(eudaimoniaTerms).toHaveLength(1);
    expect(eudaimoniaTerms[0].occurrences).toHaveLength(2);
    expect(eudaimoniaTerms[0].occurrences[0].sectionKey).toBe(sections[0].sectionKey);
    expect(eudaimoniaTerms[0].occurrences[1].sectionKey).toBe(sections[1].sectionKey);
  });
});

describe("generateDefinitions", () => {
  test("returns one definition per term with occurrence", async () => {
    const sections = await provider.splitIntoSections(
      "Eudaimonia is the highest good.\n\nLogos is reason.",
    );
    const terms = await provider.identifyTerms(sections);
    const definitions = await provider.generateDefinitions(terms, sections, "Test Author");

    expect(definitions).toHaveLength(terms.length);

    const eudDef = definitions.find((d) => d.term === "Eudaimonia");
    expect(eudDef).toBeDefined();
    expect(eudDef!.slug).toBe("eudaimonia");
    expect(eudDef!.description).toBe("Definition of Eudaimonia.");
    expect(eudDef!.type).toBe("text");
    expect(eudDef!.occurrences).toHaveLength(1);
    expect(eudDef!.occurrences[0].anchorId).toBe("def-eudaimonia");
    expect(eudDef!.occurrences[0].inContext).toBe(
      "Eudaimonia appears in this context.",
    );
  });

  test("generates multiple occurrences with incrementing anchor IDs", async () => {
    const sections = await provider.splitIntoSections(
      "Eudaimonia is the highest good.\n\nEudaimonia appears again here.",
    );
    const terms = await provider.identifyTerms(sections);
    const definitions = await provider.generateDefinitions(terms, sections, "Test Author");

    const eudDef = definitions.find((d) => d.term === "Eudaimonia");
    expect(eudDef).toBeDefined();
    expect(eudDef!.occurrences).toHaveLength(2);
    expect(eudDef!.occurrences[0].anchorId).toBe("def-eudaimonia");
    expect(eudDef!.occurrences[1].anchorId).toBe("def-eudaimonia-2");
  });
});

describe("suggestVideoMatches", () => {
  test("returns matches cycling through video library", async () => {
    const sections = await provider.splitIntoSections(
      "Section one content.\n\nSection two content.\n\nSection three content.",
    );

    const videoLibrary = [
      { id: "v1", title: "Video 1", tags: ["philosophy"] },
      { id: "v2", title: "Video 2", tags: ["ethics"] },
    ];

    const matches = await provider.suggestVideoMatches(
      sections,
      videoLibrary,
    );

    expect(matches).toHaveLength(3);
    expect(matches[0].videoId).toBe("v1");
    expect(matches[1].videoId).toBe("v2");
    expect(matches[2].videoId).toBe("v1"); // cycles back
    expect(matches[0].confidence).toBe(0.8);
    expect(matches[0].reasoning).toBe("Mock match based on index position.");
  });

  test("returns empty array for empty video library", async () => {
    const sections = await provider.splitIntoSections("Some content here.");

    const matches = await provider.suggestVideoMatches(sections, []);
    expect(matches).toHaveLength(0);
  });
});
