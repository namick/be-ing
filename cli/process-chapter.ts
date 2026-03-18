#!/usr/bin/env npx tsx

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { ClaudeAIProvider } from "../src/lib/ai/claude-provider";
import type { Id } from "../convex/_generated/dataModel";
import { verifyLinks } from "./lib/verify-links";

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!CONVEX_URL) {
  console.error("Missing NEXT_PUBLIC_CONVEX_URL environment variable.");
  console.error("Set it in .env.local or export it before running this script.");
  process.exit(1);
}

const client = new ConvexHttpClient(CONVEX_URL);
const provider = new ClaudeAIProvider();

async function processChapter(chapterId: string) {
  const typedChapterId = chapterId as Id<"chapters">;

  // 1. Fetch chapter data and book info
  console.log(`Fetching chapter: ${chapterId}`);
  const chapter = await client.query(api.cli.getChapterForProcessing, {
    chapterId: typedChapterId,
  });
  console.log(`  Title: "${chapter.title}"`);
  console.log(`  Raw text length: ${chapter.rawText.length} characters`);

  const book = await client.query(api.books.getById, {
    bookId: chapter.bookId,
  });
  if (!book) {
    throw new Error(`Book not found for bookId: ${chapter.bookId}`);
  }
  const authorName = book.author;
  console.log(`  Author: "${authorName}"`);

  // 2. Reset if already processed (re-run scenario)
  if (chapter.status !== "draft") {
    console.log(`  Status is "${chapter.status}" — resetting to draft before reprocessing...`);
    await client.mutation(api.cli.resetChapter, { chapterId: typedChapterId });
  }

  // 3. Start a processing job
  console.log("\nStarting processing job...");
  const jobId = await client.mutation(api.cli.startProcessing, {
    chapterId: typedChapterId,
    requestedBy: "cli",
  });
  console.log(`  Job ID: ${jobId}`);

  try {
    // 3. Split into sections
    console.log("\nStep 1/4: Splitting into sections...");
    const sections = await provider.splitIntoSections(chapter.rawText);
    console.log(`  Found ${sections.length} sections`);
    for (const s of sections) {
      console.log(`    - ${s.sectionKey}: "${s.title}"`);
    }

    // 4. Identify terms
    console.log("\nStep 2/4: Identifying terms...");
    const terms = await provider.identifyTerms(sections);
    console.log(`  Found ${terms.length} terms`);
    for (const t of terms) {
      const occCount = t.occurrences?.length ?? 1;
      console.log(`    - ${t.term} (${t.slug}) — ${occCount} occurrence(s)`);
    }

    // 5. Generate definitions
    console.log("\nStep 3/4: Generating definitions...");
    const rawDefinitions = await provider.generateDefinitions(terms, sections, authorName, chapter.bookId);
    const definitions = rawDefinitions.filter((d) => {
      if (!d.term || !d.slug || !Array.isArray(d.occurrences)) {
        console.warn(`  ⚠ Skipping malformed definition (missing term/slug/occurrences): ${JSON.stringify(d).slice(0, 80)}`);
        return false;
      }
      return true;
    });
    console.log(`  Generated ${definitions.length} definitions`);
    for (const d of definitions) {
      console.log(
        `    - ${d.term}: ${d.occurrences.length} occurrence(s)`,
      );
    }

    // 5b. Verify definition links
    console.log("\nVerifying definition links...");
    const verification = verifyLinks(sections, definitions);
    if (verification.isValid) {
      console.log("  All definition links verified successfully.");
    } else {
      if (verification.missingDefinitions.length > 0) {
        console.warn(`  WARNING: ${verification.missingDefinitions.length} link(s) in markdown with no matching definition:`);
        for (const m of verification.missingDefinitions) {
          console.warn(`    - [${m.linkText}](#${m.anchorId}) in section "${m.sectionKey}"`);
        }
      }
      if (verification.unusedOccurrences.length > 0) {
        console.warn(`  WARNING: ${verification.unusedOccurrences.length} definition occurrence(s) not linked in markdown:`);
        for (const u of verification.unusedOccurrences) {
          console.warn(`    - ${u.term} (${u.anchorId}) in section "${u.sectionKey}"`);
        }
      }
    }

    // 6. Suggest video matches
    console.log("\nStep 4/4: Matching videos...");
    const videoLibrary = await client.query(
      api.cli.getVideoLibraryForProcessing,
      {},
    );
    console.log(`  Video library has ${videoLibrary.length} videos`);
    const videoMatches = await provider.suggestVideoMatches(
      sections,
      videoLibrary,
    );
    if (videoMatches.length > 0) {
      for (const m of videoMatches) {
        console.log(
          `    - ${m.sectionKey} -> ${m.videoId} (confidence: ${m.confidence})`,
        );
      }
    } else {
      console.log("  No video matches (library may be empty)");
    }

    // 7. Save results to Convex
    console.log("\nSaving results to Convex...");
    await client.mutation(api.processing.saveProcessingResults, {
      chapterId: typedChapterId,
      jobId,
      bookId: chapter.bookId,
      sections: sections.map((s) => ({
        sectionKey: s.sectionKey,
        title: s.title,
        description: s.description,
        markdownContent: s.markdownContent,
      })),
      definitions: definitions.map((d) => ({
        term: d.term,
        slug: d.slug,
        description: d.description,
        bookDescription: d.bookDescription || undefined,
        type: d.type,
        occurrences: d.occurrences.map((o) => ({
          sectionKey: o.sectionKey,
          inContext: o.inContext,
          anchorId: o.anchorId,
        })),
      })),
    });

    console.log("\nProcessing complete! Chapter is now in 'review' status.");
  } catch (error) {
    console.error("\nProcessing failed:", error);
    // We can't call internal mutations from the client, so we log the error.
    // The job will remain in its last status.
    process.exit(1);
  }
}

// Parse args
const chapterId = process.argv[2];
if (!chapterId) {
  console.error("Usage: pnpm process-chapter <chapterId>");
  console.error("");
  console.error("  chapterId: The Convex document ID for the chapter to process");
  console.error("");
  console.error("Environment variables:");
  console.error("  NEXT_PUBLIC_CONVEX_URL  - Your Convex deployment URL");
  console.error("  CLAUDE_CODE_PATH       - Path to claude executable (default: 'claude')");
  console.error("  CLAUDE_MODEL           - Model to use (default: 'sonnet')");
  process.exit(1);
}

processChapter(chapterId).catch((error) => {
  console.error("Unexpected error:", error);
  process.exit(1);
});
