/**
 * Local file cache for the book processing pipeline.
 *
 * Caches chapter rawText and global definitions to avoid redundant
 * Convex round-trips. The cache is a performance optimization only —
 * all code paths fall back to Convex on cache miss.
 *
 * Safe for concurrent access: the definition cache uses a filesystem
 * lock (mkdir-based) to prevent read-modify-write races when multiple
 * chapters are processed in parallel.
 */

import * as fs from "fs";
import * as path from "path";

const CACHE_DIR = path.join(process.cwd(), ".cache");
const CHAPTERS_DIR = path.join(CACHE_DIR, "chapters");
const DEFINITIONS_FILE = path.join(CACHE_DIR, "definitions.json");
const LOCK_DIR = path.join(CACHE_DIR, "definitions.lock");
const LOCK_TIMEOUT_MS = 30_000;
const LOCK_RETRY_MS = 50;

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

// ---------------------------------------------------------------------------
// Filesystem lock (mkdir is atomic on all platforms)
// ---------------------------------------------------------------------------

function acquireLock(): void {
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  while (true) {
    try {
      fs.mkdirSync(LOCK_DIR);
      return; // acquired
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      // Check for stale lock (older than timeout — previous process may have crashed)
      try {
        const stat = fs.statSync(LOCK_DIR);
        if (Date.now() - stat.mtimeMs > LOCK_TIMEOUT_MS) {
          fs.rmdirSync(LOCK_DIR);
          continue;
        }
      } catch { /* lock was released between our check — retry */ }
      if (Date.now() > deadline) {
        throw new Error("Timed out waiting for definition cache lock");
      }
      // Busy-wait briefly before retrying
      const end = Date.now() + LOCK_RETRY_MS;
      while (Date.now() < end) { /* spin */ }
    }
  }
}

function releaseLock(): void {
  try {
    fs.rmdirSync(LOCK_DIR);
  } catch { /* already released */ }
}

function withDefinitionLock<T>(fn: () => T): T {
  acquireLock();
  try {
    return fn();
  } finally {
    releaseLock();
  }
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
  withDefinitionLock(() => {
    ensureDir(CACHE_DIR);
    fs.writeFileSync(DEFINITIONS_FILE, JSON.stringify(defs, null, 2), "utf-8");
  });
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
  withDefinitionLock(() => {
    const existing = readDefinitionCacheUnsafe() ?? [];
    const slugSet = new Set(existing.map((d) => d.slug));
    for (const d of newDefs) {
      if (!slugSet.has(d.slug)) {
        existing.push(d);
        slugSet.add(d.slug);
      }
    }
    ensureDir(CACHE_DIR);
    fs.writeFileSync(DEFINITIONS_FILE, JSON.stringify(existing, null, 2), "utf-8");
  });
}

/** Read without locking — used internally when lock is already held. */
function readDefinitionCacheUnsafe(): CachedDefinition[] | null {
  try {
    const raw = fs.readFileSync(DEFINITIONS_FILE, "utf-8");
    return JSON.parse(raw) as CachedDefinition[];
  } catch {
    return null;
  }
}
