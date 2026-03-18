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

    return extractJsonArray(text) as TermIdentification[];
  }

  async generateDefinitions(
    terms: TermIdentification[],
    sections: SectionSplit[],
    authorName: string,
    bookId?: string,
  ): Promise<DefinitionDraft[]> {
    // Truncate section content to keep the prompt manageable — the
    // per-term surroundingContext in termList already provides the key phrase.
    const sectionContext = sections
      .map((s) => `[${s.sectionKey}]: ${s.markdownContent.slice(0, 400)}`)
      .join("\n\n");
    const termList = terms
      .map(
        (t) =>
          `- ${t.term} (${t.slug}) in section ${t.sectionKey}${t.nonStandardUsage ? " [NON-STANDARD USAGE]" : ""}: "${t.surroundingContext}"`,
      )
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
