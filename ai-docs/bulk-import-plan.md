# Bulk Import Pipeline: Public Domain Philosophy

## Goal

Import hundreds (eventually thousands) of public domain philosophical works, process them with AI into the platform's reading format, with consistent global definitions and cross-book referencing.

## Data Sources (Priority Order)

### Tier 1: Project Gutenberg (start here)
- **API:** Gutendex — `https://gutendex.com/books?topic=philosophy` (~3,524 books)
- **Auth:** None required
- **Rate limit:** 2-second delay between downloads
- **Format:** EPUB preferred (has TOC + chapter structure), plain text fallback
- **Quality:** Volunteer-proofread transcriptions, not raw OCR
- **Workflow:** Query API → collect EPUB URLs → download with delay → parse chapters

### Tier 2: Standard Ebooks (~70 flagship texts)
- **Access:** GitHub repos at `github.com/standardebooks/`
- **Quality:** Highest available — meticulous formatting, semantic HTML, proper chapter structure
- **License:** CC0
- **Format:** EPUB with excellent structural markup

### Tier 3: Perseus Digital Library (ancient philosophy)
- **Access:** Clone `PerseusDL/canonical-greekLit` and `canonical-latinLit` from GitHub
- **Format:** TEI XML with English translations
- **Coverage:** ~2,675 works — Plato, Aristotle, Stoics, Epicureans, Plotinus, etc.

### Tier 4: Internet Archive (scale to thousands)
- **API:** `archive.org/advancedsearch.php` with Lucene queries
- **Python library:** `internetarchive` (`ia search`, `ia download`)
- **Quality:** Variable — many are OCR'd scans
- **Rate limit:** Start slowly, back off on 429s

## Work Structure Types

Philosophical texts have diverse structures. The platform accommodates all via a flexible `structureType` on books:

| structureType | Examples | "Chapter" represents | divisionLabel |
|---|---|---|---|
| `chapters` | Locke, Mill, Hegel | Standard chapter | "Chapter" |
| `books` | Aristotle's Ethics, Aquinas | A "Book" (with sections as sub-parts) | "Book" |
| `dialogues` | Plato, Berkeley | Natural dialogue break or Stephanus range | "Part" |
| `letters` | Seneca, Epicurus | Individual letter | "Letter" |
| `meditations` | Marcus Aurelius | A "Book" of meditations | "Book" |
| `aphorisms` | Nietzsche, Pascal | Thematic cluster of ~10-20 aphorisms | "Section" |
| `propositions` | Wittgenstein's Tractatus | Group by major proposition number | "Proposition" |
| `continuous` | Short treatises, essays | AI-divided logical part | "Part" |

The hierarchy is always: **Book → Chapter (division) → Section (bite-sized chunk)**

"Chapter" is the DB table name, but the UI displays it using `divisionLabel`. Sections are always AI-generated bite-sized reading chunks within a division.

## Definition System

### Global Definitions
- One canonical definition per philosophical term across ALL books
- Written for "an American English reader studying philosophy"
- Stored in `definitions` table with `bookId: null`
- Looked up by slug before creating duplicates

### In-Context Occurrences
- Each usage of a term in a specific section gets its own `definitionOccurrence`
- `inContext` explains what the author means in THIS specific passage
- Multiple occurrences per chapter/section are expected (same term, different contextual meaning)

### Cross-Book Referencing
- Query `definitionOccurrences` by `definitionId` → get all sections → chapters → books
- UI feature: "This term also appears in [Book X], [Book Y], [Book Z]..."
- Enables discovery: readers can explore how a concept is used across the philosophical tradition

### Processing Logic
1. AI encounters a term while processing a new book
2. Check if global definition exists (by slug)
3. If exists → reuse definition, only create new `definitionOccurrence` with in-context
4. If not → create global definition AND occurrence
5. Over time, the definition corpus grows richer with each book processed

## Import Pipeline Stages

### Stage 1: Download & Extract (automated CLI)
- Query source API (Gutendex, etc.)
- Download EPUB (or text fallback)
- Strip boilerplate (Gutenberg headers/footers)
- Extract raw text with chapter boundaries where present (EPUB TOC/spine)

### Stage 2: Structure Detection (AI-assisted)
- Feed full text (or sample) to Claude
- Classify `structureType` (chapters, dialogues, aphorisms, etc.)
- For chaptered works: validate/correct detected chapter breaks
- For unchaptered works: AI proposes logical divisions
- For aphoristic works: AI groups fragments into thematic clusters
- Output: book metadata + list of chapter-level chunks with titles

### Stage 3: Section Splitting (existing pipeline per chapter)
- `splitIntoSections` — AI splits each chapter into bite-sized sections
- `identifyTerms` — AI finds philosophical vocabulary
- `generateDefinitions` — AI writes/reuses global definitions + in-context occurrences
- `suggestVideoMatches` — optional, matches sections to video library

### Stage 4: Review & Publish
- Batch review UI for imported books
- Spot-check definitions for accuracy
- Verify section splits make sense
- Publish approved books

## Caching & Performance

Published content is served as essentially static pages:

1. **Next.js `"use cache"` + `cacheTag`** — `fetchQuery` calls wrapped in cached functions
2. **`generateStaticParams`** — pre-render all published chapters at build time
3. **On-demand invalidation** — `revalidateTag()` when content is edited/published
4. **Convex query cache** — even on Next.js cache miss, Convex serves cached results

Net result: published book pages never hit the database on reader requests.

## Legal Guardrails

- Pre-1929 US publications: safely public domain
- 1929 works entered PD on Jan 1, 2025; 1930 on Jan 1, 2026
- **Translations have their own copyright** — track translator and publication year
- Gutenberg/Standard Ebooks have already vetted copyright
- For Internet Archive: verify PD status before importing
- Store `sourceUrl`, `sourceId`, `yearPublished`, `translator` on each book for provenance

## Schema Changes Required

See `convex/schema.ts` — additions to `books` table:
- `structureType` — work classification
- `divisionLabel` — UI label for chapters
- `sourceUrl`, `sourceId` — import provenance
- `yearPublished`, `translator` — copyright tracking

Changes to `definitions` table:
- Global definitions use `bookId: null`
- Add `by_slug_global` index for dedup lookups during processing

No structural changes needed to `chapters`, `sections`, or `definitionOccurrences` — they already support the needed relationships.
