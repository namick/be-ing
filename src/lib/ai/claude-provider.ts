import { query } from "@anthropic-ai/claude-agent-sdk";
import type {
  AIProvider,
  SectionSplit,
  TermIdentification,
  DefinitionDraft,
  VideoMatch,
} from "./types";
import { extractJsonArray } from "./parse-json-response";

const CLAUDE_CODE_PATH = process.env.CLAUDE_CODE_PATH || "claude";
const MODEL = process.env.CLAUDE_MODEL || "sonnet";

async function runQuery(prompt: string): Promise<string> {
  for await (const msg of query({
    prompt,
    options: {
      model: MODEL,
      maxTurns: 3,
      pathToClaudeCodeExecutable: CLAUDE_CODE_PATH,
    },
  })) {
    if (msg.type === "result") {
      if (msg.subtype === "success" && msg.result) {
        return msg.result.trim();
      }
      throw new Error(`Claude query failed: ${msg.subtype}`);
    }
  }
  throw new Error("No result from Claude query");
}

export class ClaudeAIProvider implements AIProvider {
  async splitIntoSections(rawText: string): Promise<SectionSplit[]> {
    const text = await runQuery(
      `You are processing a philosophy text for a reading platform. Split this text into logical sections.

For each section, provide:
- sectionKey: a URL-friendly identifier (lowercase, hyphens, e.g., "wonder-intro")
- title: a short descriptive title
- description: a 1-2 sentence summary of the section
- markdownContent: the section's text with definition links added as [term](#def-slug) for philosophical terms, proper nouns, and vocabulary that would benefit from a definition

Return ONLY a JSON array of sections in order. No other text.

TEXT:
${rawText}`,
    );

    return extractJsonArray(text) as SectionSplit[];
  }

  async identifyTerms(
    sections: SectionSplit[],
  ): Promise<TermIdentification[]> {
    const allContent = sections
      .map((s) => `[${s.sectionKey}]\n${s.markdownContent}`)
      .join("\n\n");

    const text = await runQuery(
      `Identify philosophical terms, proper nouns, and advanced vocabulary in this text that would benefit from definitions. For each term:
- term: the word/phrase
- slug: URL-friendly version
- sectionKey: which section it first appears in
- surroundingContext: the sentence or phrase where it appears

Return ONLY a JSON array. No other text.

TEXT:
${allContent}`,
    );

    return extractJsonArray(text) as TermIdentification[];
  }

  async generateDefinitions(
    terms: TermIdentification[],
    sections: SectionSplit[],
  ): Promise<DefinitionDraft[]> {
    const sectionContext = sections
      .map((s) => `[${s.sectionKey}]: ${s.markdownContent}`)
      .join("\n\n");
    const termList = terms
      .map(
        (t) =>
          `- ${t.term} (${t.slug}) in section ${t.sectionKey}: "${t.surroundingContext}"`,
      )
      .join("\n");

    const text = await runQuery(
      `Generate definitions for a philosophy reading platform. For each term:

1. Write a clear, accessible general definition (150-250 words) that would help someone unfamiliar with philosophy
2. For each section where the term appears, write an "inContext" explanation (50-100 words) explaining what the author means by this term IN THIS SPECIFIC PASSAGE. Start with "Here, [author] means..." or "In this passage..."

Return ONLY a JSON array of DefinitionDraft objects:
{
  term: string,
  slug: string,
  description: string (general definition),
  type: "text",
  occurrences: [{ sectionKey: string, inContext: string, anchorId: "def-{slug}" or "def-{slug}-{n}" for repeats }]
}

No other text.

SECTIONS:
${sectionContext}

TERMS TO DEFINE:
${termList}`,
    );

    return extractJsonArray(text) as DefinitionDraft[];
  }

  async suggestVideoMatches(
    sections: SectionSplit[],
    videoLibrary: Array<{
      id: string;
      title: string;
      tags: string[];
      description?: string;
    }>,
  ): Promise<VideoMatch[]> {
    if (videoLibrary.length === 0) return [];

    const sectionList = sections
      .map((s) => `- ${s.sectionKey}: "${s.title}" — ${s.description}`)
      .join("\n");
    const videoList = videoLibrary
      .map(
        (v) =>
          `- ID: ${v.id}, Title: "${v.title}", Tags: [${v.tags.join(", ")}], Description: ${v.description || "N/A"}`,
      )
      .join("\n");

    const text = await runQuery(
      `Match ambient background videos to philosophical text sections based on thematic relevance and mood.

SECTIONS:
${sectionList}

AVAILABLE VIDEOS:
${videoList}

For each section, suggest the best matching video. Return ONLY a JSON array:
[{ sectionKey: string, videoId: string, confidence: number (0-1), reasoning: string }]

No other text.`,
    );

    return extractJsonArray(text) as VideoMatch[];
  }
}
