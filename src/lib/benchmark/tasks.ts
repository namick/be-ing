/**
 * Benchmark task registry.
 *
 * For each benchmarkable prompt id, this declares how to run it faithfully:
 * which input kinds it accepts, the EXACT system prompt and maxTurns production
 * uses, and how to assemble the template vars from the chosen input. Keeping this
 * here (rather than re-deriving it per trigger) means the route handler and the
 * CLI run identical, production-faithful benchmarks.
 *
 * System prompts / maxTurns are mirrored from production:
 *   - split-into-sections, identify-and-define run through
 *     src/lib/ai/claude-provider.ts → runQuery, which uses
 *     ANNOTATION_SYSTEM_PROMPT and maxTurns: 1 (NOT the PromptDefinition.maxTurns
 *     of 3 — runQuery hardcodes 1).
 *   - generate-global-definition runs through cli/generate-definitions.ts, which
 *     uses its own encyclopedia-author system prompt and maxTurns: 1.
 */

import type { Fixture } from "./fixtures";

// Replicated from src/lib/ai/claude-provider.ts (ANNOTATION_SYSTEM_PROMPT is a
// module-local const there, so it is copied verbatim rather than imported).
const ANNOTATION_SYSTEM_PROMPT =
  "You are a philosophy text annotator for a reading platform. " +
  "Respond with ONLY the requested format — no extra prose.";

// Replicated from cli/generate-definitions.ts (SYSTEM_PROMPT, single-term path).
const DEFINITION_SYSTEM_PROMPT =
  "You are a philosophy encyclopedia author writing accessible definitions. " +
  "Respond with ONLY the requested text — no extra prose, no quotes.";

export type BenchmarkInputKind = "chapter" | "book" | "fixture";

type ChapterCtx = {
  rawText: string;
  book: { title: string; author: string; structureType?: string };
};

type BookCtx = {
  title: string;
  author: string;
  structureType?: string;
  sampleText?: string;
};

export type BenchmarkTaskContext = {
  chapter?: ChapterCtx;
  book?: BookCtx;
  fixture?: Fixture;
};

export type BenchmarkTask = {
  promptId: string;
  validInputKinds: BenchmarkInputKind[];
  systemPrompt?: string;
  maxTurns: number;
  buildVars: (ctx: BenchmarkTaskContext) => Record<string, string>;
};

/**
 * Extract a short surname from a full author name.
 * Mirrors shortAuthorName() in src/lib/ai/claude-provider.ts.
 *   "Nietzsche, Friedrich Wilhelm" → "Nietzsche"
 *   "David Bentley Hart" → "Hart"
 */
function shortAuthorName(fullName: string): string {
  if (fullName.includes(",")) return fullName.split(",")[0].trim();
  const parts = fullName.trim().split(/\s+/);
  return parts[parts.length - 1];
}

export const TASKS: Record<string, BenchmarkTask> = {
  // ── Chapter splitting ─────────────────────────────────────────────────────
  "split-into-sections": {
    promptId: "split-into-sections",
    validInputKinds: ["chapter", "fixture"],
    systemPrompt: ANNOTATION_SYSTEM_PROMPT,
    maxTurns: 1,
    buildVars: (ctx) => {
      if (ctx.fixture) return ctx.fixture.vars;
      if (!ctx.chapter) {
        throw new Error("split-into-sections requires a chapter or fixture");
      }
      return {
        bookTitle: ctx.chapter.book.title,
        author: ctx.chapter.book.author,
        structureType: ctx.chapter.book.structureType || "chapters",
        rawText: ctx.chapter.rawText,
      };
    },
  },

  // ── Batched annotation (identify terms + write in-context defs) ────────────
  "identify-and-define": {
    promptId: "identify-and-define",
    validInputKinds: ["chapter", "fixture"],
    systemPrompt: ANNOTATION_SYSTEM_PROMPT,
    maxTurns: 1,
    buildVars: (ctx) => {
      if (ctx.fixture) return ctx.fixture.vars;
      if (!ctx.chapter) {
        throw new Error("identify-and-define requires a chapter or fixture");
      }
      // Production builds sectionContent from already-split sections as
      // "[sectionKey]:\n<content>" blocks. For a raw-chapter benchmark we send
      // the chapter as a single section block — same shape, one entry.
      const sectionContent = `[chapter]:\n${ctx.chapter.rawText}`;
      return {
        authorShortName: shortAuthorName(ctx.chapter.book.author),
        sectionContent,
      };
    },
  },

  // ── Global definition quality (fixture-driven) ────────────────────────────
  "generate-global-definition": {
    promptId: "generate-global-definition",
    validInputKinds: ["fixture"],
    systemPrompt: DEFINITION_SYSTEM_PROMPT,
    maxTurns: 1,
    buildVars: (ctx) => {
      if (!ctx.fixture) {
        throw new Error("generate-global-definition requires a fixture");
      }
      return ctx.fixture.vars;
    },
  },
};

export function getTask(promptId: string): BenchmarkTask | undefined {
  return TASKS[promptId];
}
