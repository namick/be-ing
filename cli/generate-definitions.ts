#!/usr/bin/env npx tsx

/**
 * Generate global definitions for all stub definitions in the database.
 *
 * Stub definitions are created during chapter processing with description === term.
 * This script fills them in with proper 1-3 sentence definitions.
 *
 * Terms are generated in batches (~18 per AI call) so the static criteria +
 * examples prompt (~1,100 tokens) is sent once per batch instead of once per
 * term — the main cost win. Any term a batch omits or returns malformed falls
 * back to single-term generation, which is also the path used with --no-batch.
 *
 * Usage:
 *   pnpm generate-definitions              # Process all stubs (batched)
 *   pnpm generate-definitions --dry-run    # Show what would be processed without saving
 *   pnpm generate-definitions --no-batch   # Force one call per term (legacy path)
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { query } from "@anthropic-ai/claude-agent-sdk";
import {
  GENERATE_GLOBAL_DEFINITION,
  GENERATE_GLOBAL_DEFINITIONS_BATCH,
  interpolate,
} from "../src/lib/ai/prompts";
import { extractJsonArray } from "../src/lib/ai/parse-json-response";

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!CONVEX_URL) {
  console.error("Missing NEXT_PUBLIC_CONVEX_URL environment variable.");
  process.exit(1);
}

const client = new ConvexHttpClient(CONVEX_URL);
const CLAUDE_CODE_PATH = process.env.CLAUDE_CODE_PATH || "claude";
const MODEL = process.env.CLAUDE_MODEL || "opus";
const BATCH_SIZE = Number(process.env.DEFINITION_BATCH_SIZE) || 18;
const SINGLE_TIMEOUT_MS = 2 * 60 * 1000;
const BATCH_TIMEOUT_MS = 5 * 60 * 1000;

const SYSTEM_PROMPT =
  "You are a philosophy encyclopedia author writing accessible definitions. " +
  "Respond with ONLY the requested text — no extra prose, no quotes.";

const BATCH_SYSTEM_PROMPT =
  "You are a philosophy encyclopedia author writing accessible definitions. " +
  "Respond with ONLY the JSON array the user asks for — no commentary before or after it.";

interface Stub {
  _id: Id<"definitions">;
  term: string;
  slug: string;
  description: string;
}

/** Run a single Claude query with a timeout, returning the trimmed text result. */
async function runQuery(
  prompt: string,
  systemPrompt: string,
  timeoutMs: number,
  label: string,
): Promise<string> {
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error(`Timed out: ${label}`)), timeoutMs);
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
        systemPrompt,
        pathToClaudeCodeExecutable: CLAUDE_CODE_PATH,
        persistSession: false,
      },
    })) {
      if (msg.type === "result" && msg.subtype === "success" && msg.result) {
        result = msg.result.trim();
      }
    }
    if (!result) throw new Error(`No result: ${label}`);
    return result;
  })();

  return Promise.race([queryPromise, timeoutPromise]);
}

/** Generate a definition for a single term (the per-term retry + --no-batch path). */
async function generateDefinition(term: string): Promise<string> {
  const prompt = interpolate(GENERATE_GLOBAL_DEFINITION.template, { term });
  const start = Date.now();
  const definition = await runQuery(prompt, SYSTEM_PROMPT, SINGLE_TIMEOUT_MS, `single "${term}"`);
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`    [${elapsed}s] ${term} (${definition.length} chars)`);
  return definition;
}

/**
 * Generate definitions for a batch of terms in one call. Returns a map from
 * slug → description for every term the model returned with a usable definition.
 * Terms missing from the map are retried singly by the caller.
 */
async function generateDefinitionsBatch(batch: Stub[]): Promise<Map<string, string>> {
  const termList = batch.map((s) => `- "${s.term}" (slug: ${s.slug})`).join("\n");
  const prompt = interpolate(GENERATE_GLOBAL_DEFINITIONS_BATCH.template, { termList });
  const start = Date.now();
  const result = await runQuery(
    prompt,
    BATCH_SYSTEM_PROMPT,
    BATCH_TIMEOUT_MS,
    `batch of ${batch.length}`,
  );
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);

  const items = extractJsonArray(result) as Array<{
    term?: string;
    slug?: string;
    description?: string;
  }>;

  // Index by slug and by lowercased term so a returned item can be matched to
  // its stub even if the model normalizes one of the two fields slightly.
  const bySlug = new Map<string, Stub>();
  const byTerm = new Map<string, Stub>();
  for (const s of batch) {
    bySlug.set(s.slug, s);
    byTerm.set(s.term.toLowerCase(), s);
  }

  const out = new Map<string, string>();
  for (const item of items) {
    const description = (item.description ?? "").trim().replace(/^["']|["']$/g, "").trim();
    if (!description) continue;
    const stub =
      (item.slug ? bySlug.get(item.slug) : undefined) ??
      (item.term ? byTerm.get(item.term.toLowerCase()) : undefined);
    if (!stub) continue;
    // Guard against the model echoing the placeholder (description === term) back.
    if (description === stub.term) continue;
    out.set(stub.slug, description);
  }

  console.log(
    `    [${elapsed}s] batch returned ${out.size}/${batch.length} usable definition(s)`,
  );
  return out;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const noBatch = process.argv.includes("--no-batch");

  console.log("Fetching stub definitions...");
  const stubs = (await client.query(api.cli.getStubDefinitions, {})) as Stub[];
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
    const calls = noBatch ? stubs.length : Math.ceil(stubs.length / BATCH_SIZE);
    console.log(
      `\n${noBatch ? "Single-term mode" : `Batched mode (size ${BATCH_SIZE})`}: ` +
        `${stubs.length} term(s) in ${calls} AI call(s).`,
    );
    return;
  }

  let generated = 0;
  let failed = 0;
  let retries = 0;

  // Generate one term singly and persist it. Used both for --no-batch and as
  // the fallback for any term a batch omits or returns malformed.
  async function fillSingle(stub: Stub): Promise<void> {
    try {
      const description = await generateDefinition(stub.term);
      await client.mutation(api.cli.updateDefinitionDescription, {
        definitionId: stub._id,
        description,
      });
      generated++;
    } catch (error) {
      console.error(`    FAILED: ${stub.term}: ${error}`);
      failed++;
    }
  }

  if (noBatch) {
    for (let i = 0; i < stubs.length; i++) {
      console.log(`[${i + 1}/${stubs.length}] Generating: ${stubs[i].term}`);
      await fillSingle(stubs[i]);
    }
  } else {
    const batches: Stub[][] = [];
    for (let i = 0; i < stubs.length; i += BATCH_SIZE) {
      batches.push(stubs.slice(i, i + BATCH_SIZE));
    }

    for (let b = 0; b < batches.length; b++) {
      const batch = batches[b];
      console.log(
        `[batch ${b + 1}/${batches.length}] Generating ${batch.length} definition(s)...`,
      );

      let bySlug = new Map<string, string>();
      try {
        bySlug = await generateDefinitionsBatch(batch);
      } catch (error) {
        console.error(
          `    Batch failed (${error}); retrying all ${batch.length} term(s) singly.`,
        );
      }

      for (const stub of batch) {
        const description = bySlug.get(stub.slug);
        if (description) {
          try {
            await client.mutation(api.cli.updateDefinitionDescription, {
              definitionId: stub._id,
              description,
            });
            generated++;
          } catch (error) {
            console.error(`    FAILED to save ${stub.term}: ${error}`);
            failed++;
          }
        } else {
          // Missing from or malformed in the batch response — retry singly.
          console.log(`    ↳ retrying "${stub.term}" singly (not in batch result)`);
          retries++;
          await fillSingle(stub);
        }
      }
    }
  }

  console.log(
    `\nDone. Generated: ${generated}, Failed: ${failed}` +
      (retries ? `, Single-term retries: ${retries}` : ""),
  );
}

main().catch((error) => {
  console.error("Unexpected error:", error);
  process.exit(1);
});
