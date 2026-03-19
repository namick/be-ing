# Session: Processing Pipeline Refactor — March 18, 2026

## What Was Done

### Processing Pipeline Redesign (fully implemented, all tests passing)

Implemented the architecture from `ai-docs/tmp/processing-redesign.md`. The old pipeline asked the AI to echo back full chapter text in JSON responses, exceeding output token limits on long chapters (e.g., 48K chars for Nietzsche's Chapter I). The new pipeline uses lightweight boundary markers and sliding window annotation.

#### Core Changes

**New types** (`src/lib/ai/types.ts`):
- `SectionBoundary` — what AI returns for split step (sectionKey, title, description, startMarker)
- `SectionContent` — section with its text content after code splits at boundaries
- `AnnotationResult` — terms, definitions, and annotated section text from a sliding window
- Updated `AIProvider` interface: `splitIntoSections()` returns boundaries, `annotateAndDefine()` replaces separate `identifyTerms()`/`generateDefinitions()`

**New utilities** (with TDD tests):
- `cli/lib/split-text.ts` — `splitTextAtBoundaries(rawText, boundaries)`: finds startMarkers in text (whitespace-normalized matching), splits text at those positions. 12 tests.
- `cli/lib/sliding-window.ts` — `computeWindows(sections, windowSize, targetSize)`: computes overlapping windows for annotation. 15 tests.

**Updated prompts** (`src/lib/ai/prompts.ts`):
- `SPLIT_INTO_SECTIONS` — rewritten to return boundary markers only (no text echo)
- `ANNOTATE_AND_DEFINE` — merged `IDENTIFY_TERMS` + `GENERATE_DEFINITIONS` into one prompt per window
- `RESTRUCTURE_CHAPTERS` — also converted to boundary-based (was hitting same text-echo problem)

**Updated providers**:
- `src/lib/ai/claude-provider.ts` — new interface, removed `runQueryWithTools` (no Bash tools needed), added `extractJsonObject` for annotation results, added verbose logging and 5-minute timeout
- `src/lib/ai/mock-provider.ts` — updated for new interface (16 tests)
- `src/lib/ai/parse-json-response.ts` — added `extractJsonObject()` alongside existing `extractJsonArray()`

**Updated pipeline** (`cli/process-chapter.ts`):
- Complete rewrite: split → save sections → sliding window annotate → video match → finalize
- Currently configured: WINDOW_SIZE=3, TARGET_SIZE=1 (process 1 section at a time, with prev/next as context)

**Updated Convex**:
- `convex/schema.ts` — processingJobs status: `identifying_terms`/`generating_definitions` → `annotating`
- `convex/processing.ts` — added `saveSectionsFromSplit`, `saveAnnotationResults`, `finalizeProcessing` mutations
- `convex/aiProcess.ts` + `convex/aiProviders/mock.ts` — updated for new architecture
- `convex/aiProcess.test.ts` — rewritten for new API (21 tests)

**Other updates**:
- `cli/lib/verify-links.ts` — updated imports for new types
- `src/components/review/ProcessingStatus.tsx` — updated status labels
- `src/components/admin/ChapterStatusRow.tsx` — updated status labels

**Bug fixes found during testing**:
- EPUB restructure bug: `import-book.ts` was passing raw binary EPUB buffer to AI restructure instead of parsed chapter text. Fixed to concatenate parsed chapter content.
- EPUB whitespace bug: AI-generated startMarkers didn't match EPUB text with embedded newlines/indentation. Fixed `splitTextAtBoundaries` to use whitespace-normalized matching (`indexOfNormalized()`).

### Test Results

297 tests passing across 32 test files. All pre-existing tests still pass. New test files:
- `cli/lib/split-text.test.ts` (12 tests)
- `cli/lib/sliding-window.test.ts` (15 tests)
- `src/lib/ai/mock-provider.test.ts` (16 tests, rewritten)
- `convex/aiProcess.test.ts` (21 tests, rewritten)

### Import Testing

Successfully imported "Beyond Good and Evil" by Nietzsche (Gutenberg #4363):
- EPUB parser found 4 raw chapters (content spread across 3 EPUB files)
- AI restructure correctly identified 11 divisions (Preface, Chapters I-IX, Concluding Poem) using new boundary-based approach
- Book saved to Convex with ID `j572y9zf6ea4h32ptgsnba7kad835rda`
- EPUB saved locally at `books/beyond-good-and-evil.epub` for reuse

### Processing Testing — Where We Got Stuck

Attempted to process Chapter I: Prejudices of Philosophers (48,783 chars, 18 sections).

**Split step**: Works. 84 seconds. AI returns 18 boundary markers, code splits text correctly.

**Annotation step**: Too slow via Claude Agent SDK.
- Window 1 (1 section target, ~10K char prompt): Took 209 seconds (3.5 minutes). Worked but slow.
- Window 2: Timed out at 5 minutes. Hit rate limiting after window 1.
- With 18 sections to process one-by-one, that's potentially 18 × 3.5 min = 63 minutes per chapter.

## The Claude Agent SDK Performance Problem

The Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`) spawns a full Claude Code CLI as a subprocess for each `query()` call. The subprocess communicates via JSON-lines over stdin/stdout. Each call:

1. Spawns a new process
2. Initializes the CLI environment (hooks, plugins, settings)
3. Makes the API call to Anthropic
4. Waits for response
5. Streams result back

**Observed timing** (from new verbose logging):
- `system: init` at ~0.5s (subprocess ready)
- **173 seconds of silence** before first assistant message (API call + response generation)
- `rate_limit_event` after completion (hit rate limit)
- Window 2 then waited 5+ minutes (queued behind rate limit)

The `rate_limit_event` is a key finding — the free Claude Code Pro plan has API rate limits that throttle consecutive calls.

**Why it's slow**:
1. Subprocess overhead per call (minor — ~1s)
2. The actual API response time through the CLI subprocess (~170s for a 10K prompt returning 16K result)
3. Rate limiting between calls (major — can add minutes of delay)

**Cost constraint**: Switching to the direct Anthropic API (`@anthropic-ai/sdk`) would be faster but costs money (API tokens). The Claude Agent SDK routes through Claude Code which is included in the Pro subscription.

## What Needs To Be Figured Out

### The core question: How to make annotation fast enough through the Claude Agent SDK?

Options to explore:

1. **Batch more aggressively** — Instead of 1 section per call, try 3-5 sections. Fewer total calls = fewer rate limit hits. The prompt might be 15-20K instead of 10K, but the output is the bottleneck.

2. **Reduce output size** — The annotation prompt asks for a LOT per call: identify terms, generate 3-layer definitions (100-200 words each), AND return annotated text. Could split into lighter passes.

3. **Use haiku model** — `CLAUDE_MODEL=haiku` would be faster and less likely to hit rate limits. Quality might be acceptable for term identification; could use sonnet only for definition generation.

4. **Process asynchronously** — Don't wait for each window; fire all queries and collect results. But rate limits might make this worse.

5. **Cache/reuse definitions** — Once global definitions exist in Convex, skip regenerating them. The batch lookup already works — just need more books processed to build the definition corpus.

6. **Pre-split the annotation prompt** — Instead of one combined call, do two lighter calls per section: (a) identify terms + define (~5K output), (b) annotate text with links (~2K output). The current combined prompt produces ~16K output per section.

7. **Use `outputFormat: { type: 'json_schema' }` option** — The Agent SDK supports structured output. Constraining the schema might reduce generation time by avoiding free-form prose.

8. **Accept the speed and run overnight** — 63 minutes per chapter × 9 chapters = ~9.5 hours for one book. Not great for dev iteration but might be acceptable for batch processing.

### Rate limit investigation needed

The `rate_limit_event` needs more investigation:
- What are the actual rate limits for Claude Code Pro?
- Is it tokens-per-minute, requests-per-minute, or both?
- Can we add a delay between calls to stay under limits?
- Does the CLI log more details about the rate limit (duration, limit type)?

### Files to reference

- `src/lib/ai/claude-provider.ts` — the `runQuery` function with logging/timeout
- `cli/process-chapter.ts` — the pipeline orchestration
- `cli/lib/split-text.ts` — boundary-based text splitting with whitespace normalization
- `cli/lib/sliding-window.ts` — window computation
- `src/lib/ai/prompts.ts` — all prompts (SPLIT_INTO_SECTIONS, ANNOTATE_AND_DEFINE, SUGGEST_VIDEO_MATCHES)
- `ai-docs/tmp/processing-redesign.md` — original architecture plan

### Uncommitted changes

All changes from this session are uncommitted. The working tree has a clean diff against the last commit (`d595c37`). Ready to commit when we decide on the path forward for the speed issue.

### Chapter IDs for testing

Book: `j572y9zf6ea4h32ptgsnba7kad835rda`
- Chapter I: `j97c81t5109kvx1rz091q4j1518345jm` (48K chars, 18 sections — used for testing)
- Chapter II: `j975p5tq0cq9qc28jmhqzhsv49834jhv`
- Chapter IV (Apophthegms): `j97f7e28n9em9zjpw08xfd8p95835m25` — short aphorisms, would be a good fast test case
