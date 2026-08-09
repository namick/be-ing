import { describe, it, expect } from "vitest";
import { verifyLinks } from "./verify-links";

describe("verifyLinks", () => {
  it("returns valid when all links match definitions", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent:
          'The concept of [being](#def-being) is fundamental to philosophy.',
      },
    ];
    const definitions = [
      {
        term: "Being",
        slug: "being",
        occurrences: [
          { sectionKey: "s1", anchorId: "def-being", inContext: "..." },
        ],
      },
    ];

    const result = verifyLinks(sections, definitions);

    expect(result.isValid).toBe(true);
    expect(result.missingDefinitions).toEqual([]);
    expect(result.unusedOccurrences).toEqual([]);
  });

  it("detects a link in markdown that has no definition", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent:
          'We consider [nothingness](#def-nothingness) as a concept.',
      },
    ];
    const definitions: Array<{
      term: string;
      slug: string;
      occurrences: Array<{
        sectionKey: string;
        anchorId: string;
        inContext: string;
      }>;
    }> = [];

    const result = verifyLinks(sections, definitions);

    expect(result.isValid).toBe(false);
    expect(result.missingDefinitions).toEqual([
      {
        sectionKey: "s1",
        anchorId: "def-nothingness",
        linkText: "nothingness",
      },
    ]);
    expect(result.unusedOccurrences).toEqual([]);
  });

  it("detects a definition occurrence that is not linked in markdown", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent: "No definition links here at all.",
      },
    ];
    const definitions = [
      {
        term: "Essence",
        slug: "essence",
        occurrences: [
          { sectionKey: "s1", anchorId: "def-essence", inContext: "..." },
        ],
      },
    ];

    const result = verifyLinks(sections, definitions);

    expect(result.isValid).toBe(false);
    expect(result.missingDefinitions).toEqual([]);
    expect(result.unusedOccurrences).toEqual([
      {
        term: "Essence",
        slug: "essence",
        sectionKey: "s1",
        anchorId: "def-essence",
      },
    ]);
  });

  it("handles multiple sections and terms", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent:
          'The [soul](#def-soul) is discussed alongside [virtue](#def-virtue).',
      },
      {
        sectionKey: "s2",
        markdownContent:
          'Further analysis of [soul](#def-soul-2) continues here.',
      },
    ];
    const definitions = [
      {
        term: "Soul",
        slug: "soul",
        occurrences: [
          { sectionKey: "s1", anchorId: "def-soul", inContext: "..." },
          { sectionKey: "s2", anchorId: "def-soul-2", inContext: "..." },
        ],
      },
      {
        term: "Virtue",
        slug: "virtue",
        occurrences: [
          { sectionKey: "s1", anchorId: "def-virtue", inContext: "..." },
        ],
      },
    ];

    const result = verifyLinks(sections, definitions);

    expect(result.isValid).toBe(true);
    expect(result.missingDefinitions).toEqual([]);
    expect(result.unusedOccurrences).toEqual([]);
  });

  it("handles compound anchor IDs like def-ontological-poverty", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent:
          'The idea of [ontological poverty](#def-ontological-poverty) challenges assumptions.',
      },
    ];
    const definitions = [
      {
        term: "Ontological Poverty",
        slug: "ontological-poverty",
        occurrences: [
          {
            sectionKey: "s1",
            anchorId: "def-ontological-poverty",
            inContext: "...",
          },
        ],
      },
    ];

    const result = verifyLinks(sections, definitions);

    expect(result.isValid).toBe(true);
    expect(result.missingDefinitions).toEqual([]);
    expect(result.unusedOccurrences).toEqual([]);
  });

  it("does not false-positive on regular markdown links", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent:
          'See [click here](https://example.com) and [another link](http://foo.bar) for more info.',
      },
    ];
    const definitions: Array<{
      term: string;
      slug: string;
      occurrences: Array<{
        sectionKey: string;
        anchorId: string;
        inContext: string;
      }>;
    }> = [];

    const result = verifyLinks(sections, definitions);

    expect(result.isValid).toBe(true);
    expect(result.missingDefinitions).toEqual([]);
    expect(result.unusedOccurrences).toEqual([]);
  });

  it("does not false-positive on links that point at a section", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent: 'Jump to [section two](#section-two).',
      },
      { sectionKey: "section-two", markdownContent: "The second section." },
    ];
    const definitions: Array<{
      term: string;
      slug: string;
      occurrences: Array<{
        sectionKey: string;
        anchorId: string;
        inContext: string;
      }>;
    }> = [];

    const result = verifyLinks(sections, definitions);

    expect(result.isValid).toBe(true);
    expect(result.missingDefinitions).toEqual([]);
    expect(result.unusedOccurrences).toEqual([]);
  });

  it("catches a definition link that lost its def- prefix", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent: 'A [substance](#substance) is self-caused.',
      },
    ];
    const definitions = [
      {
        term: "Substance",
        slug: "substance",
        occurrences: [
          { sectionKey: "s1", anchorId: "def-substance", inContext: "..." },
        ],
      },
    ];

    const result = verifyLinks(sections, definitions);

    expect(result.isValid).toBe(false);
    expect(result.missingDefinitions).toEqual([
      { sectionKey: "s1", anchorId: "substance", linkText: "substance" },
    ]);
    expect(result.unusedOccurrences).toEqual([
      {
        term: "Substance",
        slug: "substance",
        sectionKey: "s1",
        anchorId: "def-substance",
      },
    ]);
  });

  it("reports both missing definitions and unused occurrences together", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent:
          'Only [time](#def-time) is linked here.',
      },
    ];
    const definitions = [
      {
        term: "Space",
        slug: "space",
        occurrences: [
          { sectionKey: "s1", anchorId: "def-space", inContext: "..." },
        ],
      },
    ];

    const result = verifyLinks(sections, definitions);

    expect(result.isValid).toBe(false);
    expect(result.missingDefinitions).toEqual([
      { sectionKey: "s1", anchorId: "def-time", linkText: "time" },
    ]);
    expect(result.unusedOccurrences).toEqual([
      {
        term: "Space",
        slug: "space",
        sectionKey: "s1",
        anchorId: "def-space",
      },
    ]);
  });

  it("handles duplicate links in the same section without double-counting", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent:
          'The [being](#def-being) and again [being](#def-being) appears twice.',
      },
    ];
    const definitions = [
      {
        term: "Being",
        slug: "being",
        occurrences: [
          { sectionKey: "s1", anchorId: "def-being", inContext: "..." },
        ],
      },
    ];

    const result = verifyLinks(sections, definitions);

    expect(result.isValid).toBe(true);
  });
});
