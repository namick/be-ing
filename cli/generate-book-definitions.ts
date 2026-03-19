#!/usr/bin/env npx tsx

/**
 * Generate book-level definitions for terms where an author's usage
 * significantly differs from the modern standard philosophical meaning.
 *
 * For each term in a book, the AI assesses whether a book-level definition
 * is needed. It only generates one when the author's usage is genuinely
 * different — not just a matter of emphasis or rhetorical style.
 *
 * Usage:
 *   pnpm generate-book-definitions <bookId>
 *   pnpm generate-book-definitions <bookId> --dry-run
 */

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { query as sdkQuery } from "@anthropic-ai/claude-agent-sdk";
import { ASSESS_BOOK_DEFINITION, interpolate } from "../src/lib/ai/prompts";
import { shortAuthorName } from "../src/lib/ai/claude-provider";
import { extractJsonObject } from "../src/lib/ai/parse-json-response";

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
  "You are a philosophy scholar assessing how specific authors use philosophical terms. " +
  "Respond with ONLY the requested JSON format.";

async function assessTerm(
  term: string,
  bookTitle: string,
  authorShort: string,
  globalDescription: string,
  sampleContexts: string[],
): Promise<{ needed: boolean; description?: string; reason?: string }> {
  const prompt = interpolate(ASSESS_BOOK_DEFINITION.template, {
    term,
    bookTitle,
    authorShortName: authorShort,
    globalDescription,
    sampleContexts: sampleContexts
      .map((c, i) => `${i + 1}. ${c}`)
      .join("\n"),
  });

  const start = Date.now();

  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error(`Timed out assessing "${term}"`)), QUERY_TIMEOUT_MS);
  });

  const queryPromise = (async () => {
    let result = "";
    for await (const msg of sdkQuery({
      prompt,
      options: {
        model: MODEL,
        maxTurns: 1,
        tools: [],
        thinking: { type: "disabled" },
        effort: "high",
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

  const rawResult = await Promise.race([queryPromise, timeoutPromise]);
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);

  const parsed = extractJsonObject(rawResult);
  if (parsed.needed) {
    console.log(`  [${elapsed}s] ${term} — NEEDS book definition`);
    return { needed: true, description: parsed.description as string };
  } else {
    console.log(`  [${elapsed}s] ${term} — standard usage (${parsed.reason})`);
    return { needed: false, reason: parsed.reason as string };
  }
}

async function main() {
  const bookId = process.argv[2];
  const dryRun = process.argv.includes("--dry-run");

  if (!bookId) {
    console.error("Usage: pnpm generate-book-definitions <bookId> [--dry-run]");
    process.exit(1);
  }

  console.log("Fetching book terms...");
  const data = await client.query(api.cli.getBookTermsForDefinitions, {
    bookId: bookId as Id<"books">,
  });

  const authorShort = shortAuthorName(data.bookAuthor);
  console.log(`Book: "${data.bookTitle}" by ${authorShort}`);
  console.log(`Found ${data.terms.length} term(s) to assess.\n`);

  // Skip terms that are still stubs (no real global definition yet)
  const termsWithDefinitions = data.terms.filter(
    (t) => t.globalDescription !== t.term,
  );
  const stubs = data.terms.filter((t) => t.globalDescription === t.term);

  if (stubs.length > 0) {
    console.log(`Skipping ${stubs.length} stub(s) — run generate-definitions first.`);
  }

  // Skip terms that already have book definitions
  const termsToAssess = termsWithDefinitions.filter((t) => !t.hasBookDef);
  const alreadyDone = termsWithDefinitions.filter((t) => t.hasBookDef);

  if (alreadyDone.length > 0) {
    console.log(`Skipping ${alreadyDone.length} term(s) that already have book definitions.`);
  }

  console.log(`Assessing ${termsToAssess.length} term(s)...\n`);

  if (termsToAssess.length === 0) {
    console.log("Nothing to do.");
    return;
  }

  if (dryRun) {
    console.log("DRY RUN — would assess:");
    for (const t of termsToAssess) {
      console.log(`  - ${t.term}: "${t.globalDescription.slice(0, 80)}..."`);
    }
    return;
  }

  let created = 0;
  let skipped = 0;
  let failed = 0;

  for (let i = 0; i < termsToAssess.length; i++) {
    const term = termsToAssess[i];
    console.log(`[${i + 1}/${termsToAssess.length}] Assessing: ${term.term}`);

    try {
      const result = await assessTerm(
        term.term,
        data.bookTitle,
        authorShort,
        term.globalDescription,
        term.sampleContexts,
      );

      if (result.needed && result.description) {
        await client.mutation(api.cli.saveBookDefinition, {
          definitionId: term.definitionId as Id<"definitions">,
          bookId: bookId as Id<"books">,
          description: result.description,
        });
        created++;
      } else {
        skipped++;
      }
    } catch (error) {
      console.error(`  FAILED: ${error}`);
      failed++;
    }
  }

  console.log(`\nDone. Created: ${created}, Skipped (standard usage): ${skipped}, Failed: ${failed}`);
}

main().catch((error) => {
  console.error("Unexpected error:", error);
  process.exit(1);
});
