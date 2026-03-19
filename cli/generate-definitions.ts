#!/usr/bin/env npx tsx

/**
 * Generate global definitions for all stub definitions in the database.
 *
 * Stub definitions are created during chapter processing with description === term.
 * This script generates proper 2-4 sentence definitions one at a time.
 *
 * Usage:
 *   pnpm generate-definitions              # Process all stubs
 *   pnpm generate-definitions --dry-run    # Show what would be processed without saving
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { GENERATE_GLOBAL_DEFINITION, interpolate } from "../src/lib/ai/prompts";

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!CONVEX_URL) {
  console.error("Missing NEXT_PUBLIC_CONVEX_URL environment variable.");
  process.exit(1);
}

const client = new ConvexHttpClient(CONVEX_URL);
const CLAUDE_CODE_PATH = process.env.CLAUDE_CODE_PATH || "claude";
const MODEL = process.env.CLAUDE_MODEL || "sonnet";
const QUERY_TIMEOUT_MS = 2 * 60 * 1000;

const SYSTEM_PROMPT =
  "You are a philosophy encyclopedia author writing accessible definitions. " +
  "Respond with ONLY the requested text — no extra prose, no JSON, no quotes.";

async function generateDefinition(term: string): Promise<string> {
  const prompt = interpolate(GENERATE_GLOBAL_DEFINITION.template, { term });
  const start = Date.now();

  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error(`Timed out generating "${term}"`)), QUERY_TIMEOUT_MS);
  });

  const queryPromise = (async () => {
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
        systemPrompt: SYSTEM_PROMPT,
        pathToClaudeCodeExecutable: CLAUDE_CODE_PATH,
        persistSession: false,
      },
    })) {
      if (msg.type === "result" && msg.subtype === "success" && msg.result) {
        result = msg.result.trim();
      }
    }
    if (!result) throw new Error(`No result for "${term}"`);
    return result;
  })();

  const definition = await Promise.race([queryPromise, timeoutPromise]);
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`  [${elapsed}s] ${term} (${definition.length} chars)`);
  return definition;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");

  console.log("Fetching stub definitions...");
  const stubs = await client.query(api.cli.getStubDefinitions, {});
  console.log(`Found ${stubs.length} stub definition(s) to generate.\n`);

  if (stubs.length === 0) {
    console.log("Nothing to do — all definitions already have descriptions.");
    return;
  }

  if (dryRun) {
    console.log("DRY RUN — would generate definitions for:");
    for (const stub of stubs) {
      console.log(`  - ${stub.term} (${stub.slug})`);
    }
    return;
  }

  let generated = 0;
  let failed = 0;

  for (let i = 0; i < stubs.length; i++) {
    const stub = stubs[i];
    console.log(`[${i + 1}/${stubs.length}] Generating: ${stub.term}`);

    try {
      const description = await generateDefinition(stub.term);

      await client.mutation(api.cli.updateDefinitionDescription, {
        definitionId: stub._id as Id<"definitions">,
        description,
      });

      generated++;
    } catch (error) {
      console.error(`  FAILED: ${error}`);
      failed++;
    }
  }

  console.log(`\nDone. Generated: ${generated}, Failed: ${failed}`);
}

main().catch((error) => {
  console.error("Unexpected error:", error);
  process.exit(1);
});
