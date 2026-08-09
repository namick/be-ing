import { describe, it, expect } from "vitest";
import { repairAnchors } from "./repair-anchors";

describe("repairAnchors", () => {
  it("leaves resolving links untouched", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent: "A [substance](#def-substance) is self-caused.",
      },
    ];
    const occurrences = [{ sectionKey: "s1", anchorId: "def-substance" }];

    const result = repairAnchors(sections, occurrences);

    expect(result.repairs).toEqual([]);
    expect(result.changedSectionKeys).toEqual([]);
    expect(result.sections[0].markdownContent).toBe(
      sections[0].markdownContent,
    );
  });

  it("restores a dropped def- prefix", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent: "A [substance](#substance) is self-caused.",
      },
    ];
    const occurrences = [{ sectionKey: "s1", anchorId: "def-substance" }];

    const result = repairAnchors(sections, occurrences);

    expect(result.sections[0].markdownContent).toBe(
      "A [substance](#def-substance) is self-caused.",
    );
    expect(result.repairs).toEqual([
      {
        sectionKey: "s1",
        linkText: "substance",
        from: "substance",
        to: "def-substance",
        reason: "missing-prefix",
      },
    ]);
  });

  it("restores the prefix on a numbered anchor", () => {
    const sections = [
      { sectionKey: "s1", markdownContent: "[conceived](#conceived-2) thus." },
    ];
    const occurrences = [{ sectionKey: "s1", anchorId: "def-conceived-2" }];

    const result = repairAnchors(sections, occurrences);

    expect(result.sections[0].markdownContent).toBe(
      "[conceived](#def-conceived-2) thus.",
    );
    expect(result.repairs[0].reason).toBe("missing-prefix");
  });

  it("remaps an invented occurrence number onto this section's occurrence", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent:
          "The [trinity](#def-trinity-2) and the [trinity](#def-trinity-5).",
      },
    ];
    const occurrences = [{ sectionKey: "s1", anchorId: "def-trinity-2" }];

    const result = repairAnchors(sections, occurrences);

    expect(result.sections[0].markdownContent).toBe(
      "The [trinity](#def-trinity-2) and the [trinity](#def-trinity-2).",
    );
    expect(result.repairs).toHaveLength(1);
    expect(result.repairs[0]).toMatchObject({
      from: "def-trinity-5",
      to: "def-trinity-2",
      reason: "same-section",
    });
  });

  it("falls back to the nearest section when the term is defined elsewhere", () => {
    const sections = [
      { sectionKey: "s1", markdownContent: "[oneness](#def-oneness) first." },
      { sectionKey: "s2", markdownContent: "[oneness](#def-oneness-9) later." },
      { sectionKey: "s3", markdownContent: "no links here." },
    ];
    const occurrences = [
      { sectionKey: "s1", anchorId: "def-oneness" },
      { sectionKey: "s3", anchorId: "def-oneness-2" },
    ];

    const result = repairAnchors(sections, occurrences);

    expect(result.sections[1].markdownContent).toBe(
      "[oneness](#def-oneness) later.",
    );
    expect(result.repairs[0]).toMatchObject({
      from: "def-oneness-9",
      to: "def-oneness",
      reason: "nearest-section",
    });
  });

  it("unwraps a link whose term has no occurrence anywhere in the chapter", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent: "Consider [thaumazein](#def-thaumazein) closely.",
      },
    ];
    const occurrences = [{ sectionKey: "s1", anchorId: "def-substance" }];

    const result = repairAnchors(sections, occurrences);

    expect(result.sections[0].markdownContent).toBe(
      "Consider thaumazein closely.",
    );
    expect(result.repairs[0]).toMatchObject({
      from: "def-thaumazein",
      to: null,
      reason: "unlinked",
    });
  });

  it("treats a link to a section key as already resolving", () => {
    const sections = [
      { sectionKey: "props-vi-vii", markdownContent: "see [above](#axioms)." },
      { sectionKey: "axioms", markdownContent: "the axioms." },
    ];

    const result = repairAnchors(sections, []);

    expect(result.repairs).toEqual([]);
    expect(result.sections[0].markdownContent).toBe("see [above](#axioms).");
  });

  it("reports only the sections it changed", () => {
    const sections = [
      { sectionKey: "s1", markdownContent: "[a](#def-a) fine." },
      { sectionKey: "s2", markdownContent: "[a](#a) broken." },
    ];
    const occurrences = [{ sectionKey: "s1", anchorId: "def-a" }];

    const result = repairAnchors(sections, occurrences);

    expect(result.changedSectionKeys).toEqual(["s2"]);
  });

  it("leaves non-fragment links alone", () => {
    const sections = [
      {
        sectionKey: "s1",
        markdownContent: "See [the source](https://example.com/def-substance).",
      },
    ];

    const result = repairAnchors(sections, []);

    expect(result.repairs).toEqual([]);
    expect(result.sections[0].markdownContent).toBe(
      sections[0].markdownContent,
    );
  });
});
