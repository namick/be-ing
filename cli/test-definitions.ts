#!/usr/bin/env npx tsx

/**
 * Test definition quality by processing a sample text and writing results
 * to markdown files instead of the database.
 *
 * Usage:
 *   pnpm test-definitions books/test/being-hart-3-1.md
 *   pnpm test-definitions books/test/being-hart-3-1.md --pipeline batched
 *
 * Pipelines (A/B):
 *   legacy  — sliding windows (5/3): one identify call + one in-context call
 *             per term occurrence, session-resumed (default)
 *   batched — consecutive batches of 4 sections: ONE call per batch does
 *             identification AND in-context writing together
 *
 * Output (next to the input file):
 *   output-definitions-{model}-{pipeline}.md  — all definitions (global + in-context)
 *   output-sections-{model}-{pipeline}.md     — annotated section text with links
 */

import * as fs from "fs";
import * as path from "path";
import { ClaudeAIProvider } from "../src/lib/ai/claude-provider";
import { splitTextAtBoundaries } from "./lib/split-text";
import { computeWindows } from "./lib/sliding-window";
import { verifyLinks } from "./lib/verify-links";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { GENERATE_GLOBAL_DEFINITION, interpolate } from "../src/lib/ai/prompts";

const provider = new ClaudeAIProvider();

const CLAUDE_CODE_PATH = process.env.CLAUDE_CODE_PATH || "claude";
const MODEL = process.env.CLAUDE_MODEL || "opus";
const WINDOW_SIZE = 5;
const TARGET_SIZE = 3;
const BATCH_SIZE = 4;

type Pipeline = "legacy" | "batched";

const DEFGEN_SYSTEM_PROMPT =
  "You are a philosophy encyclopedia author writing accessible definitions. " +
  "Respond with ONLY the requested text — no extra prose, no JSON, no quotes.";

async function generateGlobalDefinition(term: string): Promise<string> {
  const prompt = interpolate(GENERATE_GLOBAL_DEFINITION.template, { term });
  const start = Date.now();

  let result = "";
  for await (const msg of query({
    prompt,
    options: {
      model: MODEL,
      maxTurns: 1,
      tools: [],
      thinking: { type: "disabled" },
      effort: "low",
      settingSources: [],
      systemPrompt: DEFGEN_SYSTEM_PROMPT,
      pathToClaudeCodeExecutable: CLAUDE_CODE_PATH,
      persistSession: false,
    },
  })) {
    if (msg.type === "result" && msg.subtype === "success" && msg.result) {
      result = msg.result.trim();
    }
  }
  if (!result) throw new Error(`No result for "${term}"`);

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`  [${elapsed}s] Global def: ${term} (${result.length} chars)`);
  return result;
}

function parseArgs(argv: string[]): { inputFile: string; pipeline: Pipeline } {
  let pipeline: Pipeline = "legacy";
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--pipeline") {
      const value = argv[++i];
      if (value !== "legacy" && value !== "batched") {
        console.error(`Invalid --pipeline value: ${value} (expected: legacy | batched)`);
        process.exit(1);
      }
      pipeline = value;
    } else {
      positional.push(argv[i]);
    }
  }

  const inputFile = positional[0];
  if (!inputFile) {
    console.error("Usage: pnpm test-definitions <path-to-text-file> [--pipeline legacy|batched]");
    console.error("  e.g.: pnpm test-definitions books/test/being-hart-3-1.md --pipeline batched");
    process.exit(1);
  }

  return { inputFile, pipeline };
}

async function main() {
  const { inputFile, pipeline } = parseArgs(process.argv.slice(2));

  const rawText = fs.readFileSync(inputFile, "utf-8");
  const outputDir = path.dirname(inputFile);
  const startTime = Date.now();
  console.log(`Input: ${inputFile} (${rawText.length} chars)`);
  console.log(`Model: ${MODEL}`);
  console.log(`Pipeline: ${pipeline}`);
  console.log(`Output dir: ${outputDir}\n`);

  // Book context for the test (Hart's "The Experience of God")
  const bookContext = {
    title: "The Experience of God: Being, Consciousness, Bliss",
    author: "David Bentley Hart",
    structureType: "chapters",
  };
  const authorName = bookContext.author;

  // =========================================================================
  // Step 1: Split into sections
  // =========================================================================
  console.log("Step 1: Splitting into sections...");
  const boundaries = await provider.splitIntoSections(rawText, bookContext);
  console.log(`  AI returned ${boundaries.length} section boundaries`);

  const sections = splitTextAtBoundaries(rawText, boundaries);
  console.log(`  Split into ${sections.length} sections:`);
  for (const s of sections) {
    console.log(`    - ${s.sectionKey}: "${s.title}" (${s.content.length} chars)`);
  }

  // =========================================================================
  // Step 2: Annotate & define (legacy sliding window OR batched)
  // =========================================================================
  console.log("\nStep 2: Annotating sections with definitions...");

  const allAnnotatedSections: Array<{ sectionKey: string; markdownContent: string }> = [];
  const allDefinitions: Array<{
    term: string;
    slug: string;
    description: string;
    type: "text" | "image";
    occurrences: Array<{ sectionKey: string; inContext: string; anchorId: string }>;
  }> = [];

  // Annotate-phase AI calls. Legacy: 1 identify + 1 per term occurrence per
  // window. Batched: 1 per batch.
  let annotateAiCalls = 0;

  if (pipeline === "legacy") {
    const windows = computeWindows(sections, WINDOW_SIZE, TARGET_SIZE);
    console.log(`  Processing ${windows.length} window(s)`);

    for (let winIdx = 0; winIdx < windows.length; winIdx++) {
      const window = windows[winIdx];
      console.log(`\n  Window ${winIdx + 1}/${windows.length}: ${window.sections.length} sections, ${window.targetSectionKeys.length} targets`);
      console.log(`    Targets: ${window.targetSectionKeys.join(", ")}`);

      const result = await provider.annotateAndDefine(
        window.sections,
        window.targetSectionKeys,
        authorName,
      );

      // 1 identify call + 1 in-context call per occurrence
      annotateAiCalls += 1 + result.definitions.reduce((n, d) => n + d.occurrences.length, 0);

      console.log(`    Found ${result.terms.length} terms, ${result.definitions.length} definitions`);
      console.log(`    Annotated ${result.annotatedSections.length} sections`);

      allAnnotatedSections.push(...result.annotatedSections);
      allDefinitions.push(...result.definitions.map((d) => ({
        term: d.term,
        slug: d.slug,
        description: d.description,
        type: d.type,
        occurrences: d.occurrences,
      })));
    }
  } else {
    const batches: typeof sections[] = [];
    for (let i = 0; i < sections.length; i += BATCH_SIZE) {
      batches.push(sections.slice(i, i + BATCH_SIZE));
    }
    console.log(`  Processing ${batches.length} batch(es) of up to ${BATCH_SIZE} sections`);

    // Shared anchor counter across batches — matches production process-chapter
    // so anchor IDs stay unique for terms that recur in a later batch.
    const slugCounts = new Map<string, number>();

    for (let batchIdx = 0; batchIdx < batches.length; batchIdx++) {
      const batch = batches[batchIdx];
      console.log(`\n  Batch ${batchIdx + 1}/${batches.length}: ${batch.length} sections`);
      console.log(`    Sections: ${batch.map((s) => s.sectionKey).join(", ")}`);

      const result = await provider.annotateAndDefineBatched(batch, authorName, slugCounts);

      // One combined identify-and-define call per batch
      annotateAiCalls += 1;

      console.log(`    Found ${result.terms.length} terms, ${result.definitions.length} definitions`);
      console.log(`    Annotated ${result.annotatedSections.length} sections`);

      allAnnotatedSections.push(...result.annotatedSections);
      allDefinitions.push(...result.definitions.map((d) => ({
        term: d.term,
        slug: d.slug,
        description: d.description,
        type: d.type,
        occurrences: d.occurrences,
      })));
    }
  }

  // Verify links
  console.log("\nVerifying definition links...");
  const verification = verifyLinks(allAnnotatedSections, allDefinitions);
  if (verification.isValid) {
    console.log("  All links verified.");
  } else {
    if (verification.missingDefinitions.length > 0) {
      console.warn(`  WARNING: ${verification.missingDefinitions.length} link(s) with no matching definition`);
    }
    if (verification.unusedOccurrences.length > 0) {
      console.warn(`  WARNING: ${verification.unusedOccurrences.length} definition(s) not linked in markdown`);
    }
  }

  // =========================================================================
  // Step 3: Generate global definitions
  // =========================================================================
  const uniqueSlugs = new Map<string, string>(); // slug -> term
  for (const def of allDefinitions) {
    if (!uniqueSlugs.has(def.slug)) {
      uniqueSlugs.set(def.slug, def.term);
    }
  }

  console.log(`\nStep 3: Generating ${uniqueSlugs.size} global definitions...`);
  const globalDefs = new Map<string, string>(); // slug -> description

  for (const [slug, term] of uniqueSlugs) {
    try {
      const description = await generateGlobalDefinition(term);
      globalDefs.set(slug, description);
    } catch (error) {
      console.error(`  FAILED: ${term}: ${error}`);
      globalDefs.set(slug, `[FAILED TO GENERATE]`);
    }
  }

  // =========================================================================
  // Write output files
  // =========================================================================
  const totalElapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  const totalInContext = allDefinitions.reduce((n, d) => n + d.occurrences.length, 0);
  const timestamp = new Date().toISOString();

  // One global-definition call per unique slug. Split calls are NOT counted
  // (the provider may batch large texts internally).
  const globalDefAiCalls = uniqueSlugs.size;
  const totalAiCalls = annotateAiCalls + globalDefAiCalls;

  console.log("\nWriting output files...");

  const header = [
    `> **Model:** ${MODEL}`,
    `> **Pipeline:** ${pipeline}`,
    `> **Date:** ${timestamp}`,
    `> **Total time:** ${totalElapsed}s`,
    `> **AI calls:** ${totalAiCalls} (${annotateAiCalls} annotate + ${globalDefAiCalls} global definitions; split calls not counted)`,
    `> **Sections:** ${sections.length}`,
    `> **Unique terms:** ${uniqueSlugs.size}`,
    `> **In-context definitions:** ${totalInContext}`,
    "",
  ].join("\n");

  // Output 1: Definitions (global + in-context, in the good.md/bad.md format)
  const defLines: string[] = [header];
  for (const def of allDefinitions) {
    const globalDesc = globalDefs.get(def.slug) || def.description;

    for (const occ of def.occurrences) {
      defLines.push(def.term);
      defLines.push(globalDesc);
      defLines.push("");
      defLines.push("In this context");
      defLines.push("");
      defLines.push(occ.inContext);
      defLines.push("");
      defLines.push(`_Section: ${occ.sectionKey} | Anchor: ${occ.anchorId}_`);
      defLines.push("");
      defLines.push("---");
      defLines.push("");
    }
  }

  const defsPath = path.join(outputDir, `output-definitions-${MODEL}-${pipeline}.md`);
  fs.writeFileSync(defsPath, defLines.join("\n"));
  console.log(`  ${defsPath} (${totalInContext} definitions)`);

  // Output 2: Annotated sections
  const sectLines: string[] = [header];
  for (const section of sections) {
    const annotated = allAnnotatedSections.find((a) => a.sectionKey === section.sectionKey);
    sectLines.push(`## ${section.title}`);
    sectLines.push(`_Section key: ${section.sectionKey}_`);
    sectLines.push("");
    sectLines.push(annotated?.markdownContent || section.content);
    sectLines.push("");
    sectLines.push("---");
    sectLines.push("");
  }

  const sectPath = path.join(outputDir, `output-sections-${MODEL}-${pipeline}.md`);
  fs.writeFileSync(sectPath, sectLines.join("\n"));
  console.log(`  ${sectPath} (${sections.length} sections)`);

  // Summary
  console.log(`\nDone! (${totalElapsed}s total)`);
  console.log(`  Model: ${MODEL}`);
  console.log(`  Pipeline: ${pipeline}`);
  console.log(`  AI calls: ${totalAiCalls} (${annotateAiCalls} annotate + ${globalDefAiCalls} global definitions; split calls not counted)`);
  console.log(`  Sections: ${sections.length}`);
  console.log(`  Unique terms: ${uniqueSlugs.size}`);
  console.log(`  Total in-context definitions: ${totalInContext}`);
}

main().catch((error) => {
  console.error("Unexpected error:", error);
  process.exit(1);
});
