import { query } from "@anthropic-ai/claude-agent-sdk";
import type {
  AIProvider,
  SectionSplit,
  TermIdentification,
  DefinitionDraft,
  VideoMatch,
} from "./types";
import { extractJsonArray } from "./parse-json-response";
import {
  SPLIT_INTO_SECTIONS,
  IDENTIFY_TERMS,
  GENERATE_DEFINITIONS,
  SUGGEST_VIDEO_MATCHES,
  interpolate,
} from "./prompts";

const CLAUDE_CODE_PATH = process.env.CLAUDE_CODE_PATH || "claude";
const MODEL = process.env.CLAUDE_MODEL || "sonnet";

/**
 * Run a text-only query — no tools available, Claude just generates a response.
 * Use for prompts that ask for pure JSON output (split, identify, video match).
 */
async function runQuery(prompt: string): Promise<string> {
  const start = Date.now();
  for await (const msg of query({
    prompt,
    options: {
      model: MODEL,
      maxTurns: 1,
      tools: [],  // No tools — pure text generation
      pathToClaudeCodeExecutable: CLAUDE_CODE_PATH,
    },
  })) {
    if (msg.type === "result") {
      const elapsed = ((Date.now() - start) / 1000).toFixed(1);
      if (msg.subtype === "success" && msg.result) {
        console.log(`  (query completed in ${elapsed}s)`);
        return msg.result.trim();
      }
      throw new Error(`Claude query failed after ${elapsed}s: ${msg.subtype}`);
    }
  }
  throw new Error("No result from Claude query");
}

/**
 * Run a query with Bash tool access — for steps that need to look up
 * existing definitions via CLI commands.
 */
async function runQueryWithTools(prompt: string, maxTurns: number = 10): Promise<string> {
  const start = Date.now();
  for await (const msg of query({
    prompt,
    options: {
      model: MODEL,
      maxTurns,
      tools: ["Bash"],        // Only Bash available
      allowedTools: ["Bash"],  // Auto-approve Bash (no permission prompt)
      pathToClaudeCodeExecutable: CLAUDE_CODE_PATH,
    },
  })) {
    if (msg.type === "result") {
      const elapsed = ((Date.now() - start) / 1000).toFixed(1);
      if (msg.subtype === "success" && msg.result) {
        console.log(`  (query completed in ${elapsed}s)`);
        return msg.result.trim();
      }
      throw new Error(`Claude query failed after ${elapsed}s: ${msg.subtype}`);
    }
  }
  throw new Error("No result from Claude query");
}

export class ClaudeAIProvider implements AIProvider {
  async splitIntoSections(rawText: string): Promise<SectionSplit[]> {
    const prompt = interpolate(SPLIT_INTO_SECTIONS.template, { rawText });
    const text = await runQuery(prompt);

    return extractJsonArray(text) as SectionSplit[];
  }

  async identifyTerms(
    sections: SectionSplit[],
  ): Promise<TermIdentification[]> {
    const allContent = sections
      .map((s) => `[${s.sectionKey}]\n${s.markdownContent}`)
      .join("\n\n");

    const prompt = interpolate(IDENTIFY_TERMS.template, { allContent });
    const text = await runQuery(prompt);

    const raw = extractJsonArray(text) as TermIdentification[];

    // Normalize: if the AI returned old-format (single sectionKey), convert to occurrences array
    return raw.map((t) => {
      if (!t.occurrences || t.occurrences.length === 0) {
        if (t.sectionKey && t.surroundingContext) {
          return {
            ...t,
            occurrences: [{ sectionKey: t.sectionKey, surroundingContext: t.surroundingContext }],
          };
        }
        return { ...t, occurrences: [] };
      }
      return t;
    });
  }

  async generateDefinitions(
    terms: TermIdentification[],
    sections: SectionSplit[],
    authorName: string,
    bookId?: string,
  ): Promise<DefinitionDraft[]> {
    // Pass full section content — we use Opus with 1M token context
    const sectionContext = sections
      .map((s) => `[${s.sectionKey}]: ${s.markdownContent}`)
      .join("\n\n");
    const termList = terms
      .map((t) => {
        const nonStandard = t.nonStandardUsage ? " [NON-STANDARD USAGE]" : "";
        // Support both new (occurrences array) and old (single sectionKey) formats
        if (t.occurrences && t.occurrences.length > 0) {
          const occLines = t.occurrences
            .map((o) => `    - section ${o.sectionKey}: "${o.surroundingContext}"`)
            .join("\n");
          return `- ${t.term} (${t.slug})${nonStandard} — ${t.occurrences.length} occurrence(s):\n${occLines}`;
        }
        return `- ${t.term} (${t.slug}) in section ${t.sectionKey}${nonStandard}: "${t.surroundingContext}"`;
      })
      .join("\n");

    const prompt = interpolate(GENERATE_DEFINITIONS.template, {
      bookId: bookId || "<bookId>",
      authorName,
      sectionContext,
      termList,
    });

    const text = await runQueryWithTools(prompt);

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

    const prompt = interpolate(SUGGEST_VIDEO_MATCHES.template, {
      sectionList,
      videoList,
    });
    const text = await runQuery(prompt);

    return extractJsonArray(text) as VideoMatch[];
  }
}
