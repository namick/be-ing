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

async function runQueryWithTools(prompt: string, maxTurns: number = 10): Promise<string> {
  for await (const msg of query({
    prompt,
    options: {
      model: MODEL,
      maxTurns,
      pathToClaudeCodeExecutable: CLAUDE_CODE_PATH,
      allowedTools: ["Bash"],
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
- nonStandardUsage: boolean — true if the author appears to use this term in a non-standard or specialized way that differs from its commonly understood modern meaning; false if the author uses it in the standard way

Return ONLY a JSON array. No other text.

TEXT:
${allContent}`,
    );

    return extractJsonArray(text) as TermIdentification[];
  }

  async generateDefinitions(
    terms: TermIdentification[],
    sections: SectionSplit[],
    authorName: string,
    bookId?: string,
  ): Promise<DefinitionDraft[]> {
    const sectionContext = sections
      .map((s) => `[${s.sectionKey}]: ${s.markdownContent}`)
      .join("\n\n");
    const termList = terms
      .map(
        (t) =>
          `- ${t.term} (${t.slug}) in section ${t.sectionKey}${t.nonStandardUsage ? " [NON-STANDARD USAGE]" : ""}: "${t.surroundingContext}"`,
      )
      .join("\n");

    const lookupInstructions = `Before generating definitions, you MUST look up each term to check if a global definition already exists. Use this command:

  npx tsx cli/lib/lookup.ts definition <slug>

For each term:
- If a global definition already exists, REUSE it exactly as-is for the "description" field. Do not modify it.
- If no global definition exists, generate a new one following the guidelines below.
- Always generate a new "bookDescription" (if the author's usage differs from standard) and new "inContext" per occurrence regardless.

You can also search for related terms:
  npx tsx cli/lib/lookup.ts search <query>

And check what terms have already been defined for this book:
  npx tsx cli/lib/lookup.ts book-terms ${bookId || "<bookId>"}

`;

    const text = await runQueryWithTools(
      `${lookupInstructions}Generate definitions for a philosophy reading platform. The author is ${authorName}. For each term, generate THREE layers of definition:

1. "description" (global definition, 100-200 words): Write a clear, modern, commonly-understood definition of this term as it is generally used in philosophy today. This should be what an educated person in 2026 would understand the term to mean. Write it so an 8th grader could understand it, but accurately enough that a college philosophy student would respect it. Do NOT bias this definition toward how any specific author uses the term. This is the general, widely-accepted meaning.

2. "bookDescription" (book-level definition, optional, 50-100 words): If this author uses this term in a way that differs meaningfully from the modern standard definition, write a brief explanation of how THIS AUTHOR uses the term in THIS BOOK. Start with "In this work, ${authorName} uses [term] to mean..." If the author uses the term in the standard modern way, set this to null. Terms marked [NON-STANDARD USAGE] are likely candidates for a bookDescription.

3. "inContext" per occurrence (50-100 words): For each section where the term appears, write what the author means by this term IN THIS SPECIFIC PASSAGE. Rephrase the concept in different words to help the reader understand the sentence they just read. Start with "Here, ${authorName}..."

Return ONLY a JSON array:
[{
  "term": "string",
  "slug": "string",
  "description": "global definition...",
  "bookDescription": "In this work, ${authorName} uses..." or null,
  "type": "text",
  "occurrences": [{ "sectionKey": "string", "inContext": "Here, ${authorName}...", "anchorId": "def-{slug}" or "def-{slug}-{n}" for repeats }]
}]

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
