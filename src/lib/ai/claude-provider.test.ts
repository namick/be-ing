import { describe, test, expect } from "vitest";
import { ClaudeAIProvider } from "./claude-provider";

describe("ClaudeAIProvider", () => {
  test("constructor creates an instance", () => {
    const provider = new ClaudeAIProvider();
    expect(provider).toBeInstanceOf(ClaudeAIProvider);
  });

  test("implements all AIProvider methods", () => {
    const provider = new ClaudeAIProvider();
    expect(typeof provider.splitIntoSections).toBe("function");
    expect(typeof provider.identifyTerms).toBe("function");
    expect(typeof provider.generateDefinitions).toBe("function");
    expect(typeof provider.suggestVideoMatches).toBe("function");
  });

  test("suggestVideoMatches returns empty array for empty video library", async () => {
    const provider = new ClaudeAIProvider();
    const result = await provider.suggestVideoMatches(
      [
        {
          sectionKey: "intro",
          title: "Introduction",
          description: "An introduction",
          markdownContent: "Some content",
        },
      ],
      [],
    );
    expect(result).toEqual([]);
  });
});
