# Session: Processing Pipeline Optimization — March 18, 2026 (continued)

## What Was Accomplished

### Performance Optimization of the Claude Agent SDK Pipeline

The earlier session identified that the annotation step was too slow (3.5 min per section, 60+ min per chapter). This session diagnosed the root causes and implemented a series of optimizations.

### Root Cause Analysis

The bottleneck was NOT primarily rate limiting. It was:

1. **Extended thinking** — The Claude Agent SDK defaults to `thinking: { type: 'adaptive' }`. For structured output tasks, the model was spending 60-100+ seconds in invisible reasoning before generating output. This was the biggest contributor to the 173-second gap.

2. **Massive output generation** — The old ANNOTATE_AND_DEFINE prompt generated full 3-layer definitions (global + book + in-context) for all terms in one call. A single window with 20-30 terms produced 30-50K chars of definition text. At ~80 tokens/sec, that's 2-3 minutes of pure generation time.

3. **Full CLI overhead** — Each `query()` spawns a subprocess that loads hooks (Vercel plugin), settings, and CLAUDE.md. Unnecessary for a text annotation task.

### Optimizations Implemented

#### 1. SDK Configuration (`claude-provider.ts`)
- `thinking: { type: 'disabled' }` — eliminated 60-100s of reasoning overhead per call
- `effort: 'low'` for mechanical tasks (identify, annotate), `'medium'` for definitions
- `settingSources: []` — no CLAUDE.md, no hooks, no Vercel plugin loaded
- `systemPrompt: "You are a philosophy text annotator..."` — minimal custom prompt instead of full Claude Code persona
- `persistSession: true` + `resume: sessionId` — session caching for the 3-call pipeline

#### 2. Separated Definition Layers
- **Global definitions** — NOT generated during chapter processing. Stub records created (term + slug only). Will be generated in a separate batch workflow.
- **Book-level definitions** — Same approach. Separate workflow.
- **In-context definitions** — Generated one at a time during chapter processing. Each call produces just 2-3 sentences (~500-700 chars, 5-7 seconds).

#### 3. 3-Step Session-Cached Pipeline
Per window of 3 target sections:
1. **Identify terms** (~20-40s) — sends section text, establishes session cache
2. **Generate in-context** (5-7s × N terms) — one call per term occurrence, session-cached. Each call sends just the term name and surrounding context.
3. **Annotate text** (~30-75s) — adds `[term](#def-slug)` links to section markdown, session-cached

#### 4. Larger Batches
- `WINDOW_SIZE`: 3 → 5 (more context per window)
- `TARGET_SIZE`: 1 → 3 (process 3 sections per window, down from 18 separate windows to 6-7)

#### 5. Author Short Name
- `shortAuthorName("Nietzsche, Friedrich Wilhelm")` → `"Nietzsche"`
- In-context definitions now say "Here, Nietzsche..." instead of "Here, Nietzsche, Friedrich Wilhelm..."

#### 6. Robust Start Marker Matching (`cli/lib/split-text.ts`)
- **Alphanumeric-only matching** — strips all punctuation, whitespace, quotes, dashes before comparison. Handles EPUB formatting, curly quotes, AI copying errors (e.g., missing commas).
- **Prefix fallback** — if full marker fails, tries progressively shorter prefixes (down to 6 words). Handles AI inaccuracy at marker endpoints.
- Fixed a persistent bug where `"the truth"` in the marker didn't match `"the truth,"` in the text.

### Results

**Chapter I (48K chars, 19 sections, 169 definitions)**:
- Old approach: ~27 min (definitions step dominated at 2-3 min per window)
- New approach: similar total time but much more granular progress and resilient to failures

**Chapter II (43K chars, 18 sections, 167 definitions)**:
- Successfully processed with the new pipeline
- Each in-context definition: 5-7 seconds
- Total: ~25-30 min for the full chapter

**The annotate step has a recurring bug**: some windows produce 0 annotated sections (the model returns valid-looking JSON but it doesn't parse into the expected `annotatedSections` array). This affects ~2 of 6 windows. Needs investigation — likely a JSON key or format mismatch.

### New Prompt Architecture

| Prompt | File | Purpose | Output Size |
|--------|------|---------|-------------|
| `SPLIT_INTO_SECTIONS` | prompts.ts | Boundary markers for section splits | ~8K chars |
| `IDENTIFY_TERMS` | prompts.ts | Term list for a window of sections | ~7-12K chars |
| `GENERATE_IN_CONTEXT` | prompts.ts | Single in-context definition (2-3 sentences) | ~500-700 chars |
| `ANNOTATE_SECTIONS` | prompts.ts | Add `[term](#def-slug)` links to section markdown | ~5-10K chars |
| `SUGGEST_VIDEO_MATCHES` | prompts.ts | Match video styles to sections | ~4K chars |

The old `ANNOTATE_AND_DEFINE` prompt (all 3 layers in one call) is retired.

## What Needs To Be Done Next

### 1. Fix the Annotate Step Bug (HIGH PRIORITY)
The annotate call sometimes returns 0 sections. The model generates output (~6-10K chars) but `extractJsonObject(text).annotatedSections` comes back empty. Need to:
- Log the raw annotate response to see what format it's actually returning
- May need to be more lenient in parsing (try multiple JSON keys, handle arrays vs objects)
- Or improve the prompt to be more explicit about the exact JSON structure

### 2. Global Definition Batch Workflow (NEW CLI COMMAND)
Create `pnpm generate-definitions` that:
- Queries all definition stubs (where `description` equals the term name — the placeholder)
- For each stub, generates a proper global definition (100-200 words, neutral, accessible)
- Can be run as a batch job, independent of chapter processing
- Could process 10-20 definitions per session-cached call
- Should be idempotent — skip definitions that already have real descriptions

### 3. Book-Level Definition Workflow (NEW CLI COMMAND)
Create `pnpm generate-book-definitions` that:
- For a given book, reviews all term occurrences
- Determines which terms have non-standard usage by this author
- Generates book-level definitions only where needed
- Should reference the global definition for comparison
- Could use the book's full term corpus as context

### 4. Incremental Processing & Recovery
Currently, if the pipeline fails partway through a window, all progress for that window is lost (only saved at the end of each window). Should save each in-context definition to the database immediately after generation, so partial progress survives failures.

### 5. Quality Review of In-Context Definitions
The in-context definitions are generated without seeing the full context of other definitions in the section. This could lead to:
- Repetitive phrasing across definitions in the same passage
- Missing cross-references between related terms
- Consider a post-processing review step that sees all definitions for a section together

### 6. Process Remaining Chapters
Beyond Good and Evil has 11 chapters. Two are processed (I and II). The remaining 9 can be processed with the current pipeline:
- Book ID: `j572y9zf6ea4h32ptgsnba7kad835rda`
- Chapter I: `j97c81t5109kvx1rz091q4j1518345jm` (done)
- Chapter II: `j975p5tq0cq9qc28jmhqzhsv49834jhv` (done)
- Chapters III-IX + Preface + Concluding Poem: need IDs looked up

### Files Modified in This Session

**Core pipeline**:
- `src/lib/ai/claude-provider.ts` — rewritten with 3-call session pipeline, performance options, `shortAuthorName()`
- `src/lib/ai/prompts.ts` — added `IDENTIFY_TERMS`, `GENERATE_IN_CONTEXT`, `ANNOTATE_SECTIONS`; retired `ANNOTATE_AND_DEFINE`
- `cli/process-chapter.ts` — updated WINDOW_SIZE/TARGET_SIZE
- `cli/lib/split-text.ts` — rewritten `indexOfNormalized()` with alphanumeric-only matching + prefix fallback

**Also modified by user during session**:
- `src/lib/ai/mock-provider.ts` — updated `suggestVideoMatches` signature
- `convex/reading.ts` — added video fallback for sections without videoStyle
- `convex/processing.ts` — added optional `videoStyle` field to section save mutations
