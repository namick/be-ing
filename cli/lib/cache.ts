/**
 * Local file cache for the book processing pipeline.
 *
 * Caches chapter rawText and global definitions to avoid redundant
 * Convex round-trips. The cache is a performance optimization only —
 * all code paths fall back to Convex on cache miss.
 */

import * as fs from "fs";
import * as path from "path";

const CACHE_DIR = path.join(process.cwd(), ".cache");
const CHAPTERS_DIR = path.join(CACHE_DIR, "chapters");
const DEFINITIONS_FILE = path.join(CACHE_DIR, "definitions.json");

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

// ---------------------------------------------------------------------------
// Chapter rawText cache
// ---------------------------------------------------------------------------

export function writeChapterText(chapterId: string, text: string): void {
  ensureDir(CHAPTERS_DIR);
  fs.writeFileSync(path.join(CHAPTERS_DIR, `${chapterId}.txt`), text, "utf-8");
}

export function readChapterText(chapterId: string): string | null {
  const filePath = path.join(CHAPTERS_DIR, `${chapterId}.txt`);
  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Global definitions cache
// ---------------------------------------------------------------------------

export interface CachedDefinition {
  slug: string;
  term: string;
  description: string;
}

export function writeDefinitionCache(defs: CachedDefinition[]): void {
  ensureDir(CACHE_DIR);
  fs.writeFileSync(DEFINITIONS_FILE, JSON.stringify(defs, null, 2), "utf-8");
}

export function readDefinitionCache(): CachedDefinition[] | null {
  try {
    const raw = fs.readFileSync(DEFINITIONS_FILE, "utf-8");
    return JSON.parse(raw) as CachedDefinition[];
  } catch {
    return null;
  }
}

export function appendDefinitions(newDefs: CachedDefinition[]): void {
  const existing = readDefinitionCache() ?? [];
  const slugSet = new Set(existing.map((d) => d.slug));
  for (const d of newDefs) {
    if (!slugSet.has(d.slug)) {
      existing.push(d);
      slugSet.add(d.slug);
    }
  }
  writeDefinitionCache(existing);
}
