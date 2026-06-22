#!/usr/bin/env npx tsx

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { createAIProvider } from "../src/lib/ai/provider-factory";
import type { Id } from "../convex/_generated/dataModel";
import { splitTextAtBoundaries } from "./lib/split-text";
import { verifyLinks } from "./lib/verify-links";
import { readChapterText } from "./lib/cache";
import { resolveConvexTarget, confirmProd } from "./lib/convex-target";

// Targets dev by default; pass --prod to write to the prod deployment.
const target = resolveConvexTarget(process.argv);
const client = new ConvexHttpClient(target.url);

// Provider/model are selectable via --provider/--model flags (set on env so the
// runner factory picks them up) or the LLM_PROVIDER/LLM_MODEL env vars.
const providerFlagIdx = process.argv.indexOf("--provider");
if (providerFlagIdx !== -1 && process.argv[providerFlagIdx + 1]) {
  process.env.LLM_PROVIDER = process.argv[providerFlagIdx + 1];
}
const modelFlagIdx = process.argv.indexOf("--model");
if (modelFlagIdx !== -1 && process.argv[modelFlagIdx + 1]) {
  process.env.LLM_MODEL = process.argv[modelFlagIdx + 1];
}
const provider = createAIProvider(
  process.env.LLM_PROVIDER ?? "claude",
  process.env.LLM_MODEL,
);

const BATCH_SIZE = 4;     // sections per AI call — one combined identify-and-define call per batch

async function processChapter(chapterId: string) {
  await confirmProd(target, process.argv);
  const typedChapterId = chapterId as Id<"chapters">;

  // 1. Fetch chapter data and book info (use local cache for rawText when available)
  console.log(`Fetching chapter: ${chapterId}`);
  const cachedText = readChapterText(chapterId);
  let chapter: { _id: typeof typedChapterId; bookId: Id<"books">; title: string; slug: string; rawText: string; status: string; chapterType: string };
  if (cachedText) {
    console.log("  Using cached rawText (local file)");
    const meta = await client.query(api.cli.getChapterMetadata, {
      chapterId: typedChapterId,
    });
    chapter = { ...meta, rawText: cachedText };
  } else {
    console.log("  Cache miss — fetching rawText from Convex");
    chapter = await client.query(api.cli.getChapterForProcessing, {
      chapterId: typedChapterId,
    });
  }
  console.log(`  Title: "${chapter.title}"`);
  console.log(`  Chapter type: ${chapter.chapterType}`);
  console.log(`  Raw text length: ${chapter.rawText.length} characters`);

  if (chapter.chapterType !== "content") {
    console.error(`\nError: This chapter is "${chapter.chapterType}" — only content chapters should be processed.`);
    console.error("Front matter, back matter, and other supplementary chapters are displayed as-is without definitions.");
    process.exit(1);
  }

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
    // =========================================================================
    // Step 1: Split chapter into sections (AI returns boundaries, code splits)
    // =========================================================================
    console.log("\nStep 1/3: Splitting into sections...");
    const boundaries = await provider.splitIntoSections(chapter.rawText, {
      title: book.title,
      author: book.author,
      structureType: book.structureType,
    });
    console.log(`  AI returned ${boundaries.length} section boundaries`);

    // Code splits the actual text at the boundary markers
    const sections = splitTextAtBoundaries(chapter.rawText, boundaries);
    console.log(`  Split into ${sections.length} sections`);
    for (const s of sections) {
      console.log(`    - ${s.sectionKey}: "${s.title}" (${s.content.length} chars)`);
    }

    // Create section stubs in Convex (metadata only, no content — saves bandwidth)
    console.log("\n  Creating section stubs in Convex...");
    const sectionKeyToId = await client.mutation(api.processing.createSectionStubs, {
      chapterId: typedChapterId,
      sections: sections.map((s) => ({
        sectionKey: s.sectionKey,
        title: s.title,
        description: s.description,
        order: s.order,
      })),
    });
    console.log(`  Created ${Object.keys(sectionKeyToId).length} section stubs`);

    // =========================================================================
    // Step 2: Annotate & Define (batched)
    // =========================================================================
    console.log("\nStep 2/3: Annotating sections with definitions (batched)...");
    const batches: (typeof sections)[] = [];
    for (let i = 0; i < sections.length; i += BATCH_SIZE) {
      batches.push(sections.slice(i, i + BATCH_SIZE));
    }
    console.log(`  Processing ${batches.length} batch(es) of up to ${BATCH_SIZE} sections`);

    const allAnnotatedSections: Array<{ sectionKey: string; markdownContent: string }> = [];
    const allDefinitions: Array<{
      term: string;
      slug: string;
      description: string;
      type: "text" | "image";
      occurrences: Array<{ sectionKey: string; inContext: string; anchorId: string }>;
    }> = [];

    // One anchor counter shared across every batch in the chapter, so a term
    // that recurs in a later batch gets a fresh anchor ID (def-slug-2, ...)
    // instead of colliding with its first-batch occurrence.
    const slugCounts = new Map<string, number>();

    for (let batchIdx = 0; batchIdx < batches.length; batchIdx++) {
      const batch = batches[batchIdx];
      console.log(`\n  Batch ${batchIdx + 1}/${batches.length}: ${batch.length} sections`);
      console.log(`    Sections: ${batch.map((s) => s.sectionKey).join(", ")}`);

      // One combined identify-and-define call per batch (code inserts links).
      const result = await provider.annotateAndDefineBatched(
        batch,
        authorName,
        slugCounts,
      );

      console.log(`    Found ${result.terms.length} terms, ${result.definitions.length} definitions`);
      console.log(`    Annotated ${result.annotatedSections.length} sections`);

      // Accumulate results locally (single Convex write after all batches)
      allAnnotatedSections.push(...result.annotatedSections);
      allDefinitions.push(...result.definitions.map((d) => ({
        term: d.term,
        slug: d.slug,
        description: d.description,
        type: d.type,
        occurrences: d.occurrences,
      })));
    }

    // Write all annotations + definitions to Convex in one call
    console.log("\n  Saving all annotations to Convex...");
    await client.mutation(api.processing.finalizeAnnotations, {
      chapterId: typedChapterId,
      bookId: chapter.bookId,
      sectionKeyToId,
      annotatedSections: allAnnotatedSections,
      definitions: allDefinitions.map((d) => ({
        term: d.term,
        slug: d.slug,
        description: d.description,
        type: d.type,
        occurrences: d.occurrences,
      })),
    });
    console.log(`  Saved ${allAnnotatedSections.length} sections, ${allDefinitions.length} definitions`);

    // Verify definition links
    console.log("\nVerifying definition links...");
    const verification = verifyLinks(allAnnotatedSections, allDefinitions);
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

    // =========================================================================
    // Step 3: Video matches
    // =========================================================================
    console.log("\nStep 3/3: Matching videos...");
    const videoStyles = await client.query(
      api.cli.getVideoLibraryForProcessing,
      {},
    );
    console.log(`  Video library has ${videoStyles.length} unique styles`);
    const videoMatches = await provider.suggestVideoMatches(
      sections.map((s) => ({ sectionKey: s.sectionKey, title: s.title, description: s.description })),
      videoStyles,
    );
    if (videoMatches.length > 0) {
      for (const m of videoMatches) {
        console.log(
          `    - ${m.sectionKey} -> ${m.videoStyle} (confidence: ${m.confidence})`,
        );
      }
      // Save video matches to sections
      console.log("  Saving video styles to sections...");
      await client.mutation(api.cli.saveVideoMatches, {
        matches: videoMatches
          .filter((m) => sectionKeyToId[m.sectionKey])
          .map((m) => ({
            sectionId: sectionKeyToId[m.sectionKey] as Id<"sections">,
            videoStyle: m.videoStyle,
          })),
      });
    } else {
      console.log("  No video matches (library may be empty)");
    }

    // =========================================================================
    // Finalize
    // =========================================================================
    console.log("\nFinalizing...");
    await client.mutation(api.processing.finalizeProcessing, {
      chapterId: typedChapterId,
      jobId,
    });

    console.log("\nProcessing complete! Chapter is now in 'review' status.");
    console.log(`  Sections: ${sections.length}`);
    console.log(`  Definitions: ${allDefinitions.length}`);
    console.log(`  Video matches: ${videoMatches.length}`);
  } catch (error) {
    console.error("\nProcessing failed:", error);
    // Reset to draft so a re-run starts clean instead of finding a stuck 'processing' chapter.
    try {
      console.log("  Resetting chapter to draft status...");
      await client.mutation(api.cli.resetChapter, { chapterId: typedChapterId });
      console.log("  Chapter reset to draft.");
    } catch (resetError) {
      console.error("  Failed to reset chapter:", resetError);
    }
    process.exit(1);
  }
}

/**
 * Standalone video matching: assign video styles to an already-processed chapter.
 */
async function matchVideosOnly(chapterId: string) {
  await confirmProd(target, process.argv);
  const typedChapterId = chapterId as Id<"chapters">;
  console.log(`Matching videos for chapter: ${chapterId}`);

  // Get existing sections
  const sections = await client.query(api.cli.getSectionsForChapter, {
    chapterId: typedChapterId,
  });
  if (sections.length === 0) {
    console.error("No sections found. Process the chapter first.");
    process.exit(1);
  }
  console.log(`  Found ${sections.length} sections`);

  const withStyle = sections.filter((s) => s.videoStyle);
  const withoutStyle = sections.filter((s) => !s.videoStyle);
  console.log(`  ${withStyle.length} already have a video style, ${withoutStyle.length} need one`);

  // Get available video styles
  const videoStyles = await client.query(api.cli.getVideoLibraryForProcessing, {});
  console.log(`  Video library has ${videoStyles.length} unique styles`);

  if (videoStyles.length === 0) {
    console.log("  No video styles available. Upload videos first.");
    return;
  }

  // Match all sections (AI may reassign existing ones too)
  const sectionsToMatch = withoutStyle.length > 0 ? withoutStyle : sections;
  console.log(`  Matching ${sectionsToMatch.length} sections...`);

  const videoMatches = await provider.suggestVideoMatches(
    sectionsToMatch.map((s) => ({ sectionKey: s.sectionKey, title: s.title, description: s.description })),
    videoStyles,
  );

  if (videoMatches.length > 0) {
    for (const m of videoMatches) {
      console.log(`    - ${m.sectionKey} -> ${m.videoStyle} (confidence: ${m.confidence})`);
    }

    // Build sectionKey -> _id map
    const sectionKeyToId: Record<string, string> = {};
    for (const s of sections) {
      sectionKeyToId[s.sectionKey] = s._id;
    }

    await client.mutation(api.cli.saveVideoMatches, {
      matches: videoMatches
        .filter((m) => sectionKeyToId[m.sectionKey])
        .map((m) => ({
          sectionId: sectionKeyToId[m.sectionKey] as Id<"sections">,
          videoStyle: m.videoStyle,
        })),
    });
    console.log(`\nSaved ${videoMatches.length} video style matches.`);
  } else {
    console.log("  No matches generated.");
  }
}

// Parse args
const chapterId = process.argv[2];
const videosOnly = process.argv.includes("--videos-only");

if (!chapterId) {
  console.error("Usage: pnpm process-chapter <chapterId> [--videos-only]");
  console.error("");
  console.error("  chapterId:      The Convex document ID for the chapter to process");
  console.error("  --videos-only:  Only match video styles to existing sections");
  console.error("");
  console.error("Environment variables:");
  console.error("  NEXT_PUBLIC_CONVEX_URL  - Your Convex deployment URL");
  console.error("  CLAUDE_CODE_PATH       - Path to claude executable (default: 'claude')");
  console.error("  CLAUDE_MODEL           - Model to use (default: 'sonnet')");
  process.exit(1);
}

if (videosOnly) {
  matchVideosOnly(chapterId)
    .then(() => process.exit(0))
    .catch((error) => {
      console.error("Unexpected error:", error);
      process.exit(1);
    });
} else {
  processChapter(chapterId)
    .then(() => process.exit(0))
    .catch((error) => {
      console.error("Unexpected error:", error);
      process.exit(1);
    });
}
