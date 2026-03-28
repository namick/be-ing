#!/usr/bin/env npx tsx

import * as readline from "readline";
import * as fs from "fs";
import * as path from "path";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  searchBooks,
  getBook,
  getDownloadUrl,
  downloadFile,
  type GutenbergBook,
} from "./lib/gutendex";
import type { ParsedBook, ParsedChapter } from "./lib/types";
import { writeChapterText } from "./lib/cache";
import {
  detectStructure,
  restructureChapters,
  generateBookMetadata,
  type StructureAnalysis,
  type BookMetadata,
} from "./lib/structure-detector";

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!CONVEX_URL) {
  console.error("Missing NEXT_PUBLIC_CONVEX_URL environment variable.");
  console.error("Set it in .env.local or export it before running this script.");
  process.exit(1);
}

const client = new ConvexHttpClient(CONVEX_URL);

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function prompt(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/['']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Split a long Gutenberg title into title + subtitle.
 * Gutenberg often concatenates everything: "Main Title: Subtitle, including X, Y, Z"
 */
function splitTitle(fullTitle: string): { title: string; subtitle?: string } {
  // Common delimiters in Gutenberg titles
  const delimiters = [
    /:\s+/,             // "Title: Subtitle"
    /;\s+/,             // "Title; Subtitle"
    /,\s+including\s+/i, // "Title, including X, Y, Z"
    /,\s+or\s+/i,       // "Title, or Subtitle"
    /,\s+being\s+/i,    // "Title, being a..."
    /,\s+with\s+/i,     // "Title, with notes by..."
  ];

  for (const delimiter of delimiters) {
    const match = fullTitle.match(delimiter);
    if (match && match.index && match.index > 10) {
      const title = fullTitle.slice(0, match.index).trim();
      const subtitle = fullTitle.slice(match.index + match[0].length).trim();
      if (title.length > 5 && subtitle.length > 5) {
        return { title, subtitle };
      }
    }
  }

  return { title: fullTitle };
}

/**
 * Classify chapters as content, frontmatter, or backmatter.
 * Nothing is removed — supplementary material is tagged for separate display.
 */
type ChapterType = "content" | "frontmatter" | "backmatter";

const FRONTMATTER_PATTERNS = [
  /front\s*matter/i,
  /^contents$/i,
  /^table\s+of\s+contents$/i,
  /^title\s*page$/i,
  /^copyright/i,
  /^half\s*title/i,
  /^dedication$/i,
  /^acknowledgements?$/i,
  /^preface$/i,
  /^foreword$/i,
  /^introduction$/i,
  /^editor'?s?\s+note/i,
  /^translator'?s?\s+note/i,
  /^publishing\s+info/i,
];

const BACKMATTER_PATTERNS = [
  /back\s*matter/i,
  /end\s*matter/i,
  /^appendix/i,
  /^endnotes$/i,
  /^footnotes$/i,
  /^bibliography$/i,
  /^index$/i,
  /^colophon$/i,
  /^about\s+the\s+author/i,
  /^also\s+by/i,
  /^other\s+books/i,
  /^glossary$/i,
  /\blicen[cs]e\b/i,
];

function classifyChapterType(
  chapterTitle: string,
  bookTitle: string,
): ChapterType {
  const title = chapterTitle.trim();

  // Title page repeat → frontmatter
  if (title.toLowerCase() === bookTitle.toLowerCase().trim()) return "frontmatter";
  if (title === bookTitle.toUpperCase()) return "frontmatter";

  for (const pattern of FRONTMATTER_PATTERNS) {
    if (pattern.test(title)) return "frontmatter";
  }

  for (const pattern of BACKMATTER_PATTERNS) {
    if (pattern.test(title)) return "backmatter";
  }

  return "content";
}

function printUsage(): void {
  console.log(`
Usage:
  pnpm import-book --id <gutenberg-id>
  pnpm import-book --search "<query>"
  pnpm import-book --file <path-to-epub-or-txt>

Options:
  --id <number>       Import a book by its Project Gutenberg ID
  --search "<query>"  Search Project Gutenberg and pick a book to import
  --file <path>       Import from a local EPUB or plain-text file

Environment variables:
  NEXT_PUBLIC_CONVEX_URL  Your Convex deployment URL (required)
  CLAUDE_CODE_PATH        Path to claude executable (default: 'claude')
  CLAUDE_MODEL            Model to use (default: 'sonnet')
`);
}

// ---------------------------------------------------------------------------
// Arg parsing
// ---------------------------------------------------------------------------

interface CliArgs {
  mode: "id" | "search" | "file";
  value: string;
}

function parseArgs(): CliArgs | null {
  const args = process.argv.slice(2);

  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    const value = args[i + 1];

    if (flag === "--id" && value) {
      return { mode: "id", value };
    }
    if (flag === "--search" && value) {
      return { mode: "search", value };
    }
    if (flag === "--file" && value) {
      return { mode: "file", value };
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Mode 1: Import by Gutenberg ID
// ---------------------------------------------------------------------------

async function fetchBookById(id: number): Promise<{
  gutenbergBook: GutenbergBook;
  fileBuffer: Buffer;
  fileFormat: string;
}> {
  console.log(`\nFetching book #${id} from Project Gutenberg...`);
  const gutenbergBook = await getBook(id);
  console.log(`  Title:  ${gutenbergBook.title}`);
  console.log(
    `  Author: ${gutenbergBook.authors.map((a) => a.name).join(", ") || "Unknown"}`,
  );
  console.log(`  Downloads: ${gutenbergBook.download_count.toLocaleString()}`);

  // Check if already imported
  const existing = await client.query(api.import.checkBookExists, {
    sourceId: String(id),
  });
  if (existing) {
    console.warn(
      `\nWarning: A book with Gutenberg ID ${id} has already been imported.`,
    );
    const answer = await prompt("Import again anyway? (y/N) ");
    if (answer.toLowerCase() !== "y") {
      console.log("Aborted.");
      process.exit(0);
    }
  }

  // Find the best download URL
  const download = getDownloadUrl(gutenbergBook);
  if (!download) {
    console.error("No suitable download format found for this book.");
    console.error("Available formats:", Object.keys(gutenbergBook.formats).join(", "));
    process.exit(1);
  }

  console.log(`\nDownloading (${download.format})...`);
  const fileBuffer = await downloadFile(download.url);
  console.log(`  Downloaded ${(fileBuffer.length / 1024).toFixed(1)} KB`);

  return { gutenbergBook, fileBuffer, fileFormat: download.format };
}

// ---------------------------------------------------------------------------
// Mode 2: Search and browse
// ---------------------------------------------------------------------------

async function searchAndPick(): Promise<{
  gutenbergBook: GutenbergBook;
  fileBuffer: Buffer;
  fileFormat: string;
}> {
  const searchQuery = cliArgs!.value;
  console.log(`\nSearching Project Gutenberg for "${searchQuery}"...`);

  const results = await searchBooks({ query: searchQuery });

  if (results.results.length === 0) {
    console.log("No results found. Try a different search query.");
    process.exit(0);
  }

  console.log(`\nFound ${results.count} result(s):\n`);
  const displayed = results.results.slice(0, 20);
  for (let i = 0; i < displayed.length; i++) {
    const book = displayed[i];
    const author = book.authors.map((a) => a.name).join(", ") || "Unknown";
    console.log(
      `  ${String(i + 1).padStart(2)}. ${book.title}`,
    );
    console.log(
      `      by ${author}  |  ID: ${book.id}  |  Downloads: ${book.download_count.toLocaleString()}`,
    );
  }

  const choice = await prompt("\nEnter a number to import (or 'q' to quit): ");
  if (choice.toLowerCase() === "q") {
    console.log("Aborted.");
    process.exit(0);
  }

  const index = parseInt(choice, 10) - 1;
  if (isNaN(index) || index < 0 || index >= displayed.length) {
    console.error("Invalid selection.");
    process.exit(1);
  }

  const selected = displayed[index];
  return fetchBookById(selected.id);
}

// ---------------------------------------------------------------------------
// Mode 3: Import from local file
// ---------------------------------------------------------------------------

async function readLocalFile(): Promise<{
  fileBuffer: Buffer;
  fileFormat: string;
  localTitle?: string;
  localAuthor?: string;
}> {
  const filePath = path.resolve(cliArgs!.value);

  if (!fs.existsSync(filePath)) {
    console.error(`File not found: ${filePath}`);
    process.exit(1);
  }

  console.log(`\nReading local file: ${filePath}`);
  const fileBuffer = fs.readFileSync(filePath);
  console.log(`  Size: ${(fileBuffer.length / 1024).toFixed(1)} KB`);

  const ext = path.extname(filePath).toLowerCase();
  let fileFormat: string;
  if (ext === ".epub") {
    fileFormat = "application/epub+zip";
  } else if (ext === ".txt" || ext === ".text") {
    fileFormat = "text/plain";
  } else if (ext === ".html" || ext === ".htm") {
    fileFormat = "text/html";
  } else {
    console.warn(`  Unknown extension "${ext}", treating as plain text.`);
    fileFormat = "text/plain";
  }

  // Prompt for title and author since we may not have metadata
  const localTitle = await prompt("Book title: ");
  const localAuthor = await prompt("Author: ");

  return { fileBuffer, fileFormat, localTitle, localAuthor };
}

// ---------------------------------------------------------------------------
// Parsing — delegate to the appropriate parser based on format
// ---------------------------------------------------------------------------

async function parseFile(
  fileBuffer: Buffer,
  fileFormat: string,
): Promise<ParsedBook> {
  if (fileFormat.includes("epub")) {
    // Dynamic import to avoid requiring epub-parser when not needed
    const { parseEpub } = await import("./lib/epub-parser");
    return parseEpub(fileBuffer);
  } else {
    const { parseGutenbergText } = await import("./lib/text-parser");
    return parseGutenbergText(fileBuffer.toString("utf-8"));
  }
}

// ---------------------------------------------------------------------------
// Main import pipeline
// ---------------------------------------------------------------------------

async function importBook(): Promise<void> {
  let gutenbergBook: GutenbergBook | null = null;
  let fileBuffer: Buffer;
  let fileFormat: string;
  let overrideTitle: string | undefined;
  let overrideAuthor: string | undefined;

  // Step 1: Get the book data
  console.log("=== Book Import Pipeline ===\n");

  if (cliArgs!.mode === "id") {
    const result = await fetchBookById(parseInt(cliArgs!.value, 10));
    gutenbergBook = result.gutenbergBook;
    fileBuffer = result.fileBuffer;
    fileFormat = result.fileFormat;
  } else if (cliArgs!.mode === "search") {
    const result = await searchAndPick();
    gutenbergBook = result.gutenbergBook;
    fileBuffer = result.fileBuffer;
    fileFormat = result.fileFormat;
  } else {
    const result = await readLocalFile();
    fileBuffer = result.fileBuffer;
    fileFormat = result.fileFormat;
    overrideTitle = result.localTitle;
    overrideAuthor = result.localAuthor;
  }

  // Step 2: Parse into chapters
  console.log("\n--- Step 1/4: Parsing file into chapters ---");
  let parsed: ParsedBook;
  try {
    parsed = await parseFile(fileBuffer, fileFormat);
  } catch (err) {
    console.error("Failed to parse file:", err);
    process.exit(1);
  }

  // Apply overrides from Gutenberg metadata or user input
  const rawTitle =
    overrideTitle || gutenbergBook?.title || parsed.title || "Untitled";
  const { title, subtitle } = splitTitle(rawTitle);
  const author =
    overrideAuthor ||
    gutenbergBook?.authors.map((a) => a.name).join(", ") ||
    parsed.author ||
    "Unknown";

  console.log(`  Title:    ${title}`);
  if (subtitle) console.log(`  Subtitle: ${subtitle}`);
  console.log(`  Author:   ${author}`);
  console.log(`  Chapters: ${parsed.chapters.length} (raw from parser)`);

  // Classify chapters as content, frontmatter, or backmatter
  const chapterTypes = new Map<number, ChapterType>();
  let contentCount = 0;
  let supplementaryCount = 0;
  for (let i = 0; i < parsed.chapters.length; i++) {
    const type = classifyChapterType(parsed.chapters[i].title, title);
    chapterTypes.set(i, type);
    if (type === "content") contentCount++;
    else supplementaryCount++;
  }
  if (supplementaryCount > 0) {
    console.log(`  Classified: ${contentCount} content, ${supplementaryCount} supplementary (front/backmatter)`);
  }

  if (contentCount === 0 && parsed.chapters.length > 0) {
    console.warn(
      "  Warning: All chapters classified as supplementary. The AI restructurer will attempt to fix this.",
    );
  }

  // Step 3: Detect structure (only analyze content chapters)
  console.log("\n--- Step 2/4: Detecting work structure (AI) ---");
  let chapters: ParsedChapter[] = parsed.chapters;
  let structureAnalysis: StructureAnalysis;
  try {
    structureAnalysis = await detectStructure(
      fileBuffer.toString("utf-8").slice(0, 10000),
      chapters.map((ch) => ({
        title: ch.title,
        contentPreview: ch.content.slice(0, 200),
      })),
    );
    console.log(`  Structure type:   ${structureAnalysis.structureType}`);
    console.log(`  Division label:   ${structureAnalysis.divisionLabel}`);
    console.log(`  Confidence:       ${(structureAnalysis.confidence * 100).toFixed(0)}%`);
    console.log(`  Reasoning:        ${structureAnalysis.reasoning}`);
    console.log(`  Needs restructure: ${structureAnalysis.suggestedRestructure}`);
  } catch (err) {
    console.warn("  Structure detection failed, using defaults:", err);
    structureAnalysis = {
      structureType: "chapters",
      divisionLabel: "Chapter",
      confidence: 0.5,
      reasoning: "Defaulted — AI detection failed",
      suggestedRestructure: false,
    };
  }

  // Step 3b: Restructure if needed
  if (
    structureAnalysis.suggestedRestructure ||
    chapters.length === 0
  ) {
    console.log("\n--- Step 2b/4: Restructuring chapters (AI) ---");
    try {
      // Use parsed chapter text (not raw file buffer, which is binary for EPUBs)
      const fullText = chapters.length > 0
        ? chapters.map((ch) => ch.content).join("\n\n")
        : fileBuffer.toString("utf-8");
      const restructured = await restructureChapters(
        fullText,
        structureAnalysis.structureType,
      );
      if (restructured.length > 0) {
        chapters = restructured.map((ch) => ({
          title: ch.title,
          content: ch.content,
          order: ch.order,
        }));
        console.log(`  Restructured into ${chapters.length} divisions`);
        for (const ch of chapters) {
          console.log(`    ${ch.order}. ${ch.title}`);
        }
      } else {
        console.warn("  AI returned no chapters; keeping original splits.");
      }
    } catch (err) {
      console.warn("  Restructuring failed, keeping original splits:", err);
    }
  }

  // Step 4: Generate metadata
  console.log("\n--- Step 3/4: Generating book metadata (AI) ---");
  let metadata: BookMetadata;
  try {
    const sampleText =
      chapters.length > 0
        ? chapters[0].content
        : fileBuffer.toString("utf-8").slice(0, 3000);
    metadata = await generateBookMetadata(title, author, sampleText);
    console.log(`  Era:        ${metadata.era}`);
    console.log(`  Region:     ${metadata.region}`);
    console.log(`  School:     ${metadata.school}`);
    console.log(`  Topics:     ${metadata.topics.join(", ")}`);
    console.log(`  Description: ${metadata.description.slice(0, 120)}...`);
  } catch (err) {
    console.warn("  Metadata generation failed, using minimal metadata:", err);
    metadata = {
      description: "",
      era: "",
      region: "",
      school: "",
      topics: [],
    };
  }

  // Step 5: Create book and chapters in Convex
  console.log("\n--- Step 4/4: Saving to Convex ---");
  const slug = slugify(title);

  const bookId = await client.mutation(api.import.createImportedBook, {
    title,
    subtitle: subtitle || undefined,
    author,
    slug,
    description: metadata.description || undefined,
    era: metadata.era || undefined,
    region: metadata.region || undefined,
    school: metadata.school || undefined,
    topics: metadata.topics.length > 0 ? metadata.topics : undefined,
    structureType: structureAnalysis.structureType,
    divisionLabel: structureAnalysis.divisionLabel,
    sourceUrl: gutenbergBook
      ? `https://www.gutenberg.org/ebooks/${gutenbergBook.id}`
      : undefined,
    sourceId: gutenbergBook ? String(gutenbergBook.id) : undefined,
    yearPublished: gutenbergBook?.authors[0]?.death_year
      ? gutenbergBook.authors[0].death_year
      : undefined,
    translator: parsed.metadata?.rights?.includes("Translation")
      ? parsed.metadata.rights
      : undefined,
  });
  console.log(`  Book created: ${bookId}`);

  // Create chapters with their classified types
  const chapterIds: Array<{ title: string; id: string; type: ChapterType }> = [];
  for (let i = 0; i < chapters.length; i++) {
    const ch = chapters[i];
    const type = chapterTypes.get(i) ?? "content";
    const chapterId = await client.mutation(api.import.createImportedChapter, {
      bookId: bookId as Id<"books">,
      title: ch.title,
      slug: slugify(ch.title) || `section-${ch.order}`,
      order: ch.order,
      rawText: ch.content,
      chapterType: type,
    });
    // Cache rawText locally to avoid re-downloading during processing
    writeChapterText(chapterId as string, ch.content);
    chapterIds.push({ title: ch.title, id: chapterId as string, type });
    const typeTag = type !== "content" ? ` [${type}]` : "";
    console.log(`  Chapter ${ch.order}: "${ch.title}"${typeTag} -> ${chapterId}`);
  }

  // ---------------------------------------------------------------------------
  // Summary
  // ---------------------------------------------------------------------------

  console.log("\n===================================================");
  console.log(`Book created: "${title}"${subtitle ? ` — ${subtitle}` : ""} by ${author}`);
  console.log(`  ID: ${bookId}`);
  console.log(`  Chapters: ${chapterIds.length}`);
  console.log(
    `  Structure: ${structureAnalysis.structureType} (${structureAnalysis.divisionLabel})`,
  );
  console.log(`  Status: draft`);
  const contentChapters = chapterIds.filter((ch) => ch.type === "content");
  const supplementaryChapters = chapterIds.filter((ch) => ch.type !== "content");

  console.log("\nNext steps:");
  console.log("  Process content chapters with AI:");
  console.log("    pnpm process-chapter <chapterId>\n");
  console.log("  Content chapters:");
  for (const ch of contentChapters) {
    console.log(`    ${ch.title.padEnd(30)} ${ch.id}`);
  }
  if (supplementaryChapters.length > 0) {
    console.log(`\n  Supplementary (front/backmatter):`);
    for (const ch of supplementaryChapters) {
      console.log(`    ${ch.title.padEnd(30)} ${ch.id} [${ch.type}]`);
    }
  }
  console.log("===================================================");
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

const cliArgs = parseArgs();
if (!cliArgs) {
  printUsage();
  process.exit(1);
}

importBook().catch((error) => {
  console.error("\nImport failed:", error);
  process.exit(1);
});
