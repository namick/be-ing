#!/usr/bin/env npx tsx

import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import { ClaudeAIProvider } from "../src/lib/ai/claude-provider";
import type { Id } from "../convex/_generated/dataModel";
import { splitTextAtBoundaries } from "./lib/split-text";
import { computeWindows } from "./lib/sliding-window";
import { verifyLinks } from "./lib/verify-links";
import {
  readChapterText,
  readDefinitionCache,
  writeDefinitionCache,
  appendDefinitions,
  type CachedDefinition,
} from "./lib/cache";

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!CONVEX_URL) {
  console.error("Missing NEXT_PUBLIC_CONVEX_URL environment variable.");
  console.error("Set it in .env.local or export it before running this script.");
  process.exit(1);
}

const client = new ConvexHttpClient(CONVEX_URL);
const provider = new ClaudeAIProvider();

const WINDOW_SIZE = 5;   // total sections per AI call (targets + surrounding context)
const TARGET_SIZE = 3;    // process 3 sections per window (fewer calls, amortizes overhead)

async function processChapter(chapterId: string) {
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

  // Load global definitions cache (used for AI context in window loop)
  let definitionCache: CachedDefinition[];
  const cached = readDefinitionCache();
  if (cached) {
    console.log(`  Using cached definitions (${cached.length} global definitions)`);
    definitionCache = cached;
  } else {
    console.log("  Definition cache miss — fetching from Convex (paginated)");
    const allDefs: CachedDefinition[] = [];
    let afterSlug: string | undefined;
    let hasMore = true;
    while (hasMore) {
      const page = await client.query(api.cli.getGlobalDefinitionsPage, {
        afterSlug,
        limit: 4000,
      });
      allDefs.push(...page.definitions);
      hasMore = page.hasMore;
      afterSlug = page.lastSlug;
      console.log(`    Fetched ${allDefs.length}/${page.total} definitions...`);
    }
    definitionCache = allDefs;
    writeDefinitionCache(definitionCache);
    console.log(`  Cached ${definitionCache.length} global definitions`);
  }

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
    // Step 2: Annotate & Define (sliding window)
    // =========================================================================
    console.log("\nStep 2/3: Annotating sections with definitions (sliding window)...");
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

      // Look up existing definitions from local cache (no Convex round-trip)
      const knownSlugs = new Set(allDefinitions.map((d) => d.slug));
      const existingDefs = definitionCache
        .filter((d) => knownSlugs.has(d.slug))
        .map((d) => ({ slug: d.slug, term: d.term, description: d.description }));
      if (existingDefs.length > 0) {
        console.log(`    ${existingDefs.length} existing definitions from cache for context`);
      }

      // Call AI to annotate and define
      const result = await provider.annotateAndDefine(
        window.sections,
        window.targetSectionKeys,
        authorName,
        chapter.bookId,
        existingDefs,
      );

      console.log(`    Found ${result.terms.length} terms, ${result.definitions.length} definitions`);
      console.log(`    Annotated ${result.annotatedSections.length} sections`);

      // Accumulate results locally (no per-window Convex writes)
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

    // Update local definition cache with newly created definitions
    const newDefs = allDefinitions.map((d) => ({
      slug: d.slug,
      term: d.term,
      description: d.description,
    }));
    appendDefinitions(newDefs);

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
    process.exit(1);
  }
}

/**
 * Standalone video matching: assign video styles to an already-processed chapter.
 */
async function matchVideosOnly(chapterId: string) {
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
