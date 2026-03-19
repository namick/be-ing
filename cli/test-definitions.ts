#!/usr/bin/env npx tsx

/**
 * Test definition quality by processing a sample text and writing results
 * to markdown files instead of the database.
 *
 * Usage:
 *   pnpm test-definitions books/test/being-hart-3-1.md
 *
 * Output:
 *   books/test/output-definitions.md  — all definitions (global + in-context)
 *   books/test/output-sections.md     — annotated section text with links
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

async function main() {
  const inputFile = process.argv[2];
  if (!inputFile) {
    console.error("Usage: pnpm test-definitions <path-to-text-file>");
    console.error("  e.g.: pnpm test-definitions books/test/being-hart-3-1.md");
    process.exit(1);
  }

  const rawText = fs.readFileSync(inputFile, "utf-8");
  const outputDir = path.dirname(inputFile);
  const startTime = Date.now();
  console.log(`Input: ${inputFile} (${rawText.length} chars)`);
  console.log(`Model: ${MODEL}`);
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
  // Step 2: Annotate & define (sliding window)
  // =========================================================================
  console.log("\nStep 2: Annotating sections with definitions...");
  const windows = computeWindows(sections, WINDOW_SIZE, TARGET_SIZE);
  console.log(`  Processing ${windows.length} window(s)`);

  const allAnnotatedSections: Array<{ sectionKey: string; markdownContent: string }> = [];
  const allDefinitions: Array<{
    term: string;
    slug: string;
    description: string;
    type: "text" | "image";
    occurrences: Array<{ sectionKey: string; inContext: string; anchorId: string }>;
  }> = [];

  for (let winIdx = 0; winIdx < windows.length; winIdx++) {
    const window = windows[winIdx];
    console.log(`\n  Window ${winIdx + 1}/${windows.length}: ${window.sections.length} sections, ${window.targetSectionKeys.length} targets`);
    console.log(`    Targets: ${window.targetSectionKeys.join(", ")}`);

    const result = await provider.annotateAndDefine(
      window.sections,
      window.targetSectionKeys,
      authorName,
    );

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

  console.log("\nWriting output files...");

  const header = [
    `> **Model:** ${MODEL}`,
    `> **Date:** ${timestamp}`,
    `> **Total time:** ${totalElapsed}s`,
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

  const defsPath = path.join(outputDir, `output-definitions-${MODEL}.md`);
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

  const sectPath = path.join(outputDir, `output-sections-${MODEL}.md`);
  fs.writeFileSync(sectPath, sectLines.join("\n"));
  console.log(`  ${sectPath} (${sections.length} sections)`);

  // Summary
  console.log(`\nDone! (${totalElapsed}s total)`);
  console.log(`  Model: ${MODEL}`);
  console.log(`  Sections: ${sections.length}`);
  console.log(`  Unique terms: ${uniqueSlugs.size}`);
  console.log(`  Total in-context definitions: ${totalInContext}`);
}

main().catch((error) => {
  console.error("Unexpected error:", error);
  process.exit(1);
});
