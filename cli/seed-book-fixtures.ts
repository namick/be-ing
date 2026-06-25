#!/usr/bin/env npx tsx

/**
 * Generate book-derived benchmark fixtures (CLI).
 *
 * Some fixtures use an EXCERPT of a real, PUBLIC-DOMAIN work as their input.
 * Rather than hand-transcribe that text (slow, error-prone, and unnecessary), we
 * pull the source chapter straight from Convex, slice a self-contained excerpt
 * between two short markers, assemble the fixture vars, and write the result to
 * `src/lib/benchmark/book-fixtures.json`. That JSON is version-controlled and is
 * loaded — alongside the hand-authored FIXTURES array — by `pnpm seed-fixtures`.
 *
 * This script only WRITES the JSON; it does not touch the DB. Run it, then run
 * `pnpm seed-fixtures` to push everything into `benchmarkFixtures`.
 *
 * The source texts (Laozi's Tao Teh King, Descartes' Meditations, Plato's
 * Phaedo) are all in the public domain.
 *
 * Usage:
 *   pnpm seed-book-fixtures           # read from the dev deployment, write JSON
 *   pnpm seed-book-fixtures --prod    # read from prod instead
 */

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { ALL_PROMPTS, extractPlaceholders } from "../src/lib/ai/prompts";
import { resolveConvexTarget, confirmProd } from "./lib/convex-target";

const target = resolveConvexTarget(process.argv);
const client = new ConvexHttpClient(target.url);

const OUT_PATH = join(process.cwd(), "src/lib/benchmark/book-fixtures.json");

type FixtureRow = {
  slug: string;
  promptId: string;
  suite: string;
  label: string;
  vars: Record<string, string>;
};

/**
 * One source = one fixture. `bookId` + `chapterOrder` locate the source chapter
 * in Convex; `startMarker`/`endMarker` (short, unique substrings) bound the
 * excerpt. We never paste the body text here — only the markers needed to find
 * it. `build()` turns the extracted excerpt into the task's template vars.
 */
type Source = {
  slug: string;
  suite: string;
  promptId: string;
  label: string;
  bookId: string;
  chapterOrder: number;
  startMarker: string;
  endMarker: string;
  build: (excerpt: string) => Record<string, string>;
};

const SOURCES: Source[] = [
  // ── split-into-sections: { bookTitle, author, structureType, rawText } ──────
  {
    slug: "split-tao-teh-king-v1",
    suite: "structure",
    promptId: "split-into-sections",
    label:
      "Split into sections: Tao Teh King, opening chapters (Legge tr., public domain)",
    bookId: "j57afw2fjzbebss1revhy5ctfn836sys",
    chapterOrder: 2,
    startMarker: "1. The Tao that can be trodden",
    endMarker: "such ends are realised?",
    build: (rawText) => ({
      bookTitle: "The Tao Teh King",
      author: "Laozi",
      structureType: "aphorisms",
      rawText,
    }),
  },
  {
    slug: "split-descartes-meditation-i-v1",
    suite: "structure",
    promptId: "split-into-sections",
    label:
      "Split into sections: Descartes, Meditation I opening (1680 Eng. tr., public domain)",
    bookId: "j57b614e5c2c0k6wdwdhww16zx837yv4",
    chapterOrder: 2,
    startMarker: "Some years past I perceived",
    endMarker: "almost perswades me that I am asleep.",
    build: (rawText) => ({
      bookTitle: "Six Metaphysical Meditations",
      author: "Descartes, René",
      structureType: "meditations",
      rawText,
    }),
  },

  // ── identify-and-define: { authorShortName, sectionContent } ────────────────
  {
    slug: "iad-phaedo-immortality-v1",
    suite: "definitions",
    promptId: "identify-and-define",
    label:
      "Identify & define: Plato's Phaedo, on the immortality of the soul (Jowett, public domain)",
    bookId: "j579qg28frm0s0dtd7yva3wj81837vhn",
    chapterOrder: 3,
    startMarker: "The doctrine of the immortality of the soul",
    endMarker:
      "we must not become misologists because arguments are apt to be deceivers.",
    build: (excerpt) => ({
      authorShortName: "Plato",
      sectionContent: `[immortality-of-the-soul]:\n${excerpt}`,
    }),
  },
];

/**
 * De-wrap hard-wrapped prose: join lines within a paragraph back into one line,
 * keep blank-line paragraph breaks. Makes excerpts clean and marker-matching
 * robust to the source's line wrapping.
 */
function cleanProse(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, " ").replace(/[ \t]+/g, " ").trim())
    .filter((p) => p.length > 0)
    .join("\n\n");
}

function extractExcerpt(
  cleaned: string,
  start: string,
  end: string,
  slug: string,
): string {
  const startIdx = cleaned.indexOf(start);
  if (startIdx === -1) {
    throw new Error(`[${slug}] start marker not found: "${start}"`);
  }
  const endIdx = cleaned.indexOf(end, startIdx);
  if (endIdx === -1) {
    throw new Error(`[${slug}] end marker not found after start: "${end}"`);
  }
  return cleaned.slice(startIdx, endIdx + end.length).trim();
}

function assertVarsMatchTemplate(row: FixtureRow): void {
  const prompt = ALL_PROMPTS.find((p) => p.id === row.promptId);
  if (!prompt) throw new Error(`[${row.slug}] unknown promptId "${row.promptId}"`);
  const required = extractPlaceholders(prompt.template);
  const missing = required.filter((name) => !(name in row.vars));
  if (missing.length > 0) {
    throw new Error(
      `[${row.slug}] vars missing template placeholders: ${missing.join(", ")}`,
    );
  }
}

async function main() {
  await confirmProd(target, process.argv);

  const rows: FixtureRow[] = [];
  for (const src of SOURCES) {
    const chapters = await client.query(api.chapters.listByBook, {
      bookId: src.bookId as Id<"books">,
    });
    const chapter = chapters.find((c) => c.order === src.chapterOrder);
    if (!chapter?.rawText) {
      throw new Error(
        `[${src.slug}] no chapter at order ${src.chapterOrder} with rawText (book ${src.bookId})`,
      );
    }

    const cleaned = cleanProse(chapter.rawText);
    const excerpt = extractExcerpt(
      cleaned,
      src.startMarker,
      src.endMarker,
      src.slug,
    );
    const row: FixtureRow = {
      slug: src.slug,
      promptId: src.promptId,
      suite: src.suite,
      label: src.label,
      vars: src.build(excerpt),
    };
    assertVarsMatchTemplate(row);
    rows.push(row);
  }

  writeFileSync(OUT_PATH, JSON.stringify(rows, null, 2) + "\n");

  // Log metadata only — never the excerpt text itself.
  console.log(`Wrote ${rows.length} book fixture(s) to ${OUT_PATH}:`);
  for (const r of rows) {
    const chars = Object.values(r.vars).reduce((n, v) => n + v.length, 0);
    console.log(`  ${r.slug.padEnd(34)} ${r.promptId.padEnd(22)} ~${chars} chars`);
  }
  console.log("\nNext: run `pnpm seed-fixtures` to load them into Convex.");
}

main().catch((error) => {
  console.error("Generate failed:", error);
  process.exit(1);
});
