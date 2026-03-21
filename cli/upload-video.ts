#!/usr/bin/env npx tsx

import * as fs from "fs";
import * as path from "path";
import * as readline from "readline";
import { put } from "@vercel/blob";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!CONVEX_URL) {
  console.error("Missing NEXT_PUBLIC_CONVEX_URL environment variable.");
  process.exit(1);
}

const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN;
if (!BLOB_TOKEN) {
  console.error("Missing BLOB_READ_WRITE_TOKEN environment variable.");
  console.error("Get it from: Vercel Dashboard → Storage → Blob → Tokens");
  process.exit(1);
}

const client = new ConvexHttpClient(CONVEX_URL);

// ---------------------------------------------------------------------------
// Video categories — 12 philosophical themes, 5 prompts each
// ---------------------------------------------------------------------------

const VIDEO_CATEGORIES: Record<string, string> = {
  metaphysics: "Metaphysics & Being",
  epistemology: "Epistemology & Knowledge",
  ethics: "Ethics & Moral Philosophy",
  existentialism: "Existentialism & Phenomenology",
  ancient: "Ancient Philosophy",
  eastern: "Eastern Philosophy",
  political: "Political Philosophy & Justice",
  mind: "Philosophy of Mind & Consciousness",
  aesthetics: "Aesthetics & Philosophy of Art",
  language: "Philosophy of Language & Logic",
  time: "Philosophy of Time",
  nature: "Philosophy of Nature & Science",
};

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

function titleCase(str: string): string {
  return str
    .split(" ")
    .map((word) => {
      if (["and", "the", "of", "in", "a", "an", "or", "for"].includes(word.toLowerCase()) && str.indexOf(word) > 0) {
        return word.toLowerCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

/**
 * Derive a style slug from a folder name like "01-the-ground-of-being"
 * → "ground-of-being"
 */
function styleFromFolderName(folderName: string): string {
  return folderName.replace(/^\d+-/, "");
}

/**
 * Derive a title from a folder name like "01-the-ground-of-being"
 * → "The Ground of Being"
 */
function titleFromFolderName(folderName: string): string {
  const stripped = styleFromFolderName(folderName);
  return titleCase(stripped.replace(/-/g, " "));
}

/**
 * Read the prompt.txt from a video's directory if it exists.
 */
function readPromptDescription(videoDir: string): string | undefined {
  const promptFile = path.join(videoDir, "prompt.txt");
  if (fs.existsSync(promptFile)) {
    return fs.readFileSync(promptFile, "utf-8").trim();
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Upload manifest — tracks which files have already been uploaded
// ---------------------------------------------------------------------------

function getManifestPath(videosDir: string): string {
  return path.join(path.resolve(videosDir), "uploaded.md");
}

function loadManifest(videosDir: string): Set<string> {
  const manifestPath = getManifestPath(videosDir);
  if (!fs.existsSync(manifestPath)) return new Set();
  const content = fs.readFileSync(manifestPath, "utf-8");
  const paths = new Set<string>();
  for (const line of content.split("\n")) {
    // Lines starting with "- " are file entries
    const match = line.match(/^- (.+)$/);
    if (match) paths.add(match[1].trim());
  }
  return paths;
}

function appendToManifest(videosDir: string, filePath: string): void {
  const manifestPath = getManifestPath(videosDir);
  const relativePath = path.relative(path.resolve(videosDir), path.resolve(filePath));
  const header = "# Uploaded Videos\n\nFiles listed here have been uploaded to Vercel Blob. Remove a line to re-upload.\n\n";

  if (!fs.existsSync(manifestPath)) {
    fs.writeFileSync(manifestPath, header + `- ${relativePath}\n`);
  } else {
    fs.appendFileSync(manifestPath, `- ${relativePath}\n`);
  }
}

/**
 * Check if a file has already been uploaded by checking the manifest.
 */
function isAlreadyUploaded(videosDir: string, filePath: string, manifest: Set<string>): boolean {
  const relativePath = path.relative(path.resolve(videosDir), path.resolve(filePath));
  return manifest.has(relativePath);
}

/**
 * Generate tags from category and title.
 */
function generateTags(category: string, title: string): string[] {
  const tags = [category];
  // Add significant words from the title (skip common words)
  const skip = new Set(["the", "and", "of", "in", "a", "an", "or", "for", "is", "to"]);
  for (const word of title.toLowerCase().split(/\s+/)) {
    if (word.length > 2 && !skip.has(word)) {
      tags.push(word);
    }
  }
  return tags;
}

// ---------------------------------------------------------------------------
// Upload a single video file to Vercel Blob → Convex record
// ---------------------------------------------------------------------------

async function uploadVideo(
  filePath: string,
  title: string,
  style: string,
  category: string,
  description?: string,
): Promise<string> {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`File not found: ${absPath}`);
  }

  const fileBuffer = fs.readFileSync(absPath);
  const filename = path.basename(absPath);
  const sizeKb = (fileBuffer.length / 1024).toFixed(1);
  const sizeMb = (fileBuffer.length / (1024 * 1024)).toFixed(1);

  console.log(`  Uploading ${filename} (${Number(sizeMb) > 1 ? sizeMb + " MB" : sizeKb + " KB"}) to Vercel Blob...`);

  // Upload to Vercel Blob
  const blob = await put(`videos/${category}/${filename}`, fileBuffer, {
    access: "public",
    contentType: "video/mp4",
  });

  console.log(`  Blob URL: ${blob.url}`);

  // Ensure style and prompt records exist
  const displayName = titleCase(style.replace(/-/g, " "));
  const styleId = await client.mutation(api.videos.findOrCreateStyle, {
    category,
    slug: style,
    displayName,
  });

  const promptId = description
    ? await client.mutation(api.videos.findOrCreatePrompt, {
        styleId,
        promptText: description,
      })
    : undefined;

  // Create Convex record
  const tags = generateTags(category, title);
  const videoId = await client.mutation(api.videos.createFromUrl, {
    title,
    style,
    url: blob.url,
    tags,
    category,
    description,
    uploadedBy: "cli-upload",
    styleId,
    promptId,
  });

  console.log(`  Video record: ${videoId}`);
  return videoId as string;
}

// ---------------------------------------------------------------------------
// Bulk upload from directory structure
// ---------------------------------------------------------------------------

interface VideoToUpload {
  filePath: string;
  title: string;
  style: string;
  category: string;
  description?: string;
}

function scanDirectory(dirPath: string): VideoToUpload[] {
  const absDir = path.resolve(dirPath);
  const videos: VideoToUpload[] = [];

  if (!fs.existsSync(absDir)) {
    console.error(`Directory not found: ${absDir}`);
    process.exit(1);
  }

  // Scan category subdirectories
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const category = entry.name;

    if (!VIDEO_CATEGORIES[category]) {
      console.warn(`  Skipping unknown category directory: ${category}`);
      continue;
    }

    const categoryDir = path.join(absDir, category);
    const subEntries = fs.readdirSync(categoryDir, { withFileTypes: true });

    for (const sub of subEntries) {
      if (sub.isDirectory()) {
        // Look for .mp4 files inside prompt subdirectories
        const promptDir = path.join(categoryDir, sub.name);
        const files = fs.readdirSync(promptDir);
        const mp4Files = files.filter((f) => f.endsWith(".mp4"));

        for (const mp4 of mp4Files) {
          const description = readPromptDescription(promptDir);
          const style = styleFromFolderName(sub.name);
          videos.push({
            filePath: path.join(promptDir, mp4),
            title: titleFromFolderName(sub.name),
            style,
            category,
            description,
          });
        }
      } else if (sub.name.endsWith(".mp4")) {
        // .mp4 directly in category directory — style from filename
        const style = styleFromFolderName(path.basename(sub.name, ".mp4"));
        videos.push({
          filePath: path.join(categoryDir, sub.name),
          title: titleFromFolderName(path.basename(sub.name, ".mp4")),
          style,
          category,
        });
      }
    }
  }

  return videos;
}

// ---------------------------------------------------------------------------
// List existing videos
// ---------------------------------------------------------------------------

async function listVideos(category?: string): Promise<void> {
  const videos = category
    ? await client.query(api.videos.listByCategory, { category })
    : await client.query(api.videos.list, {});

  if (videos.length === 0) {
    console.log(category ? `No videos in category "${category}".` : "No videos uploaded yet.");
    return;
  }

  // Group by category, then by style
  const grouped = new Map<string, Map<string, typeof videos>>();
  for (const video of videos) {
    const cat = video.category ?? "uncategorized";
    const sty = video.style ?? "unknown";
    if (!grouped.has(cat)) grouped.set(cat, new Map());
    const styles = grouped.get(cat)!;
    if (!styles.has(sty)) styles.set(sty, []);
    styles.get(sty)!.push(video);
  }

  for (const [cat, styles] of [...grouped.entries()].sort()) {
    const displayName = VIDEO_CATEGORIES[cat] ?? cat;
    const totalInCat = [...styles.values()].reduce((n, v) => n + v.length, 0);
    console.log(`\n${displayName} (${totalInCat} videos, ${styles.size} styles):`);
    for (const [sty, vids] of [...styles.entries()].sort()) {
      console.log(`  ${sty} (${vids.length}):`);
      for (const v of vids) {
        console.log(`    ${v._id}  ${v.url}`);
      }
    }
  }

  console.log(`\nTotal: ${videos.length} video(s)`);
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function printUsage(): void {
  console.log(`
Usage:
  pnpm upload-video --file <path.mp4> --title "Title" --category <slug>
  pnpm upload-video --dir ./videos
  pnpm upload-video --list [--category <slug>]

Options:
  --file <path>        Upload a single video file
  --title <string>     Title for single-file upload (derived from folder name if omitted)
  --style <slug>       Style slug (e.g. "ground-of-being") — derived from folder name if omitted
  --category <slug>    Category slug for single-file upload, or filter for --list
  --description <text> Description for single-file upload
  --dir <path>         Bulk upload from directory (auto-categorizes by subfolder)
  --list               List all uploaded videos

Categories:
${Object.entries(VIDEO_CATEGORIES)
  .map(([slug, name]) => `  ${slug.padEnd(18)} ${name}`)
  .join("\n")}

Environment variables:
  NEXT_PUBLIC_CONVEX_URL   Your Convex deployment URL (required)
  BLOB_READ_WRITE_TOKEN    Vercel Blob token (required)
`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    printUsage();
    process.exit(1);
  }

  // Parse args
  let mode: "file" | "dir" | "list" | null = null;
  let filePath: string | undefined;
  let title: string | undefined;
  let style: string | undefined;
  let category: string | undefined;
  let description: string | undefined;
  let dirPath: string | undefined;

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case "--file":
        mode = "file";
        filePath = args[++i];
        break;
      case "--dir":
        mode = "dir";
        dirPath = args[++i];
        break;
      case "--list":
        mode = "list";
        break;
      case "--title":
        title = args[++i];
        break;
      case "--style":
        style = args[++i];
        break;
      case "--category":
        category = args[++i];
        break;
      case "--description":
        description = args[++i];
        break;
    }
  }

  // --- List mode ---
  if (mode === "list") {
    await listVideos(category);
    return;
  }

  // --- Single file mode ---
  if (mode === "file") {
    if (!filePath) {
      console.error("Missing --file argument.");
      process.exit(1);
    }
    if (!category) {
      console.error("Missing --category argument for single-file upload.");
      process.exit(1);
    }
    if (!VIDEO_CATEGORIES[category]) {
      console.error(`Unknown category "${category}". Valid categories:`);
      for (const [slug, name] of Object.entries(VIDEO_CATEGORIES)) {
        console.error(`  ${slug.padEnd(18)} ${name}`);
      }
      process.exit(1);
    }

    // Derive style from the parent directory name if not provided
    const parentDir = path.basename(path.dirname(path.resolve(filePath)));
    const resolvedStyle = style ?? styleFromFolderName(parentDir);
    const resolvedTitle = title ?? titleFromFolderName(parentDir);
    console.log(`\nUploading single video:`);
    console.log(`  File:     ${filePath}`);
    console.log(`  Title:    ${resolvedTitle}`);
    console.log(`  Style:    ${resolvedStyle}`);
    console.log(`  Category: ${VIDEO_CATEGORIES[category]}`);

    await uploadVideo(filePath, resolvedTitle, resolvedStyle, category, description);

    // Record in manifest if the file is inside a videos/ directory
    const absFile = path.resolve(filePath);
    const videosDir = path.resolve("./videos");
    if (absFile.startsWith(videosDir)) {
      appendToManifest("./videos", filePath);
    }

    console.log("\nDone.");
    return;
  }

  // --- Directory mode ---
  if (mode === "dir") {
    if (!dirPath) {
      console.error("Missing --dir argument.");
      process.exit(1);
    }

    console.log(`\nScanning ${dirPath} for videos...`);
    const allVideos = scanDirectory(dirPath);

    if (allVideos.length === 0) {
      console.log("No .mp4 files found in category subdirectories.");
      console.log("Expected structure: videos/<category>/<name>.mp4 or videos/<category>/<prompt-dir>/<name>.mp4");
      return;
    }

    // Filter out already-uploaded files
    const manifest = loadManifest(dirPath);
    const videos = allVideos.filter((v) => !isAlreadyUploaded(dirPath, v.filePath, manifest));
    const skipped = allVideos.length - videos.length;

    if (skipped > 0) {
      console.log(`  Skipping ${skipped} already-uploaded file(s) (listed in uploaded.md)`);
    }

    if (videos.length === 0) {
      console.log("\nAll videos have already been uploaded.");
      return;
    }

    console.log(`\nFound ${videos.length} new video(s) to upload:\n`);
    for (const v of videos) {
      const catName = VIDEO_CATEGORIES[v.category] ?? v.category;
      console.log(`  [${catName}] ${v.title}`);
      console.log(`    ${v.filePath}`);
    }

    const answer = await prompt(`\nUpload ${videos.length} video(s)? (y/N) `);
    if (answer.toLowerCase() !== "y") {
      console.log("Aborted.");
      return;
    }

    console.log("\n--- Uploading ---\n");
    let success = 0;
    let failed = 0;

    for (let i = 0; i < videos.length; i++) {
      const v = videos[i];
      console.log(`[${i + 1}/${videos.length}] ${v.title} (${v.category})`);
      try {
        await uploadVideo(v.filePath, v.title, v.style, v.category, v.description);
        appendToManifest(dirPath, v.filePath);
        success++;
      } catch (err) {
        console.error(`  FAILED: ${err}`);
        failed++;
      }
      console.log();
    }

    console.log(`\n--- Complete: ${success} uploaded, ${failed} failed ---`);
    return;
  }

  printUsage();
  process.exit(1);
}

main().catch((error) => {
  console.error("\nUpload failed:", error);
  process.exit(1);
});
