# Book Import & Processing — Agent Context

This document describes all the CLI tools available for importing, processing, and reviewing books on the Be-ing philosophy reading platform. Use these tools to automate the full pipeline.

## Prerequisites

- **`pnpm convex dev` must be running in a separate terminal.** The import and processing commands talk to the Convex dev backend. If the dev server isn't running, mutations will fail against the production schema (which may differ from local code).
- `NEXT_PUBLIC_CONVEX_URL` must be set (in `.env.local` or exported)
- Claude Code must be installed for AI processing steps

Export the Convex URL before running commands:
```bash
export NEXT_PUBLIC_CONVEX_URL=https://greedy-crab-587.convex.cloud
```

## Pipeline Overview

```
Import book → Process each chapter → Generate global definitions → Review
```

1. **Import** creates the book and chapters in Convex (status: draft)
2. **Process** runs AI on each chapter: splits into sections, identifies terms, generates in-context definitions, annotates text with links. Global definitions are created as stubs (description = term name).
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

Processes a single chapter with AI using a 3-step session-cached pipeline.

```bash
pnpm process-chapter j978g85s99bpxq6h98ctjshb2x832ch6
```

**What it does (3-step pipeline per sliding window):**

1. **Split** — AI identifies section boundaries; code splits the text at those markers
2. **Identify terms** — Sends section text, identifies philosophical terms and vocabulary. Establishes session cache.
3. **Generate in-context definitions** — One call per term occurrence (~3-5s each). Generates a concise explanation (25-60 words) of what the author means by this term in this specific passage. Session-cached.
4. **Annotate text** — Adds `[term](#def-slug)` markdown links to section text. Session-cached.
5. **Video matches** — Suggests ambient video styles for sections (if video library exists)

**Sliding window:** Sections are processed in windows of 5 (3 targets + 2 context). This gives the AI surrounding context for better term identification.

**Definition stubs:** Global definitions are NOT generated during chapter processing. Stub records (term + slug only, description = term name) are created. Use `pnpm generate-definitions` to fill these in afterward.

**Each invocation is a separate Claude session.** Process chapters sequentially — definitions created by earlier chapters are available to later ones via lookup.

#### Claude Agent SDK configuration

The provider (`src/lib/ai/claude-provider.ts`) uses `runQuery` for all steps:

- `tools: []` — no tools, pure text generation
- `thinking: { type: 'disabled' }` — eliminates 60-100s reasoning overhead
- `effort: 'low'` — mechanical tasks don't need deep reasoning
- `settingSources: []` — no CLAUDE.md, hooks, or Vercel plugin loaded
- `persistSession: true` + `resume: sessionId` — session caching for the 3-call pipeline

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
- **Check timing.** Each step logs elapsed time. Typical per-chapter: ~10 min with `opus` (mostly in-context definitions at ~3-5s each).

### Annotate step returns 0 sections
The annotate call sometimes returns valid-looking JSON that doesn't parse into the expected `annotatedSections` array. This affects ~2 of 6 windows. The pipeline continues — affected sections keep their unannotated text.

## Notes

- **Processing order matters for definitions.** The first book to use a term creates the global definition stub. Process chapters sequentially, not in parallel.
- **Frontmatter/backmatter chapters** (table of contents, foreword, Gutenberg license, etc.) are imported but tagged — they don't need processing.
- **The `--` before flags** is required by pnpm to pass arguments to the script (e.g., `pnpm import-book -- --id 3296`).
- **Model selection:** Default is `opus` (best quality and term selection). Set `CLAUDE_MODEL=sonnet` for faster processing, or `haiku` for fastest (lower quality).
- **After all books are processed**, run `pnpm lookup stats` to see totals.
- **Global definitions are generated separately** from chapter processing. This keeps chapter processing fast and allows batch generation across all books at once.

### pnpm test-definitions \<path-to-text-file\>

Test definition quality on a raw text file without touching the database. Runs the full pipeline (split → identify → in-context → annotate → global definitions) and writes results to markdown files in the same directory.

```bash
# Test with default model (opus)
pnpm test-definitions books/test/being-hart-3-1.md

# Test with a specific model
CLAUDE_MODEL=sonnet pnpm test-definitions books/test/being-hart-3-1.md
```

**Output files** (named by model):
- `output-definitions-{model}.md` — all definitions in readable format (global + in-context)
- `output-sections-{model}.md` — annotated section text with links

Each file includes a header with model, timestamp, total time, and counts for easy comparison.
