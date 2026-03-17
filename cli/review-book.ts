#!/usr/bin/env npx tsx

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { query } from "@anthropic-ai/claude-agent-sdk";
import type { Id } from "../convex/_generated/dataModel";

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!CONVEX_URL) {
  console.error("Missing NEXT_PUBLIC_CONVEX_URL");
  process.exit(1);
}

const client = new ConvexHttpClient(CONVEX_URL);
const MODEL = process.env.CLAUDE_MODEL || "sonnet";
const CLAUDE_CODE_PATH = process.env.CLAUDE_CODE_PATH || "claude";

async function reviewBook(bookId: string) {
  const typedBookId = bookId as Id<"books">;

  // 1. Fetch book
  console.log(`Fetching book: ${bookId}`);
  const book = await client.query(api.books.getById, { bookId: typedBookId });
  if (!book) {
    console.error("Book not found");
    process.exit(1);
  }
  console.log(`  Title: "${book.title}" by ${book.author}`);

  // 2. Fetch all terms for this book via the lookup query
  const terms = await client.query(api.lookup.getBookTerms, { bookId: typedBookId });
  console.log(`  Terms: ${terms.length}`);

  if (terms.length === 0) {
    console.log("No terms found. Process some chapters first.");
    process.exit(0);
  }

  // 3. For each term, fetch the full global definition
  const termDetails: Array<{
    term: string;
    slug: string;
    globalDescription: string;
    bookDescription?: string;
    occurrenceCount: number;
  }> = [];

  for (const t of terms) {
    const def = await client.query(api.lookup.getGlobalDefinition, { slug: t.slug });
    if (def) {
      const bookDef = def.bookDefinitions.find(
        (bd: any) => bd.bookTitle === book.title
      );
      termDetails.push({
        term: t.term,
        slug: t.slug,
        globalDescription: def.description,
        bookDescription: bookDef?.description,
        occurrenceCount: t.count,
      });
    }
  }

  // 4. Build the review prompt
  const termSummary = termDetails
    .map((t) => {
      let entry = `TERM: ${t.term} (${t.slug}) — ${t.occurrenceCount} occurrence(s)\n`;
      entry += `  Global: ${t.globalDescription.slice(0, 200)}...\n`;
      if (t.bookDescription) {
        entry += `  Book-level: ${t.bookDescription}\n`;
      } else {
        entry += `  Book-level: (none)\n`;
      }
      return entry;
    })
    .join("\n");

  console.log(`\n--- Reviewing ${termDetails.length} terms with AI ---\n`);

  const reviewPrompt = `You are reviewing the definitions for the book "${book.title}" by ${book.author} on a philosophy reading platform.

This platform has three layers of definitions:
1. GLOBAL: A neutral, modern, commonly-understood definition. Should be accessible to an 8th grader but respected by college students. Must NOT be biased toward any specific author.
2. BOOK-LEVEL: How this specific author uses the term in this specific book. Only needed when the author's usage differs from the modern standard.
3. IN-CONTEXT: What the author means in a specific passage (not shown here — we're reviewing the first two layers).

You can look up full definition details with:
  npx tsx cli/lib/lookup.ts definition <slug>

You can see all terms for this book with:
  npx tsx cli/lib/lookup.ts book-terms ${bookId}

Review the following definitions for:
1. ACCURACY: Are the global definitions correct and neutral?
2. CONSISTENCY: Are they consistent across the book? Does the same concept get described the same way?
3. BIAS: Are any global definitions biased toward this specific author rather than being truly global?
4. MISSING BOOK-LEVEL: Should any terms have a book-level definition that currently don't?
5. UNNECESSARY BOOK-LEVEL: Do any terms have a book-level definition that isn't needed (author uses the standard meaning)?
6. ACCESSIBILITY: Would an 8th grader understand the global definitions?

TERMS TO REVIEW:

${termSummary}

Look up specific terms as needed for more detail. Then provide a structured report with:
- Issues found (with severity: high/medium/low)
- Specific suggestions for fixes
- Overall quality score (1-10)

Return your report as plain text, not JSON.`;

  // 5. Run the review with Claude (with tools so it can look up definitions)
  for await (const msg of query({
    prompt: reviewPrompt,
    options: {
      model: MODEL,
      maxTurns: 20,
      pathToClaudeCodeExecutable: CLAUDE_CODE_PATH,
      allowedTools: ["Bash"],
    },
  })) {
    if (msg.type === "result") {
      if (msg.subtype === "success" && msg.result) {
        console.log("\n=== REVIEW REPORT ===\n");
        console.log(msg.result);
        console.log("\n=== END REPORT ===");
      } else {
        console.error("Review failed:", msg.subtype);
      }
    }
  }
}

// Parse args
const bookId = process.argv[2];
if (!bookId) {
  console.error("Usage: pnpm review-book <bookId>");
  process.exit(1);
}

reviewBook(bookId).catch((err) => {
  console.error("Review failed:", err);
  process.exit(1);
});
