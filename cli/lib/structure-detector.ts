import { query } from "@anthropic-ai/claude-agent-sdk";
import { extractJsonArray } from "../../src/lib/ai/parse-json-response";
import {
  DETECT_STRUCTURE,
  RESTRUCTURE_CHAPTERS,
  GENERATE_BOOK_METADATA,
  interpolate,
} from "../../src/lib/ai/prompts";
import { indexOfNormalized } from "./split-text";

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

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type StructureType =
  | "chapters"
  | "books"
  | "dialogues"
  | "letters"
  | "meditations"
  | "aphorisms"
  | "propositions"
  | "continuous";

export interface StructureAnalysis {
  structureType: StructureType;
  divisionLabel: string; // "Chapter", "Book", "Letter", etc.
  confidence: number; // 0-1
  reasoning: string;
  suggestedRestructure: boolean; // true if AI thinks the chapter splits need improvement
}

export interface RestructuredChapter {
  title: string;
  content: string;
  order: number;
}

export interface BookMetadata {
  description: string;
  era: string; // "Ancient", "Medieval", "Early Modern", "Modern", "Contemporary"
  region: string; // "Western", "Indian", "Chinese", "Japanese", "African", "Latin American", "Middle Eastern", "Indigenous"
  school: string; // "Analytic", "Continental", "Stoic", "Buddhist", "Islamic", "Christian", etc.
  topics: string[]; // e.g., ["Metaphysics", "Ontology", "Ethics"]
}

// ---------------------------------------------------------------------------
// Helper — extract a JSON object (not array) from a response
// ---------------------------------------------------------------------------

function extractJsonObject<T>(text: string): T {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new Error("No JSON object found in response");
  }
  return JSON.parse(match[0]) as T;
}

// ---------------------------------------------------------------------------
// detectStructure
// ---------------------------------------------------------------------------

export async function detectStructure(
  text: string,
  existingChapters: Array<{ title: string; contentPreview: string }>,
): Promise<StructureAnalysis> {
  const opening = text.slice(0, 2000);
  const chapterList = existingChapters
    .map((ch, i) => `  ${i + 1}. "${ch.title}" — ${ch.contentPreview.slice(0, 120)}...`)
    .join("\n");

  const prompt = interpolate(DETECT_STRUCTURE.template, {
    opening,
    count: String(existingChapters.length),
    chapterList: chapterList || "(none — the parser could not detect any chapter divisions)",
  });

  const response = await runQuery(prompt);
  return extractJsonObject<StructureAnalysis>(response);
}

// ---------------------------------------------------------------------------
// restructureChapters
// ---------------------------------------------------------------------------

export async function restructureChapters(
  fullText: string,
  structureType: StructureType,
): Promise<RestructuredChapter[]> {
  const prompt = interpolate(RESTRUCTURE_CHAPTERS.template, {
    structureType,
    fullText,
  });

  const response = await runQuery(prompt);
  const boundaries = extractJsonArray(response) as Array<{
    title: string;
    startMarker: string;
  }>;

  if (boundaries.length === 0) return [];

  // Split text at boundary markers with whitespace-normalized matching
  const validBoundaries: Array<{ title: string; startMarker: string }> = [];
  const validPositions: number[] = [];
  let searchFrom = 0;

  for (const boundary of boundaries) {
    const pos = indexOfNormalized(fullText, boundary.startMarker, searchFrom);
    if (pos === -1) {
      console.warn(`  Warning: startMarker not found for "${boundary.title}": "${boundary.startMarker.slice(0, 50)}..."`);
      continue;
    }
    validBoundaries.push(boundary);
    validPositions.push(pos);
    searchFrom = pos + 1;
  }

  return validBoundaries.map((boundary, i) => {
    const start = validPositions[i];
    const end = i < validPositions.length - 1 ? validPositions[i + 1] : fullText.length;
    return {
      title: boundary.title,
      content: fullText.slice(start, end).trim(),
      order: i + 1,
    };
  });
}

// ---------------------------------------------------------------------------
// generateBookMetadata
// ---------------------------------------------------------------------------

export async function generateBookMetadata(
  title: string,
  author: string,
  sampleText: string,
): Promise<BookMetadata> {
  const sample = sampleText.slice(0, 3000);

  const prompt = interpolate(GENERATE_BOOK_METADATA.template, {
    title,
    author,
    sample,
  });

  const response = await runQuery(prompt);
  return extractJsonObject<BookMetadata>(response);
}
