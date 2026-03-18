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
Import book → Process each chapter → Review the book
```

1. **Import** creates the book and chapters in Convex (status: draft)
2. **Process** runs AI on each chapter: splits into sections, identifies terms, generates three-layer definitions
3. **Review** checks all definitions for consistency, bias, and accessibility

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

Processes a single chapter with AI using the Claude Agent SDK. This is the core processing step.

```bash
pnpm process-chapter j978g85s99bpxq6h98ctjshb2x832ch6
```

**What it does:**
1. Splits the chapter into bite-sized reading sections, adding definition links for every occurrence of each term (not just the first)
2. Identifies philosophical terms, proper nouns, and advanced vocabulary across ALL sections — captures every occurrence with its surrounding context
3. Generates three layers of definitions:
   - **Global**: neutral, modern, accessible to an 8th grader, not biased toward any author
   - **Book-level**: how this author uses the term (only if different from standard usage)
   - **In-context**: what the author means in each specific passage (unique per occurrence)
4. Looks up existing global definitions before generating new ones (reuses them). Can batch-lookup multiple terms at once for efficiency.
5. Verifies that every `[term](#def-slug)` link in the markdown has a matching definition occurrence, and vice versa. Warns on mismatches but doesn't block.
6. Suggests video matches if a video library exists

**Each invocation is a separate Claude session.** Process chapters sequentially — definitions created by earlier chapters are available to later ones via the lookup tools.

#### Claude Agent SDK configuration

The provider (`src/lib/ai/claude-provider.ts`) uses two query modes:

- **`runQuery`** — `tools: []` (no tools), `maxTurns: 1`. Used for split, identify, and video match steps. Pure text generation — Claude returns JSON directly.
- **`runQueryWithTools`** — `tools: ["Bash"]`, `maxTurns: 10`. Used for definition generation, where Claude needs to run `npx tsx cli/lib/lookup.ts` to check for existing definitions.

**Critical:** The `tools: []` setting prevents Claude Code from using Read, Bash, Grep, etc. during text-only steps. Without this, Claude wastes turns on unnecessary tool calls and hits `error_max_turns`. This is different from `allowedTools` which only controls auto-approval.

### pnpm review-book \<bookId\>

Reviews all definitions for a book after processing. Checks for accuracy, consistency, bias, and accessibility.

```bash
pnpm review-book j579n2qeg23mv4w1srs5d256mx8321aw
```

**What it checks:**
- Are global definitions correct and neutral?
- Are they consistent across chapters?
- Are any biased toward this specific author?
- Should any terms have a book-level definition that don't?
- Would an 8th grader understand them?

**Output:** A structured quality report with issues, suggestions, and a 1-10 score.

### pnpm lookup \<command\>

Query the definition database. Useful for inspecting what's been created.

```bash
# Look up a specific term's global + book-level definitions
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

# 3. Review
pnpm review-book <book-id>
```

## Batch Workflow

To import and process multiple books, run them sequentially. Definitions accumulate — terms defined in earlier books are reused by later ones.

```bash
# Import all books first
pnpm import-book -- --id 3296    # Augustine's Confessions
pnpm import-book -- --id 14328   # Boethius
pnpm import-book -- --id 21152   # Bernard of Clairvaux
pnpm import-book -- --id 52958   # Julian of Norwich
pnpm import-book -- --id 1653    # Imitation of Christ
pnpm import-book -- --id 8120    # Teresa of Avila
pnpm import-book -- --id 5657    # Brother Lawrence

# Then process chapters for each book and review
# (use chapter IDs from the import output)
```

## Troubleshooting

### Import hangs or fails silently
- **Convex dev server not running.** Start `pnpm convex dev` in another terminal first.
- **Schema mismatch.** If the Convex dev server fails to start with a schema validation error, the existing data doesn't match the current schema. You'll need to migrate the data or adjust the schema. Check the error message for which field is mismatched.
- **Gutendex timeout.** Use the direct Gutenberg download fallback (see above).
- **`--file` mode hangs.** The interactive prompts conflict with piped stdin. Use `expect` (see above).

### Processing fails with `error_max_turns`
The Claude Agent SDK session ran out of turns. This usually means:
- **Tools were not restricted.** The `runQuery` function must use `tools: []` for text-only steps. Without this, Claude Code uses its default tools (Read, Bash, Grep, etc.), burning turns on unnecessary tool calls.
- **Output too large for one turn.** Very long chapters may need the prompt adjusted or the chapter split.

### Processing takes too long
- **Model choice.** Default is `sonnet`. Use `CLAUDE_MODEL=haiku` for fastest processing, `opus` for highest quality.
- **Check timing.** Each step logs elapsed time. Typical per-chapter times with `sonnet`: 30-90s for split, 20-60s for identify, 60-180s for definitions.

## Notes

- **Processing order matters for definitions.** The first book to use a term creates the global definition. Process chapters sequentially, not in parallel.
- **Frontmatter/backmatter chapters** (table of contents, foreword, Gutenberg license, etc.) are imported but tagged — they don't need processing.
- **The `--` before flags** is required by pnpm to pass arguments to the script (e.g., `pnpm import-book -- --id 3296`).
- **Each `process-chapter` run** takes 1-5 minutes per chapter depending on length and model.
- **Model selection:** Default is `sonnet` (fast, good quality). Set `CLAUDE_MODEL=opus` for highest quality (1M token context), or `haiku` for fastest.
- **After all books are processed**, run `pnpm lookup stats` to see totals.
