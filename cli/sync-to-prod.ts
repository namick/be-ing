#!/usr/bin/env npx tsx

/**
 * Sync books from dev to prod Convex deployment.
 *
 * Usage:
 *   pnpm sync-to-prod --book <slug>              Push one book (skip if exists)
 *   pnpm sync-to-prod --book <slug> --replace     Push one book (overwrite if exists)
 *   pnpm sync-to-prod --all                       Push all books (skip existing)
 *   pnpm sync-to-prod --all --replace              Push all books (overwrite existing)
 *   pnpm sync-to-prod --videos                    Sync video styles, prompts, and videos
 *
 * Required env vars (in .env.local):
 *   NEXT_PUBLIC_CONVEX_URL   Dev deployment URL (already set)
 *   PROD_CONVEX_URL          Prod deployment URL (you need to add this)
 */

import * as fs from "fs";
import * as path from "path";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";

// ---------------------------------------------------------------------------
// Load .env.local (Next.js does this automatically, but standalone scripts don't)
// ---------------------------------------------------------------------------

function loadEnvFile(filePath: string) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf-8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    // Strip surrounding quotes
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    // Don't override existing env vars
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.resolve(__dirname, "../.env.local"));

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const DEV_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
const PROD_URL = process.env.PROD_CONVEX_URL;

if (!DEV_URL) {
  console.error("Missing NEXT_PUBLIC_CONVEX_URL in environment.");
  process.exit(1);
}
if (!PROD_URL) {
  console.error(
    "Missing PROD_CONVEX_URL in environment.\n" +
      "Add it to .env.local: PROD_CONVEX_URL=https://your-prod-deployment.convex.cloud",
  );
  process.exit(1);
}
if (DEV_URL === PROD_URL) {
  console.error("NEXT_PUBLIC_CONVEX_URL and PROD_CONVEX_URL are the same — aborting.");
  process.exit(1);
}

const dev = new ConvexHttpClient(DEV_URL);
const prod = new ConvexHttpClient(PROD_URL);

// ---------------------------------------------------------------------------
// Arg parsing
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);

function getFlag(name: string): boolean {
  return args.includes(name);
}

function getValue(name: string): string | undefined {
  const idx = args.indexOf(name);
  return idx !== -1 ? args[idx + 1] : undefined;
}

const bookSlug = getValue("--book");
const all = getFlag("--all");
const replace = getFlag("--replace");
const syncVideos = getFlag("--videos");

if (!bookSlug && !all && !syncVideos) {
  console.log(`
Usage:
  pnpm sync-to-prod --book <slug>              Push one book (skip if exists)
  pnpm sync-to-prod --book <slug> --replace     Push one book (overwrite if exists)
  pnpm sync-to-prod --all                       Push all books (skip existing)
  pnpm sync-to-prod --all --replace              Push all books (overwrite existing)
  pnpm sync-to-prod --videos                    Sync video styles, prompts, and videos

Environment variables (in .env.local):
  NEXT_PUBLIC_CONVEX_URL   Dev deployment (source)
  PROD_CONVEX_URL          Prod deployment (target)
`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Sync logic
// ---------------------------------------------------------------------------

/** Returns true if the book was synced, false if skipped. */
async function syncBook(slug: string): Promise<boolean> {
  // --- Export from dev ---

  const book = await dev.query(api.sync.getBookBySlug, { slug });
  if (!book) {
    console.error(`  Book "${slug}" not found in dev.`);
    return false;
  }

  console.log(`\n  "${book.title}" by ${book.author} [${book.status}]`);

  // Check if exists in prod
  const existsInProd = await prod.query(api.sync.bookSlugExists, { slug });

  if (existsInProd && !replace) {
    console.log(`  Skipped (already in prod). Use --replace to overwrite.`);
    return false;
  }

  // Get chapters
  const chapters = await dev.query(api.sync.getChapters, {
    bookId: book._id as Id<"books">,
  });

  // Get sections + occurrences per chapter
  const chapterDataList: Array<{
    chapter: (typeof chapters)[0];
    sections: Array<{
      _id: string;
      sectionKey: string;
      title?: string;
      description?: string;
      markdownContent: string;
      order: number;
      videoStyle?: string;
      aiSuggestedVideoStyle?: string;
    }>;
    occurrences: Array<{
      definitionId: string;
      sectionKey: string;
      inContext: string;
      anchorId: string;
      order?: number;
    }>;
  }> = [];

  const allDefinitionIds = new Set<string>();

  for (const chapter of chapters) {
    const data = await dev.query(api.sync.getChapterData, {
      chapterId: chapter._id as Id<"chapters">,
    });
    chapterDataList.push({
      chapter,
      sections: data.sections,
      occurrences: data.occurrences,
    });
    for (const occ of data.occurrences) {
      allDefinitionIds.add(occ.definitionId);
    }
  }

  // Get book-scoped definitions
  const bookScopedDefs = await dev.query(api.sync.getBookScopedDefinitions, {
    bookId: book._id as Id<"books">,
  });

  // Batch-fetch all referenced definitions from dev
  const defIds = Array.from(allDefinitionIds) as Id<"definitions">[];
  const allDefs: Array<{
    _id: string;
    term: string;
    slug: string;
    description: string;
    type: string;
    imageSrc?: string;
    sepUrl?: string;
    bookId?: string;
    ownerId?: string;
  }> = [];

  for (let i = 0; i < defIds.length; i += 50) {
    const batch = defIds.slice(i, i + 50);
    const defs = await dev.query(api.sync.getDefinitionsByIds, { ids: batch });
    allDefs.push(...(defs as typeof allDefs));
  }

  // Also include book-scoped definitions (they may not be in occurrences)
  for (const sd of bookScopedDefs) {
    if (!allDefs.find((d) => d._id === sd._id)) {
      allDefs.push(sd as (typeof allDefs)[0]);
    }
  }

  const sectionCount = chapterDataList.reduce(
    (sum, cd) => sum + cd.sections.length,
    0,
  );
  const occurrenceCount = chapterDataList.reduce(
    (sum, cd) => sum + cd.occurrences.length,
    0,
  );
  console.log(
    `  Exported: ${chapters.length} chapters, ${sectionCount} sections, ` +
      `${allDefs.length} definitions, ${occurrenceCount} occurrences`,
  );

  // --- Import to prod ---

  // Delete existing book if replacing
  if (existsInProd) {
    console.log(`  Replacing existing book in prod...`);
    const prodBook = await prod.query(api.sync.getBookBySlug, { slug });
    if (prodBook) {
      const prodChapters = await prod.query(api.sync.getChapters, {
        bookId: prodBook._id as Id<"books">,
      });
      for (const ch of prodChapters) {
        await prod.mutation(api.sync.deleteChapterCascade, {
          chapterId: ch._id as Id<"chapters">,
        });
      }
      await prod.mutation(api.sync.deleteBookMeta, { slug });
    }
  }

  // Create book
  const prodBookId = await prod.mutation(api.sync.createSyncedBook, {
    title: book.title,
    subtitle: book.subtitle,
    author: book.author,
    slug: book.slug,
    description: book.description,
    era: book.era,
    region: book.region,
    school: book.school,
    topics: book.topics,
    visibility: book.visibility,
    ownerId: book.ownerId,
    status: book.status,
    structureType: book.structureType,
    divisionLabel: book.divisionLabel,
    sourceUrl: book.sourceUrl,
    sourceId: book.sourceId,
    yearPublished: book.yearPublished,
    translator: book.translator,
  });

  // Upsert definitions (global ones + book-scoped with new prod bookId)
  const devIdToProdDefId: Record<string, string> = {};

  // Batch global definitions
  const globalDefs = allDefs.filter((d) => !d.bookId);
  for (let i = 0; i < globalDefs.length; i += 50) {
    const batch = globalDefs.slice(i, i + 50);
    const mapping = await prod.mutation(api.sync.upsertDefinitions, {
      definitions: batch.map((d) => ({
        devId: d._id,
        term: d.term,
        slug: d.slug,
        description: d.description,
        type: d.type,
        imageSrc: d.imageSrc,
        sepUrl: d.sepUrl,
      })),
    });
    Object.assign(devIdToProdDefId, mapping);
  }

  // Batch book-scoped definitions
  const scopedDefs = allDefs.filter((d) => !!d.bookId);
  if (scopedDefs.length > 0) {
    for (let i = 0; i < scopedDefs.length; i += 50) {
      const batch = scopedDefs.slice(i, i + 50);
      const mapping = await prod.mutation(api.sync.upsertDefinitions, {
        definitions: batch.map((d) => ({
          devId: d._id,
          term: d.term,
          slug: d.slug,
          description: d.description,
          type: d.type,
          imageSrc: d.imageSrc,
          sepUrl: d.sepUrl,
          bookId: prodBookId as Id<"books">,
          ownerId: d.ownerId,
        })),
      });
      Object.assign(devIdToProdDefId, mapping);
    }
  }

  console.log(
    `  Definitions: ${globalDefs.length} global upserted, ${scopedDefs.length} book-scoped created`,
  );

  // Import chapters with sections and occurrences
  for (const { chapter, sections, occurrences } of chapterDataList) {
    // Resolve occurrence definition IDs from dev → prod
    const resolvedOccurrences: Array<{
      definitionId: Id<"definitions">;
      sectionKey: string;
      inContext: string;
      anchorId: string;
      order?: number;
    }> = [];

    for (const occ of occurrences) {
      const prodDefId = devIdToProdDefId[occ.definitionId];
      if (!prodDefId) continue;
      resolvedOccurrences.push({
        definitionId: prodDefId as Id<"definitions">,
        sectionKey: occ.sectionKey,
        inContext: occ.inContext,
        anchorId: occ.anchorId,
        order: occ.order,
      });
    }

    await prod.mutation(api.sync.importChapter, {
      bookId: prodBookId as Id<"books">,
      chapter: {
        title: chapter.title,
        slug: chapter.slug,
        order: chapter.order,
        rawText: chapter.rawText,
        status: chapter.status,
        chapterType: chapter.chapterType,
      },
      sections: sections.map((s) => ({
        sectionKey: s.sectionKey,
        title: s.title,
        description: s.description,
        markdownContent: s.markdownContent,
        order: s.order,
        videoStyle: s.videoStyle,
        aiSuggestedVideoStyle: s.aiSuggestedVideoStyle,
      })),
      occurrences: resolvedOccurrences,
    });

    const typeTag = chapter.chapterType !== "content" ? ` [${chapter.chapterType}]` : "";
    console.log(
      `    Ch ${chapter.order}: "${chapter.title}"${typeTag} (${sections.length} sections, ${resolvedOccurrences.length} occurrences)`,
    );
  }

  console.log(`  Synced to prod.`);
  return true;
}

// ---------------------------------------------------------------------------
// Sync videos (styles, prompts, video records)
// ---------------------------------------------------------------------------

async function syncVideoData(): Promise<void> {
  // Load styles from dev
  const devStyles = await dev.query(api.videos.listStyles);
  console.log(`  Dev: ${devStyles.length} styles`);

  // Load all videos from dev
  const devVideos = await dev.query(api.videos.list);
  console.log(`  Dev: ${devVideos.length} videos`);

  // Check what already exists in prod
  const prodVideos = await prod.query(api.videos.list);
  const existingUrls = new Set(prodVideos.map((v: { url: string }) => v.url));
  console.log(`  Prod: ${prodVideos.length} existing videos`);

  // Create styles in prod (findOrCreate is idempotent)
  const styleMap = new Map<string, string>(); // dev styleId -> prod styleId
  for (const s of devStyles) {
    const prodStyleId = await prod.mutation(api.videos.findOrCreateStyle, {
      category: s.category,
      slug: s.slug,
      displayName: s.displayName,
    });
    styleMap.set(s._id, prodStyleId);
  }
  console.log(`  Styles synced: ${styleMap.size}`);

  // Create prompts in prod
  const promptMap = new Map<string, string>(); // dev promptId -> prod promptId
  for (const s of devStyles) {
    const prompts = await dev.query(api.videos.listPromptsForStyle, {
      styleId: s._id as Id<"videoStyles">,
    });
    for (const p of prompts) {
      const prodStyleId = styleMap.get(s._id)!;
      const prodPromptId = await prod.mutation(api.videos.findOrCreatePrompt, {
        styleId: prodStyleId as Id<"videoStyles">,
        promptText: p.promptText,
      });
      promptMap.set(p._id, prodPromptId);
    }
  }
  console.log(`  Prompts synced: ${promptMap.size}`);

  // Create video records in prod (skip if URL already exists)
  let created = 0;
  let skipped = 0;
  for (const v of devVideos) {
    if (existingUrls.has(v.url)) {
      skipped++;
      continue;
    }
    const prodStyleId = v.styleId ? styleMap.get(v.styleId) : undefined;
    const prodPromptId = v.promptId ? promptMap.get(v.promptId) : undefined;
    await prod.mutation(api.videos.createFromUrl, {
      title: v.title,
      style: v.style,
      url: v.url,
      tags: v.tags,
      category: v.category,
      description: v.description,
      uploadedBy: "cli-upload",
      styleId: prodStyleId as Id<"videoStyles"> | undefined,
      promptId: prodPromptId as Id<"videoPrompts"> | undefined,
    });
    created++;
  }
  console.log(`  Videos: ${created} created, ${skipped} already existed`);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log("=== Sync to Production ===");
  console.log(`  Dev:  ${DEV_URL}`);
  console.log(`  Prod: ${PROD_URL}`);
  if (replace) console.log(`  Mode: replace existing`);

  if (syncVideos) {
    console.log("\n--- Syncing videos ---");
    await syncVideoData();
    console.log("  Done.");
    if (!bookSlug && !all) return;
  }

  if (bookSlug) {
    const synced = await syncBook(bookSlug);
    if (!synced) process.exit(1);
  } else if (all) {
    const books = await dev.query(api.sync.listBooks, {});
    console.log(`\nFound ${books.length} books in dev.`);

    let synced = 0;
    let skipped = 0;
    let failed = 0;

    for (const book of books) {
      try {
        const wasSynced = await syncBook(book.slug);
        if (wasSynced) synced++;
        else skipped++;
      } catch (err) {
        console.error(`  FAILED: ${err}`);
        failed++;
      }
    }

    console.log(
      `\nDone: ${synced} synced, ${skipped} skipped, ${failed} failed`,
    );
    if (failed > 0) process.exit(1);
  }
}

main().catch((err) => {
  console.error("\nSync failed:", err);
  process.exit(1);
});
