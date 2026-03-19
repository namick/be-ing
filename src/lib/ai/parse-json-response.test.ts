import { describe, test, expect } from "vitest";
import { extractJsonArray, extractJsonObject } from "./parse-json-response";

describe("extractJsonArray", () => {
  test("extracts array from mixed text", () => {
    const text = 'Here is the result:\n\n[{"key": "value"}, {"key": "value2"}]\n\nDone.';
    const result = extractJsonArray(text);
    expect(result).toEqual([{ key: "value" }, { key: "value2" }]);
  });

  test("extracts array from markdown code fence", () => {
    const text = '```json\n[{"a": 1}, {"a": 2}]\n```';
    const result = extractJsonArray(text);
    expect(result).toEqual([{ a: 1 }, { a: 2 }]);
  });

  test("returns empty array for no match", () => {
    const text = "No JSON here, just regular text.";
    const result = extractJsonArray(text);
    expect(result).toEqual([]);
  });

  test("returns empty array for invalid JSON", () => {
    const text = "[this is not valid json}";
    const result = extractJsonArray(text);
    expect(result).toEqual([]);
  });

  test("returns empty array for empty string", () => {
    const result = extractJsonArray("");
    expect(result).toEqual([]);
  });

  test("handles nested arrays", () => {
    const text = 'Result: [{"items": [1, 2, 3]}, {"items": [4, 5]}]';
    const result = extractJsonArray(text);
    expect(result).toEqual([{ items: [1, 2, 3] }, { items: [4, 5] }]);
  });

  test("handles arrays with complex objects", () => {
    const text = `[{
      "term": "Eudaimonia",
      "slug": "eudaimonia",
      "description": "Human flourishing",
      "type": "text",
      "occurrences": [{
        "sectionKey": "intro",
        "inContext": "Here, the author means...",
        "anchorId": "def-eudaimonia"
      }]
    }]`;
    const result = extractJsonArray(text);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      term: "Eudaimonia",
      slug: "eudaimonia",
      description: "Human flourishing",
      type: "text",
      occurrences: [
        {
          sectionKey: "intro",
          inContext: "Here, the author means...",
          anchorId: "def-eudaimonia",
        },
      ],
    });
  });

  test("handles simple value arrays", () => {
    const text = "Values: [1, 2, 3, 4, 5]";
    const result = extractJsonArray(text);
    expect(result).toEqual([1, 2, 3, 4, 5]);
  });

  test("handles empty array in text", () => {
    const text = "No items found: []";
    const result = extractJsonArray(text);
    expect(result).toEqual([]);
  });

  test("skips prose [word] references before the JSON array", () => {
    const text =
      'I looked up [reason] and found it exists. Also checked [divine-providence].\nHere are the new definitions:\n[{"term": "distempers", "slug": "distempers"}]';
    const result = extractJsonArray(text);
    expect(result).toEqual([{ term: "distempers", slug: "distempers" }]);
  });

  test("handles JSON inside markdown code fences", () => {
    const text = '```json\n[{"a": 1}, {"a": 2}]\n```';
    const result = extractJsonArray(text);
    expect(result).toEqual([{ a: 1 }, { a: 2 }]);
  });
});

describe("extractJsonObject", () => {
  test("extracts annotatedSections with markdown links in content", () => {
    const text = `\`\`\`json
{
  "annotatedSections": [
    {
      "sectionKey": "wonder-intro",
      "markdownContent": "The beginning of all [philosophy](#def-philosophy), according to both [Plato](#def-plato) and [Aristotle](#def-aristotle), lies in the experience of [wonder](#def-wonder)."
    }
  ]
}
\`\`\``;
    const result = extractJsonObject(text);
    expect(result.annotatedSections).toHaveLength(1);
  });

  test("repairs JSON with literal newlines inside string values", () => {
    // This simulates what the model returns — literal newlines in markdownContent
    const text = `{
  "annotatedSections": [
    {
      "sectionKey": "test",
      "markdownContent": "First paragraph about [wonder](#def-wonder).

Second paragraph about [being](#def-being)."
    }
  ]
}`;
    const result = extractJsonObject(text);
    // The repair function should fix the literal newlines
    expect(result.annotatedSections).toHaveLength(1);
    const sections = result.annotatedSections as Array<{ sectionKey: string; markdownContent: string }>;
    expect(sections[0].sectionKey).toBe("test");
    expect(sections[0].markdownContent).toContain("[wonder](#def-wonder)");
    expect(sections[0].markdownContent).toContain("[being](#def-being)");
  });

  test("handles properly escaped newlines in JSON strings", () => {
    const text = `{
  "annotatedSections": [
    {
      "sectionKey": "test",
      "markdownContent": "First paragraph about [wonder](#def-wonder).\\nSecond paragraph about [being](#def-being)."
    }
  ]
}`;
    const result = extractJsonObject(text);
    expect(result.annotatedSections).toHaveLength(1);
  });
});
