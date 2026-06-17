import { describe, test, expect } from "vitest";
import { annotateLinks, dropUnlinkedOccurrences } from "./annotate-links";
import type { DefinitionDraft } from "./types";

/** Build a DefinitionDraft with minimal boilerplate. */
function def(
  term: string,
  slug: string,
  occurrences: Array<{ sectionKey: string; anchorId: string }>,
): DefinitionDraft {
  return {
    term,
    slug,
    description: term,
    type: "text",
    occurrences: occurrences.map((occ) => ({
      ...occ,
      inContext: `In-context for ${term}.`,
    })),
  };
}

describe("annotateLinks", () => {
  test("links every occurrence, not just the first", () => {
    const result = annotateLinks(
      [
        {
          sectionKey: "s1",
          content: "Contingency is central. Without contingency nothing changes.",
        },
      ],
      [
        def("contingency", "contingency", [
          { sectionKey: "s1", anchorId: "def-contingency" },
          { sectionKey: "s1", anchorId: "def-contingency-2" },
        ]),
      ],
    );

    expect(result[0].markdownContent).toBe(
      "[Contingency](#def-contingency) is central. Without [contingency](#def-contingency-2) nothing changes.",
    );
  });

  test("link text preserves original casing from the section text", () => {
    const result = annotateLinks(
      [{ sectionKey: "s1", content: "The Will to Truth tempts us." }],
      [
        def("will to truth", "will-to-truth", [
          { sectionKey: "s1", anchorId: "def-will-to-truth" },
        ]),
      ],
    );

    expect(result[0].markdownContent).toBe(
      "The [Will to Truth](#def-will-to-truth) tempts us.",
    );
  });

  test("compound phrase wins over its base term; both link where appropriate", () => {
    const result = annotateLinks(
      [
        {
          sectionKey: "s1",
          content: "This ontological poverty reveals an ontological truth.",
        },
      ],
      [
        def("ontological", "ontological", [
          { sectionKey: "s1", anchorId: "def-ontological" },
        ]),
        def("ontological poverty", "ontological-poverty", [
          { sectionKey: "s1", anchorId: "def-ontological-poverty" },
        ]),
      ],
    );

    // The compound claims its full range; the bare "ontological" inside it is
    // skipped (without consuming an anchor), so the standalone one still gets
    // the term's first anchor.
    expect(result[0].markdownContent).toBe(
      "This [ontological poverty](#def-ontological-poverty) reveals an [ontological](#def-ontological) truth.",
    );
  });

  test("anchors are consumed in order; extra matches reuse the last anchor", () => {
    const result = annotateLinks(
      [
        {
          sectionKey: "s1",
          content: "Logos first. Logos second. Logos third.",
        },
      ],
      [
        // Only two recorded occurrences for three textual matches
        def("logos", "logos", [
          { sectionKey: "s1", anchorId: "def-logos" },
          { sectionKey: "s1", anchorId: "def-logos-2" },
        ]),
      ],
    );

    expect(result[0].markdownContent).toBe(
      "[Logos](#def-logos) first. [Logos](#def-logos-2) second. [Logos](#def-logos-2) third.",
    );
  });

  test("a term recorded for one section is not linked in another", () => {
    const result = annotateLinks(
      [
        { sectionKey: "s1", content: "Eidos appears here." },
        { sectionKey: "s2", content: "Eidos also appears here." },
      ],
      [def("eidos", "eidos", [{ sectionKey: "s1", anchorId: "def-eidos" }])],
    );

    expect(result[0].markdownContent).toBe("[Eidos](#def-eidos) appears here.");
    expect(result[1].markdownContent).toBe("Eidos also appears here.");
  });

  test("occurrence whose term never appears textually is left unlinked", () => {
    const result = annotateLinks(
      [{ sectionKey: "s1", content: "Nothing matches here." }],
      [
        def("noumenon", "noumenon", [
          { sectionKey: "s1", anchorId: "def-noumenon" },
        ]),
      ],
    );

    expect(result[0].markdownContent).toBe("Nothing matches here.");
  });

  test("matches terms adjacent to punctuation and at end of text", () => {
    const result = annotateLinks(
      [
        {
          sectionKey: "s1",
          content: "First, contingency, then (contingency) and finally contingency",
        },
      ],
      [
        def("contingency", "contingency", [
          { sectionKey: "s1", anchorId: "def-contingency" },
          { sectionKey: "s1", anchorId: "def-contingency-2" },
          { sectionKey: "s1", anchorId: "def-contingency-3" },
        ]),
      ],
    );

    expect(result[0].markdownContent).toBe(
      "First, [contingency](#def-contingency), then ([contingency](#def-contingency-2)) and finally [contingency](#def-contingency-3)",
    );
  });

  test("matches a term at the very start of content", () => {
    const result = annotateLinks(
      [{ sectionKey: "s1", content: "Dasein names our way of being." }],
      [def("Dasein", "dasein", [{ sectionKey: "s1", anchorId: "def-dasein" }])],
    );

    expect(result[0].markdownContent).toBe(
      "[Dasein](#def-dasein) names our way of being.",
    );
  });

  test("does not match inside longer words (whole-word boundaries)", () => {
    const result = annotateLinks(
      [{ sectionKey: "s1", content: "Information about form matters." }],
      [def("form", "form", [{ sectionKey: "s1", anchorId: "def-form" }])],
    );

    // "form" inside "Information" must not match
    expect(result[0].markdownContent).toBe(
      "Information about [form](#def-form) matters.",
    );
  });

  test("regex special characters in a term are matched literally", () => {
    const result = annotateLinks(
      [{ sectionKey: "s1", content: "Dated B.C.E. but never BXCXEX here." }],
      [
        def("B.C.E.", "bce", [{ sectionKey: "s1", anchorId: "def-bce" }]),
      ],
    );

    // The dots must not act as wildcards (BXCXEX would match an unescaped pattern)
    expect(result[0].markdownContent).toBe(
      "Dated [B.C.E.](#def-bce) but never BXCXEX here.",
    );
  });

  test("links multi-word foreign phrases", () => {
    const result = annotateLinks(
      [{ sectionKey: "s1", content: "The series regresses ad infinitum, he says." }],
      [
        def("ad infinitum", "ad-infinitum", [
          { sectionKey: "s1", anchorId: "def-ad-infinitum" },
        ]),
      ],
    );

    expect(result[0].markdownContent).toBe(
      "The series regresses [ad infinitum](#def-ad-infinitum), he says.",
    );
  });

  test("processes multiple sections independently with per-section anchors", () => {
    const result = annotateLinks(
      [
        { sectionKey: "s1", content: "Essence here. Essence again." },
        { sectionKey: "s2", content: "Essence in the second section." },
      ],
      [
        def("essence", "essence", [
          { sectionKey: "s1", anchorId: "def-essence" },
          { sectionKey: "s1", anchorId: "def-essence-2" },
          { sectionKey: "s2", anchorId: "def-essence-3" },
        ]),
      ],
    );

    expect(result[0].markdownContent).toBe(
      "[Essence](#def-essence) here. [Essence](#def-essence-2) again.",
    );
    expect(result[1].markdownContent).toBe(
      "[Essence](#def-essence-3) in the second section.",
    );
  });

  test("sections with no applicable terms come back unchanged", () => {
    const result = annotateLinks(
      [{ sectionKey: "s1", content: "Plain text with no terms." }],
      [],
    );

    expect(result).toEqual([
      { sectionKey: "s1", markdownContent: "Plain text with no terms." },
    ]);
  });
});

describe("dropUnlinkedOccurrences", () => {
  test("drops a bare term whose only occurrence sits inside a compound phrase", () => {
    const sections = [
      { sectionKey: "s1", content: "This is sheer ontological poverty." },
    ];
    const definitions = [
      def("ontological", "ontological", [
        { sectionKey: "s1", anchorId: "def-ontological" },
      ]),
      def("ontological poverty", "ontological-poverty", [
        { sectionKey: "s1", anchorId: "def-ontological-poverty" },
      ]),
    ];

    // The compound claims the whole phrase, so the bare "ontological" never
    // gets a link — its anchor is absent from the markdown.
    const annotated = annotateLinks(sections, definitions);
    expect(annotated[0].markdownContent).toBe(
      "This is sheer [ontological poverty](#def-ontological-poverty).",
    );

    const result = dropUnlinkedOccurrences(annotated, definitions);
    expect(result.droppedOccurrences).toBe(1);
    expect(result.droppedDefinitions).toBe(1);
    expect(result.definitions.map((d) => d.slug)).toEqual(["ontological-poverty"]);
  });

  test("drops only the unlinked occurrences of a term, keeping the definition", () => {
    const sections = [
      { sectionKey: "s1", content: "Pure essence and the essence of being." },
    ];
    const definitions = [
      def("essence", "essence", [
        { sectionKey: "s1", anchorId: "def-essence" },
        { sectionKey: "s1", anchorId: "def-essence-2" },
      ]),
      def("essence of being", "essence-of-being", [
        { sectionKey: "s1", anchorId: "def-essence-of-being" },
      ]),
    ];

    // "essence" links once (standalone); its second occurrence sits inside the
    // compound and never gets a link.
    const annotated = annotateLinks(sections, definitions);
    expect(annotated[0].markdownContent).toBe(
      "Pure [essence](#def-essence) and the [essence of being](#def-essence-of-being).",
    );

    const result = dropUnlinkedOccurrences(annotated, definitions);
    expect(result.droppedOccurrences).toBe(1);
    expect(result.droppedDefinitions).toBe(0);

    const essence = result.definitions.find((d) => d.slug === "essence");
    expect(essence).toBeDefined();
    expect(essence!.occurrences.map((o) => o.anchorId)).toEqual(["def-essence"]);
    // Untouched fields survive the filter.
    expect(essence!.term).toBe("essence");
    expect(essence!.type).toBe("text");
  });

  test("returns definitions unchanged when every occurrence is linked", () => {
    const sections = [
      { sectionKey: "s1", content: "Logos first. Logos again." },
    ];
    const definitions = [
      def("Logos", "logos", [
        { sectionKey: "s1", anchorId: "def-logos" },
        { sectionKey: "s1", anchorId: "def-logos-2" },
      ]),
    ];

    const annotated = annotateLinks(sections, definitions);
    const result = dropUnlinkedOccurrences(annotated, definitions);

    expect(result.droppedOccurrences).toBe(0);
    expect(result.droppedDefinitions).toBe(0);
    expect(result.definitions).toEqual(definitions);
  });
});
