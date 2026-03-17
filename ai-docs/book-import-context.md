# Book Import & Processing — Agent Context

This document describes all the CLI tools available for importing, processing, and reviewing books on the Be-ing philosophy reading platform. Use these tools to automate the full pipeline.

## Prerequisites

- `pnpm convex dev` must be running in a separate terminal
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
# Import by Gutenberg ID
pnpm import-book -- --id 3296

# Search and pick interactively
pnpm import-book -- --search "meditations marcus aurelius"

# Import from a local EPUB or text file
pnpm import-book -- --file ./downloads/republic.epub
```

**Output:** Prints the book ID and all chapter IDs. Chapters are classified as `content`, `frontmatter`, or `backmatter`. Only content chapters need processing.

**Finding Gutenberg IDs:** Search at https://gutendex.com/books?topic=philosophy or browse https://www.gutenberg.org/ebooks/bookshelf/57

### pnpm process-chapter \<chapterId\>

Processes a single chapter with AI using the Claude Agent SDK. This is the core processing step.

```bash
pnpm process-chapter j978g85s99bpxq6h98ctjshb2x832ch6
```

**What it does:**
1. Splits the chapter into bite-sized reading sections
2. Identifies philosophical terms and vocabulary
3. Generates three layers of definitions:
   - **Global**: neutral, modern, accessible to an 8th grader, not biased toward any author
   - **Book-level**: how this author uses the term (only if different from standard usage)
   - **In-context**: what the author means in each specific passage
4. Looks up existing global definitions before generating new ones (reuses them)
5. Suggests video matches if a video library exists

**Each invocation is a separate Claude session.** Process chapters sequentially — definitions created by earlier chapters are available to later ones via the lookup tools.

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

## Notes

- **Processing order matters for definitions.** The first book to use a term creates the global definition. Process chapters sequentially, not in parallel.
- **Frontmatter/backmatter chapters** (table of contents, foreword, Gutenberg license, etc.) are imported but tagged — they don't need processing.
- **The `--` before flags** is required by pnpm to pass arguments to the script (e.g., `pnpm import-book -- --id 3296`).
- **Each `process-chapter` run** takes 1-3 minutes per chapter depending on length and model.
- **Model selection:** Set `CLAUDE_MODEL=haiku` for faster/cheaper processing, `opus` for highest quality. Default is `sonnet`.
- **After all books are processed**, run `pnpm lookup stats` to see totals.
