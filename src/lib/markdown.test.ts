import { describe, it, expect } from "vitest";
import { parseSections, extractDefinitionLinks } from "@/lib/markdown";
import type { Section } from "@/lib/markdown";

describe("parseSections", () => {
  it("returns empty array for empty string", () => {
    expect(parseSections("")).toEqual([]);
  });

  it("returns empty array for string with no section markers", () => {
    expect(parseSections("Hello world\n\nSome text")).toEqual([]);
  });

  it("returns one section for a single marker with remaining text", () => {
    const input = "<!-- section: intro -->\nHello world";
    const result = parseSections(input);
    expect(result).toEqual([{ id: "intro", text: "Hello world" }]);
  });

  it("splits multiple section markers correctly", () => {
    const input = `<!-- section: one -->
First section text

<!-- section: two -->
Second section text`;
    const result = parseSections(input);
    expect(result).toEqual([
      { id: "one", text: "First section text" },
      { id: "two", text: "Second section text" },
    ]);
  });

  it("handles whitespace variations in markers", () => {
    const input = "<!--  section:  foo  -->\nContent here";
    const result = parseSections(input);
    expect(result).toEqual([{ id: "foo", text: "Content here" }]);
  });

  it("skips empty text between markers", () => {
    const input = `<!-- section: one -->
<!-- section: two -->
Only two has text`;
    const result = parseSections(input);
    expect(result).toEqual([{ id: "two", text: "Only two has text" }]);
  });

  it("handles real-world markdown content", () => {
    const input = `Some preamble that gets ignored

<!-- section: wonder-intro -->
# Wonder

This is the **introduction** to wonder.

It has [links](https://example.com) and stuff.

<!-- section: wonder-body -->
The body continues here with more content.

- List item 1
- List item 2`;
    const result = parseSections(input);
    expect(result).toHaveLength(2);
    expect(result[0].id).toBe("wonder-intro");
    expect(result[0].text).toContain("# Wonder");
    expect(result[0].text).toContain("**introduction**");
    expect(result[1].id).toBe("wonder-body");
    expect(result[1].text).toContain("List item 2");
  });
});

describe("extractDefinitionLinks", () => {
  it("returns empty array when no links present", () => {
    expect(extractDefinitionLinks("Hello world")).toEqual([]);
  });

  it("extracts a single definition link", () => {
    const input = "Click [here](#def-wonder) for more.";
    expect(extractDefinitionLinks(input)).toEqual(["def-wonder"]);
  });

  it("extracts multiple unique definition links", () => {
    const input =
      "See [a](#def-alpha) and [b](#def-beta) and [a again](#def-alpha).";
    const result = extractDefinitionLinks(input);
    expect(result).toEqual(["def-alpha", "def-beta"]);
  });

  it("ignores non-definition links (no def- prefix)", () => {
    const input =
      "See [link](#something) and [def](#def-real) and [other](#no-def).";
    expect(extractDefinitionLinks(input)).toEqual(["def-real"]);
  });

  it("handles complex markdown with mixed content", () => {
    const input = `# Title

Some text with a [definition](#def-first) in it.

![image](image.png)

More text and [another def](#def-second) here.

[regular link](https://example.com) and [anchor](#not-a-def)

Final [def](#def-first) duplicate.`;
    const result = extractDefinitionLinks(input);
    expect(result).toEqual(["def-first", "def-second"]);
  });
});
