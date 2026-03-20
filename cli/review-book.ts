#!/usr/bin/env npx tsx

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { query } from "@anthropic-ai/claude-agent-sdk";
import type { Id } from "../convex/_generated/dataModel";
import { REVIEW_BOOK, interpolate } from "../src/lib/ai/prompts";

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
        (bd) => bd.bookTitle === book.title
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

  const reviewPrompt = interpolate(REVIEW_BOOK.template, {
    title: book.title,
    author: book.author,
    bookId,
    termSummary,
  });

  // 5. Run the review with Claude (with tools so it can look up definitions)
  let reviewResult: string | null = null;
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
        reviewResult = msg.result;
        console.log("\n=== REVIEW REPORT ===\n");
        console.log(msg.result);
        console.log("\n=== END REPORT ===");
      } else {
        console.error("Review failed:", msg.subtype);
      }
    }
  }

  // 6. Save the review to the database
  if (reviewResult) {
    // Extract the overall score — use the last "score: N/10" match since the overall score comes at the end
    const scoreMatches = [...reviewResult.matchAll(/(?:score|rating)[:\s]*(\d+(?:\.\d+)?)\s*(?:\/\s*10)?/gi)];
    const lastMatch = scoreMatches.length > 0 ? scoreMatches[scoreMatches.length - 1] : null;
    const score = lastMatch ? lastMatch[1] + "/10" : "N/A";

    await client.mutation(api.cli.saveBookReview, {
      bookId: typedBookId,
      reviewText: reviewResult,
      score,
    });
    console.log(`\nReview saved to database (score: ${score})`);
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
