# Book Import & Processing — Agent Context

This document describes all the CLI tools available for importing, processing, and reviewing books on the Be-ing philosophy reading platform. Use these tools to automate the full pipeline.

## Prerequisites

- **`pnpm convex dev` must be running in a separate terminal.** The import and processing commands talk to the Convex dev backend. If the dev server isn't running, mutations will fail against the production schema (which may differ from local code).
- `NEXT_PUBLIC_CONVEX_URL` must be set (in `.env.local` or exported)
- Claude Code must be installed for AI processing steps

Export the Convex URL before running commands (find yours in the Convex
dashboard, or copy it from `.env.local`):
```bash
export NEXT_PUBLIC_CONVEX_URL=https://YOUR-DEPLOYMENT.convex.cloud
```

## Pipeline Overview

```
Import book → Process each chapter → Generate global definitions → Review
```

1. **Import** creates the book and chapters in Convex (status: draft)
2. **Process** runs AI on each chapter: splits into sections, then for each batch of sections makes one combined call that identifies terms and writes their in-context definitions; code inserts the `[term](#def-slug)` links. Global definitions are created as stubs (description = term name).
3. **Generate definitions** fills in all stub global definitions with proper 2-4 sentence descriptions
4. **Review** checks all definitions for consistency, bias, and accessibility

## Commands

### pnpm import-book

Downloads a book from Project Gutenberg (or a local file), parses it into chapters, detects the work's structure with AI, generates metadata, and creates the book + chapters in Convex.

```bash
# Import by Gutenberg ID (preferred when Gutendex API is up)
pnpm import-book -- --id 3296

# Search and pick interactively
pnpm import-book -- --search "meditations marcus aurelius"

# Import from a local EPUB or text file
pnpm import-book -- --file ./downloads/republic.epub
```

**Output:** Prints the book ID and all chapter IDs. Chapters are classified as `content`, `frontmatter`, or `backmatter`. Only content chapters need processing.

**Finding Gutenberg IDs:** Search at https://gutendex.com/books?topic=philosophy or browse https://www.gutenberg.org/ebooks/bookshelf/57

#### Gutenberg API fallback

The Gutendex API (`gutendex.com`) can be unreliable (503 errors, connection timeouts). When `--id` fails:

```bash
# Download text directly from Gutenberg
curl -L -o /tmp/book.txt "https://www.gutenberg.org/cache/epub/{ID}/pg{ID}.txt"

# Import from the downloaded file
pnpm import-book -- --file /tmp/book.txt
```

#### Interactive prompts with `--file`

The `--file` mode prompts for **Book title** and **Author** via stdin. When running programmatically (e.g., from a script or agent), use `expect` to handle these prompts:

```bash
expect -c '
set timeout 600
spawn pnpm import-book -- --file /tmp/book.txt
expect "Book title:"
send "The Title\r"
expect "Author:"
send "Author Name\r"
expect -timeout 600 eof
'
```

**Important:** The `set timeout 600` is critical — the AI steps (structure detection, metadata generation) can take 30-120 seconds each. The default `expect` timeout of 10 seconds will cause silent failures.

**Do NOT use piped stdin** (`printf "title\nauthor\n" | pnpm import-book ...`) — the piped stdin interferes with the Claude Agent SDK, which also reads from stdin. Use `expect` instead.

### pnpm process-chapter \<chapterId\>

Processes a single chapter with AI using a batched pipeline: one combined identify-and-define AI call per batch of sections, with links inserted deterministically in code.

```bash
pnpm process-chapter j978g85s99bpxq6h98ctjshb2x832ch6
```

**What it does:**

1. **Split** — AI identifies section boundaries; code splits the text at those markers
2. **Annotate & define (batched)** — Sections are grouped into consecutive batches of 4. One AI call per batch identifies the philosophical terms in those sections AND writes a concise in-context definition (25-60 words) for every occurrence, returning a single JSON payload (`IDENTIFY_AND_DEFINE` prompt → `annotateAndDefineBatched`). No session resume, no context-only sections — each section is sent exactly once.
3. **Insert links (code-side)** — `src/lib/ai/annotate-links.ts` adds `[term](#def-slug)` markdown links from the definitions data with a pure function (longest-match-first so compounds beat their parts, links every occurrence, preserves casing). No AI call — byte-identical text, and the old "annotate returned 0 sections" parse-failure mode is gone by construction.
4. **Video matches** — Suggests ambient video styles for sections (if video library exists)

**Batches:** Sections are processed in consecutive, non-overlapping batches of 4 (`BATCH_SIZE`). A single anchor counter (`slugCounts`) is shared across every batch in the chapter, so a term that recurs in a later batch gets a unique anchor ID (`def-slug-2`, …) instead of colliding with its first-batch occurrence — the reader keys in-context definitions by anchor ID across the whole chapter, so a collision would make one occurrence shadow another.

**Unlinked occurrences are dropped:** If the model records an occurrence for a bare term that only ever appears inside a compound phrase (e.g. "ontological" where only "ontological poverty" occurs), code-side linking correctly links nothing for it. Those orphan occurrences (and any definition left with zero links) are dropped before the Convex write, so `verifyLinks` stays clean.

**Definition stubs:** Global definitions are NOT generated during chapter processing. Stub records (term + slug only, description = term name) are created. Use `pnpm generate-definitions` to fill these in afterward.

**Each batch is an independent AI call** (`persistSession: false`) — no session is carried across batches or chapters. Global definition records are deduplicated by slug in Convex, so processing chapters sequentially keeps stub creation orderly (the first book to use a term creates its stub).

#### Claude Agent SDK configuration

The provider (`src/lib/ai/claude-provider.ts`) uses `runQuery` for all steps:

- `tools: []` — no tools, pure text generation
- `thinking: { type: 'disabled' }` — eliminates 60-100s reasoning overhead
- `effort: 'low'` — mechanical tasks don't need deep reasoning
- `settingSources: []` — no CLAUDE.md, hooks, or Vercel plugin loaded
- `persistSession: false` — each batched annotate call is self-contained; there is no session to resume

#### --videos-only flag

Re-run video matching on an already-processed chapter without reprocessing:

```bash
pnpm process-chapter <chapterId> --videos-only
```

### pnpm generate-definitions

Generates proper global definitions for all stub definitions in the database. Run this after processing chapters.

```bash
# See what would be generated (and how many AI calls it takes)
pnpm generate-definitions --dry-run

# Generate all stubs (batched)
pnpm generate-definitions

# Force one call per term (legacy path; useful for debugging quality)
pnpm generate-definitions --no-batch
```

**What it does:**
- Queries all definitions where `description === term` (the stubs from chapter processing)
- Generates a 1-3 sentence (30-80 word) definition for each — neutral, modern, accessible to an 8th grader, not biased toward any author
- **Batches ~18 terms per AI call** (`GENERATE_GLOBAL_DEFINITIONS_BATCH`) so the static criteria + examples (~1,100 tokens) are sent once per batch instead of once per term
- **Per-term fallback:** any term a batch omits or returns malformed is retried with the single-term prompt (`GENERATE_GLOBAL_DEFINITION`); a whole-batch parse failure retries every term in that batch singly
- Idempotent — skips definitions that already have real descriptions (the stub query only returns unfilled ones)
- Uses `effort: 'low'` — the LLM knows philosophical terms without needing to reason

**Flags & tuning:**
- `--dry-run` — list the stubs and the number of AI calls, without saving
- `--no-batch` — one call per term (the pre-batching path)
- `DEFINITION_BATCH_SIZE` env var — override the default batch size of 18

**Throughput:** batching collapses _N_ single-term calls into ⌈_N_/18⌉ calls. In the PR #3 A/B run this phase spent ~410–440s on 83–90 terms one call each (~5s/term); batching sends the ~1,100-token criteria+examples prompt once per ~18 terms instead of once per term, cutting this phase's prompt-token cost ~15–20× and its wall-clock substantially (far fewer calls, no repeated prompt processing). Output length is unchanged, so exact wall-clock depends on it. Single-term generation (the `--no-batch` and fallback path) remains ~5–8s per definition.

### pnpm review-book \<bookId\>

Reviews all definitions for a book after processing. Checks for accuracy, consistency, bias, and accessibility.

```bash
pnpm review-book j579n2qeg23mv4w1srs5d256mx8321aw
```

**What it checks:**
- Are global definitions correct and neutral?
- Are they consistent across chapters?
- Are any biased toward this specific author?
- Would an 8th grader understand them?

**Output:** A structured quality report with issues, suggestions, and a 1-10 score.

### pnpm lookup \<command\>

Query the definition database. Useful for inspecting what's been created.

```bash
# Look up a specific term's global definition and occurrences
pnpm lookup definition ontology

# Batch lookup multiple terms at once (faster than individual lookups)
pnpm lookup batch ontology contingency eudaimonia logos

# Search for terms by name
pnpm lookup search "being"

# List all terms defined for a book
pnpm lookup book-terms j579n2qeg23mv4w1srs5d256mx8321aw

# Show overall statistics
pnpm lookup stats
```

## Full Workflow Example

Import and process a single book:

```bash
# 1. Import
pnpm import-book -- --id 3296
# Note the book ID and content chapter IDs from the output

# 2. Process each content chapter (skip frontmatter/backmatter)
pnpm process-chapter <chapter1-id>
pnpm process-chapter <chapter2-id>
pnpm process-chapter <chapter3-id>
# ... repeat for all content chapters

# 3. Generate global definitions for any new stubs
pnpm generate-definitions

# 4. Review
pnpm review-book <book-id>
```

## Batch Workflow

To import and process multiple books, run them sequentially. Definitions accumulate — terms defined in earlier books are reused by later ones.

```bash
# Import all books first
pnpm import-book -- --id 3296    # Augustine's Confessions
pnpm import-book -- --id 14328   # Boethius
pnpm import-book -- --id 21152   # Bernard of Clairvaux

# Process all chapters for each book
# (use chapter IDs from the import output)

# Generate definitions once after all chapters are processed
pnpm generate-definitions

# Review each book
pnpm review-book <book1-id>
pnpm review-book <book2-id>
```

## Troubleshooting

### Import hangs or fails silently
- **Convex dev server not running.** Start `pnpm convex dev` in another terminal first.
- **Schema mismatch.** If the Convex dev server fails to start with a schema validation error, the existing data doesn't match the current schema. You'll need to migrate the data or adjust the schema. Check the error message for which field is mismatched.
- **Gutendex timeout.** Use the direct Gutenberg download fallback (see above).
- **`--file` mode hangs.** The interactive prompts conflict with piped stdin. Use `expect` (see above).

### Processing takes too long
- **Model choice.** Default is `opus` (best quality, best term selection). Use `CLAUDE_MODEL=sonnet` for faster processing, `haiku` for fastest (but lower quality — may hallucinate or over-define common words).
- **Check timing.** Each step logs elapsed time. The annotate phase is now ~1 AI call per 4 sections (was ~1 per term occurrence). On a 10-section sample chapter the A/B measured the annotate phase dropping from 106 calls / ~12 min to 3 calls / ~3 min with `opus`. The largest remaining cost is the separate `pnpm generate-definitions` phase (still one call per term).

### Annotate step returns 0 sections (resolved)
This was a failure mode of the old AI annotate step, which asked the model to re-emit the full section text with links and sometimes returned unparseable JSON. Links are now inserted in code (`src/lib/ai/annotate-links.ts`), so this no longer happens. If a section comes back unlinked it means no terms were identified in it, not a parse failure.

## Notes

- **Processing order matters for definitions.** The first book to use a term creates the global definition stub. Process chapters sequentially, not in parallel.
- **Frontmatter/backmatter chapters** (table of contents, foreword, Gutenberg license, etc.) are imported but tagged — they don't need processing.
- **The `--` before flags** is required by pnpm to pass arguments to the script (e.g., `pnpm import-book -- --id 3296`).
- **Model selection:** Default is `opus` (best quality and term selection). Set `CLAUDE_MODEL=sonnet` for faster processing, or `haiku` for fastest (lower quality).
- **After all books are processed**, run `pnpm lookup stats` to see totals.
- **Global definitions are generated separately** from chapter processing. This keeps chapter processing fast and allows batch generation across all books at once.

### pnpm test-definitions \<path-to-text-file\>

Test definition quality on a raw text file without touching the database. Runs split → annotate & define → global definitions and writes results to markdown files in the same directory. Includes an A/B `--pipeline` flag for comparing the production batched path against the retired legacy per-occurrence path.

```bash
# Default model (opus), legacy pipeline (the A/B baseline)
pnpm test-definitions books/test/being-hart-3-1.md

# Batched pipeline — the same path production process-chapter uses
pnpm test-definitions books/test/being-hart-3-1.md --pipeline batched

# A specific model
CLAUDE_MODEL=sonnet pnpm test-definitions books/test/being-hart-3-1.md --pipeline batched
```

**Pipelines:**
- `batched` (production) — consecutive batches of 4 sections; one combined identify-and-define call per batch, links inserted in code, one shared anchor counter across batches.
- `legacy` (regression only) — sliding windows of 5 (3 targets + 2 context); one identify call plus one in-context call per term occurrence, session-resumed. Retained solely for this A/B comparison; production no longer uses it.

**Output files** (named by model and pipeline):
- `output-definitions-{model}-{pipeline}.md` — all definitions in readable format (global + in-context)
- `output-sections-{model}-{pipeline}.md` — annotated section text with links

Each file's header records the model, pipeline, timestamp, total time, and AI-call counts (annotate + global-definition) for side-by-side comparison.
