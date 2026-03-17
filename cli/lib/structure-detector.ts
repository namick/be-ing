import { query } from "@anthropic-ai/claude-agent-sdk";
import { extractJsonArray } from "../../src/lib/ai/parse-json-response";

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
  tradition: string; // "Western", "Eastern", "Islamic", "Indian", etc.
  topics: string[]; // e.g., ["metaphysics", "ontology", "being"]
  categories: string[];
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

  const prompt = `You are a specialist in the structure of philosophical texts. Given the opening of a work and the chapter titles extracted by an automated parser, classify the work's structure.

OPENING TEXT (first ~2000 characters):
${opening}

CHAPTERS FOUND BY PARSER (${existingChapters.length} total):
${chapterList || "(none — the parser could not detect any chapter divisions)"}

Classify this work using exactly one of these structure types:
- "chapters" — standard numbered or titled chapters
- "books" — divided into Books (common in ancient/early modern philosophy)
- "dialogues" — Platonic-style dialogues or conversational structure
- "letters" — epistolary works (e.g., Seneca's Letters, Descartes' correspondence)
- "meditations" — numbered meditations or reflections (e.g., Marcus Aurelius, Descartes)
- "aphorisms" — short numbered aphoristic sections (e.g., Nietzsche, Wittgenstein's Tractatus fragments)
- "propositions" — axiomatic/propositional structure (e.g., Spinoza's Ethics, Wittgenstein's Tractatus)
- "continuous" — a single continuous text with no clear divisions

Return ONLY a JSON object with these fields:
{
  "structureType": "<one of the types above>",
  "divisionLabel": "<UI label, e.g. 'Chapter', 'Book', 'Letter', 'Meditation', 'Part'>",
  "confidence": <number 0-1>,
  "reasoning": "<brief explanation of your classification>",
  "suggestedRestructure": <true if the parser's chapter splits look wrong or if it failed to find any>
}

No other text.`;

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
  const prompt = `You are restructuring a philosophical text into logical divisions. The work has been classified as having a "${structureType}" structure.

Your task: read the full text below and identify every logical division point. Return the complete text split into ordered chapters/sections.

Rules:
- Preserve ALL of the original text — do not summarize or truncate.
- Each division should have a descriptive title.
- For "books" structure: look for "BOOK I", "BOOK II", etc.
- For "meditations": look for numbered meditations or reflections.
- For "letters": look for salutations, letter numbers, or addressees.
- For "dialogues": look for named dialogues or dramatic scene changes.
- For "aphorisms": group related aphorisms into thematic sections.
- For "propositions": group by proposition numbers or parts.
- For "chapters": look for chapter headings, numbers, or Roman numerals.
- For "continuous": split at major thematic transitions (aim for 3-10 divisions).

Return ONLY a JSON array of objects:
[
  { "title": "...", "content": "...", "order": 1 },
  { "title": "...", "content": "...", "order": 2 },
  ...
]

No other text.

FULL TEXT:
${fullText}`;

  const response = await runQuery(prompt);
  return extractJsonArray(response) as RestructuredChapter[];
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

  const prompt = `You are a philosophy scholar generating catalog metadata for a reading platform.

Book: "${title}" by ${author}

Sample text (first ~3000 characters):
${sample}

Generate rich metadata for this work. Return ONLY a JSON object:
{
  "description": "<2-4 sentence description of the work suitable for a library catalog — what it's about, why it matters, its place in the philosophical tradition>",
  "era": "<exactly one of: Ancient, Medieval, Early Modern, Modern, Contemporary>",
  "tradition": "<primary tradition, e.g.: Western, Eastern, Islamic, Indian, Chinese, African>",
  "topics": ["<3-6 philosophical topics, e.g.: metaphysics, ethics, epistemology, logic, political philosophy, aesthetics, philosophy of mind>"],
  "categories": ["<1-3 broader categories for browsing, e.g.: Stoicism, Existentialism, Rationalism, Empiricism, Phenomenology, Pragmatism, Analytic Philosophy>"]
}

No other text.`;

  const response = await runQuery(prompt);
  return extractJsonObject<BookMetadata>(response);
}
