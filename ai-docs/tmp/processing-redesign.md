# Processing Pipeline Redesign — Implementation Plan

## Status

Books have been imported into the Convex dev backend (Beyond Good and Evil with 9 chapters, possibly Steiner's "Mystics of the Renaissance"). No chapters have been successfully processed with real AI yet — the current processing pipeline fails because it asks Claude to echo back full chapter text in JSON responses, exceeding the output token limit.

This document captures the redesigned architecture agreed upon in the March 18, 2026 planning session. A fresh Claude session should implement these changes.

## Architecture Decisions

### 1. Sections are the atomic unit

Sections serve double duty: they are both the **reading unit** (bite-sized, ~150-300 words, one screen of text) and the **AI processing unit**. There is no intermediate "chapter parts" layer. The original be-ing prototype (`/Users/namick/code/be-ing/`) demonstrates the target section size — see `chapter-three-1.md` for examples.

### 2. Chapter `rawText` is the archive

The chapter's `rawText` field stores the full original text exactly as imported or uploaded. It is never modified. Sections store their own slice of this text. If reprocessing is needed, sections can be regenerated from `rawText`.

### 3. AI returns only boundaries, code splits the text

When splitting a chapter into sections, the AI reads the full chapter text but returns only lightweight metadata — section titles, descriptions, and boundary indicators (NOT the full text). The code then extracts the text slices and creates section records. This keeps AI output small (~2-3K tokens) regardless of chapter length.

### 4. Sliding window for processing context

When processing sections for definitions, feed the AI a group of ~5-10 adjacent sections rather than one section in isolation. This gives the AI enough surrounding context (a few thousand words) to understand the flow of argument and produce consistent definitions. The window slides through the chapter so each section gets processed with its neighbors visible.

### 5. Definition links baked into section text as minimal annotations

Section `markdownContent` contains the text with lightweight `[term](#def-slug)` links marking where definitions apply. These are minimal annotations — they mark which words/phrases get definitions, but the actual definition content lives in the `definitions`, `bookDefinitions`, and `definitionOccurrences` tables. This is the same pattern used in the original be-ing prototype.

### 6. Definition content resolved at render time (and cached)

The reading experience resolves `[term](#def-slug)` links against the definitions tables. For published content, this resolution happens during Next.js static generation (SSG/ISR) and gets cached, so the database is not hit on every page load.

### 7. High-traffic caching strategy

Published content is essentially static:
- `generateStaticParams` pre-renders all published chapters
- `"use cache"` + `cacheTag` wraps data fetching
- `revalidateTag()` invalidates when content is edited/published
- The database is only hit when content changes

## The New Pipeline

### Overview

```
Import (existing, mostly unchanged):
  Download/upload → parse → store chapters with rawText

Process Chapter (redesigned):
  Step 1: Split → AI returns boundaries → code creates sections
  Step 2: Annotate & Define → sliding window of sections
    → identify terms → lookup existing defs → generate definitions
    → add [term](#def-slug) links to section markdownContent
  Step 3: Video matches → per section, lightweight
```

### Step 1: Split Chapter into Sections

**Input:** Full chapter `rawText` (could be 500 words or 50,000 words)

**AI prompt:** Reads the full text, identifies natural thematic break points for bite-sized reading sections. Returns a JSON array of boundaries:

```json
[
  {
    "sectionKey": "will-to-truth",
    "title": "The Will to Truth",
    "description": "Nietzsche questions why we value truth over untruth...",
    "startMarker": "1. The Will to Truth, which is to tempt us"
  },
  {
    "sectionKey": "philosophers-as-advocates",
    "title": "Philosophers as Advocates",
    "description": "The philosopher's claims to objectivity mask personal prejudice...",
    "startMarker": "5. The falseness of an opinion"
  }
]
```

**Code does:**
1. Finds each `startMarker` in the raw text (first ~10-20 words of each section, enough to be unique)
2. Splits the text at those points
3. Validates: all text is covered, no gaps, no overlaps
4. Creates section records in Convex with `markdownContent` set to the raw text slice
5. Sets section `order` based on array position

**Why this works:** AI output is ~2-3K tokens regardless of chapter length. The text itself is never echoed back.

**Boundary mechanism options** (decide during implementation):
- **First-words marker** (shown above): AI returns the first ~10-20 words. Code finds them via string search. Simple, works for any text format. Risk: duplicate phrases (mitigate by requiring enough words to be unique).
- **Line-number ranges**: Pre-number lines in the prompt, AI returns line ranges. More precise but LLMs can miscount on long texts.
- **Paragraph indices**: Pre-split on paragraph breaks, number them, AI returns paragraph ranges. Most reliable where paragraphs exist, but not all texts have paragraphs.

Recommendation: Start with first-words markers. It's the most flexible across text formats. Add validation that ensures every marker is found exactly once.

### Step 2: Annotate & Define (Sliding Window)

Process sections in overlapping groups for context. For a chapter with 15 sections:
- Group 1: sections 1-7 (process sections 1-5, sections 6-7 are context)
- Group 2: sections 4-11 (process sections 6-9, sections 4-5 and 10-11 are context)
- Group 3: sections 8-15 (process sections 10-15, sections 8-9 are context)

The overlap ensures no section is processed without surrounding context.

**For each group:**

**2a. Identify terms:**
- AI reads the group of sections
- Returns terms with all occurrences (sectionKey + surrounding context)
- Marks non-standard usage

**2b. Lookup existing definitions:**
- Batch lookup all term slugs via `batchGetGlobalDefinitions`
- Pass existing definitions as context to the AI

**2c. Generate definitions:**
- AI generates 3-layer definitions (global, book-level, in-context)
- Reuses existing global definitions
- Returns anchor IDs for each occurrence

**2d. Annotate section text:**
- Code adds `[term](#def-slug)` links to each section's `markdownContent`
- Uses the occurrence positions/text matches from the AI output
- `verifyLinks()` validates consistency

**Note:** Steps 2a-2c could be combined into a single AI call per group (identify + define together), or kept separate. A combined call is more efficient but the prompt is more complex. Decide during implementation.

### Step 3: Video Matches

Same as current — lightweight matching of sections to video library. Per-section or per-group, doesn't need redesign.

## Schema Changes

### Sections table — minor updates

Current:
```
sections:
  chapterId → chapters
  sectionKey: string
  title?: string
  description?: string
  markdownContent: string
  order: number
  videoStyle?: string
  aiSuggestedVideoStyle?: string
```

Changes:
- `markdownContent` now starts as the raw text slice (set during split step), then gets definition links added during annotation step
- Consider adding `rawContent?: string` if we want to preserve the original slice separate from the annotated version. **Decision: skip for now** — if we need to re-annotate, we can strip `[term](#def-slug)` links programmatically, or re-split from chapter `rawText`. Keep it simple.

### No other schema changes needed

The `chapters`, `definitions`, `bookDefinitions`, `definitionOccurrences`, and `processingJobs` tables are unchanged.

### ProcessingJobs status values

Current: `pending → splitting → identifying_terms → generating_definitions → matching_videos → completed | failed`

Updated: `pending → splitting → annotating → matching_videos → completed | failed`

The `identifying_terms` and `generating_definitions` steps merge into `annotating` since they happen together per group.

## File-by-File Changes

### Must change:

| File | Change |
|------|--------|
| `src/lib/ai/types.ts` | New types: `SectionBoundary`, updated `AIProvider` interface. `SectionSplit` renamed or repurposed. `TermIdentification` updated for occurrences array (keep uncommitted change). |
| `src/lib/ai/prompts.ts` | Rewrite `SPLIT_INTO_SECTIONS` (return boundaries, not text). Possibly merge `IDENTIFY_TERMS` + `GENERATE_DEFINITIONS` into one prompt. Update all prompts for new architecture. |
| `src/lib/ai/claude-provider.ts` | Implement new provider interface. Keep `runQuery`/`runQueryWithTools` pattern (keep uncommitted fixes). New methods for boundary splitting and sliding-window annotation. |
| `src/lib/ai/mock-provider.ts` | Update to match new provider interface. |
| `src/lib/ai/mock-provider.test.ts` | Update tests for new interface. |
| `cli/process-chapter.ts` | Major rewrite. New pipeline: split → sliding window annotate → video match. New section-creation logic (code splits text at boundaries). |
| `convex/processing.ts` | Update `saveProcessingResults` to handle the new flow. May need a separate mutation for saving sections (split step) vs. saving annotations (annotate step). |

### Keep as-is (from uncommitted changes):

| File | Reason |
|------|--------|
| `cli/lib/verify-links.ts` + test | Still useful for validating annotation consistency |
| `cli/lib/lookup.ts` (batch command) | Needed for batch definition lookups during annotation |
| `convex/lookup.ts` (`batchGetGlobalDefinitions`) + test | Needed for batch lookups |
| `ai-docs/claude-agent-sdk-system-prompts.md` | Good documentation updates |
| `ai-docs/book-import-context.md` | Good documentation updates (will need minor edits for new pipeline) |

### Rework from uncommitted changes:

| File | Issue |
|------|-------|
| `src/lib/ai/prompts.ts` | Prompt improvements are good but still assume old architecture (full markdownContent in response). Need rewriting for new boundary-based split. |
| `src/lib/ai/types.ts` | Occurrences array is good. But `SectionSplit` still has `markdownContent` as AI output — needs to become `SectionBoundary`. |
| `src/lib/ai/claude-provider.ts` | `runQuery`/`runQueryWithTools` fixes are good. But provider methods need rewriting for new interface. |

### Unchanged:

| File | Notes |
|------|-------|
| `cli/import-book.ts` | Import pipeline unchanged |
| `convex/schema.ts` | Schema mostly unchanged (only processingJobs status values) |
| All parser files | `epub-parser.ts`, `text-parser.ts`, `structure-detector.ts` unchanged |
| `cli/review-book.ts` | Review pipeline unchanged |

## Type & Interface Changes

### New/Updated Types (`src/lib/ai/types.ts`)

```typescript
// What the AI returns for the split step (lightweight boundary data)
export type SectionBoundary = {
  sectionKey: string;        // URL-friendly identifier
  title: string;             // Display title for the section
  description: string;       // 1-2 sentence summary for context pane
  startMarker: string;       // First ~10-20 words of the section (for text matching)
};

// A section with its text content (after code splits the chapter)
export type SectionContent = {
  sectionKey: string;
  title: string;
  description: string;
  content: string;           // The raw text slice from the chapter
  order: number;
};

// Term identification — keep the occurrences array from uncommitted changes
export type TermIdentification = {
  term: string;
  slug: string;
  occurrences: Array<{
    sectionKey: string;
    surroundingContext: string;
  }>;
  nonStandardUsage?: boolean;
};

// Definition draft — unchanged from current
export type DefinitionDraft = {
  term: string;
  slug: string;
  description: string;
  bookDescription?: string | null;
  type: "text" | "image";
  occurrences: Array<{
    sectionKey: string;
    inContext: string;
    anchorId: string;
  }>;
};

// Result of the annotate step for a group of sections
export type AnnotationResult = {
  terms: TermIdentification[];
  definitions: DefinitionDraft[];
  // Which sections had their markdownContent updated with def links
  annotatedSections: Array<{
    sectionKey: string;
    markdownContent: string;  // Text with [term](#def-slug) links added
  }>;
};

// Updated provider interface
export interface AIProvider {
  splitIntoSections(rawText: string, bookContext: {
    title: string;
    author: string;
    structureType?: string;
  }): Promise<SectionBoundary[]>;

  annotateAndDefine(
    sections: SectionContent[],       // The group of sections (sliding window)
    targetSectionKeys: string[],      // Which sections in the window to actually process
    authorName: string,
    bookId?: string,
    existingDefinitions?: Array<{     // Pre-looked-up global definitions
      slug: string;
      term: string;
      description: string;
    }>,
  ): Promise<AnnotationResult>;

  suggestVideoMatches(
    sections: Array<{ sectionKey: string; title: string; description: string }>,
    videoLibrary: Array<{ id: string; title: string; tags: string[]; description?: string }>,
  ): Promise<VideoMatch[]>;
}
```

### Key changes from current interface:
1. `splitIntoSections` returns `SectionBoundary[]` instead of `SectionSplit[]` (no text in response)
2. `identifyTerms` and `generateDefinitions` merged into `annotateAndDefine` (one call per sliding window group)
3. `annotateAndDefine` receives pre-looked-up existing definitions (no Bash tools needed for lookups)
4. `annotateAndDefine` also returns the annotated section text (with def links added)

### Open question: should the AI or the code add `[term](#def-slug)` links?

**Option A — AI adds links:** The annotate prompt asks Claude to return the section text with links added. Risk: echoing text back (though sections are small, ~150-300 words, so this is manageable). Benefit: the AI knows exactly which word instance to link.

**Option B — Code adds links:** The AI returns term positions (character offsets or exact text matches), code inserts the links. Benefit: no text echoing. Risk: matching the right instance of a word, especially for common terms.

**Recommendation:** Option A is fine for section-sized text (~150-300 words). The original problem was echoing 46K-char chapters. A 300-word section is ~1500 characters — trivially small. The AI can reliably return the annotated text for a single section. This also simplifies the code significantly.

If Option A, then `annotateAndDefine` could be split into two calls:
1. Identify terms + generate definitions (returns terms, definitions, anchor IDs)
2. Annotate sections (returns section text with links added, using the definitions from step 1)

Or combined into one call if the prompt isn't too complex. Try combined first, split if quality suffers.

## Prompt Changes

### SPLIT_INTO_SECTIONS (rewrite)

**Current:** Asks AI to return full `markdownContent` with definition links for each section. BROKEN for long chapters.

**New:** Asks AI to identify section boundaries only. Returns titles, descriptions, and start markers. No text echoing.

Key prompt elements:
- Section target size: ~150-300 words (one screen of reading)
- Thematic grouping — split at natural conceptual breaks
- For aphoristic works (Nietzsche): group related aphorisms thematically
- For dialogues (Plato): split at natural conversation breaks
- For continuous prose: split at argument transitions
- `sectionKey` should be descriptive and stable (not numbered)
- Include book context (title, author, structureType) so AI knows the work's format

### IDENTIFY_TERMS + GENERATE_DEFINITIONS (merge into ANNOTATE_AND_DEFINE)

**Current:** Two separate prompts. IDENTIFY runs on all sections at once, GENERATE runs on all terms at once with Bash tools for lookup. Both can produce oversized output.

**New:** One prompt per sliding window group. Receives:
- The text of ~5-10 sections (context window)
- Which sections to process (target sections)
- Pre-looked-up existing global definitions
- Author name and book context

Returns:
- Terms with occurrences
- Definition drafts (3-layer)
- Annotated section text (with `[term](#def-slug)` links)

Key prompt elements:
- Keep all the pedagogical guidance from the current prompts (linking threshold, compound phrases, grammatical variants, anchor ID convention)
- Keep the 3-layer definition system (global, book-level, in-context)
- Reuse existing global definitions when provided
- The AI no longer needs Bash tools for lookup — definitions are pre-fetched and passed in the prompt

### SUGGEST_VIDEO_MATCHES (minimal change)

Mostly unchanged. Works on section titles/descriptions, which are small. No output size issues.

## Processing Flow in `cli/process-chapter.ts`

```
async function processChapter(chapterId: string) {
  // 1. Fetch chapter + book from Convex
  const chapter = await client.query(...)
  const book = await client.query(...)

  // 2. Split into sections
  const boundaries = await provider.splitIntoSections(chapter.rawText, {
    title: book.title,
    author: book.author,
    structureType: book.structureType,
  });

  // 3. Code splits text at boundaries
  const sections = splitTextAtBoundaries(chapter.rawText, boundaries);
  // Validate: all text covered, no gaps

  // 4. Save sections to Convex (markdownContent = raw text slice for now)
  await saveSections(chapterId, sections);

  // 5. Sliding window annotation
  const windowSize = 8;  // sections per window
  const targetSize = 5;  // sections to actually process per window
  const overlap = windowSize - targetSize;  // context overlap

  for (let i = 0; i < sections.length; i += targetSize) {
    const windowStart = Math.max(0, i - Math.floor(overlap / 2));
    const windowEnd = Math.min(sections.length, windowStart + windowSize);
    const window = sections.slice(windowStart, windowEnd);
    const targetKeys = sections.slice(i, Math.min(i + targetSize, sections.length))
      .map(s => s.sectionKey);

    // 5a. Collect all term slugs from this window (from AI or pre-pass)
    // 5b. Batch lookup existing definitions
    const existingDefs = await batchLookup(termSlugs);

    // 5c. Annotate and define
    const result = await provider.annotateAndDefine(
      window, targetKeys, book.author, book._id, existingDefs
    );

    // 5d. Save definitions and update sections
    await saveAnnotations(chapterId, result);
  }

  // 6. Video matches
  const videoLibrary = await client.query(...);
  const matches = await provider.suggestVideoMatches(sections, videoLibrary);
  await saveVideoMatches(matches);

  // 7. Update chapter status
  await updateChapterStatus(chapterId, "review");
}
```

## Handling the Batch Lookup Without Bash Tools

A key simplification: the AI no longer needs Bash tools during processing. Instead:

1. Before processing each window, the code collects likely term slugs (either from a quick pre-pass or from the previous window's results)
2. Code calls `batchGetGlobalDefinitions` directly via the Convex client
3. Existing definitions are passed into the AI prompt as context
4. The AI reuses them or generates new ones

This eliminates the need for `runQueryWithTools` in the annotation step. All AI calls become simple text generation (`runQuery` with `tools: []`), which is faster and more reliable.

The batch lookup CLI command (from uncommitted changes) is still useful for the `review-book` tool and manual inspection, but the core processing pipeline no longer needs Claude to run Bash commands.

## User-Uploaded Content

Future customers will upload their own text. The same pipeline applies:
1. Store uploaded text as chapter `rawText`
2. Split into sections (same AI step)
3. Annotate with definitions (same sliding window)
4. Definitions scoped to user's book (private, with `bookId` set)

The pipeline is the same for public imports and private uploads. The only difference is visibility scoping on definitions.

## Existing Imported Data

Books already imported (Beyond Good and Evil, possibly Steiner) have chapters with `rawText` but no sections. After implementing the new pipeline, reprocess these chapters. No re-import needed — the chapter `rawText` is the starting point.

## What to Do with Uncommitted Changes

The working tree has uncommitted changes from the previous session. Here's what to do with them:

### Commit as-is (good changes):
- `cli/lib/verify-links.ts` + `cli/lib/verify-links.test.ts` — useful utility
- `convex/lookup.ts` (`batchGetGlobalDefinitions`) + `convex/lookup.test.ts` — needed
- `cli/lib/lookup.ts` (batch command) — useful CLI tool
- `ai-docs/claude-agent-sdk-system-prompts.md` — documentation improvements

### Commit then rework:
- `src/lib/ai/types.ts` — the occurrences array on `TermIdentification` is good. Will need further changes for new `SectionBoundary` type and updated `AIProvider` interface.
- `src/lib/ai/claude-provider.ts` — `runQuery`/`runQueryWithTools` fixes are good (tools: [], maxTurns: 1, timing). Provider methods will need rewriting.
- `src/lib/ai/mock-provider.ts` + test — occurrences handling is good. Will need updating for new interface.
- `cli/process-chapter.ts` — verify-links integration is good. Pipeline needs major rewrite.
- `src/lib/ai/prompts.ts` — improved guidance is good reference material. Prompts need rewriting for new architecture.
- `ai-docs/book-import-context.md` — good updates, will need minor edits for new pipeline.

### Discard:
- Deleted files (`ai-docs/upload-video-context.md`, `ai-docs/upload-video.md`, `ai-docs/video-generation-prompts.md`) — these were removed intentionally, keep the deletion.

### Recommended approach:
1. Commit all uncommitted changes as a "WIP: processing improvements from previous session" commit
2. Then implement the redesign on top

This preserves the good work and gives a clean base to build on.

## Open Implementation Details

These are decisions to make during implementation, not blockers:

1. **Boundary mechanism**: Start with first-words markers. If unreliable, try line-number ranges.
2. **Combined vs. separate identify+define**: Try combined first (one AI call per window). Split if quality suffers.
3. **Window size tuning**: Start with 8 sections per window, 5 target sections. Adjust based on token counts and quality.
4. **Chapter title cleanup**: The import step doesn't clean up chapter titles (e.g., "CHAPTER I. PREJUDICES OF PHILOSOPHERS — 1. The Will to Truth, which is to tempt us to many a hazardous"). Consider adding a lightweight AI title-cleanup step during import. Not blocking — can be done later.
5. **URL structure for sections**: Still open whether sections are separate pages or scroll targets. Not blocking for pipeline work.
