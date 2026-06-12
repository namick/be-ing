# Plan: Scalable Philosophy Reading Platform (Next.js)

## Current Status

**Foundation**: Next.js + Convex + Clerk + Tailwind CSS v4 initialized and building cleanly. Switched from npm to pnpm. CI now runs lint, tests, and build on GitHub Actions.

**Schema**: Fully defined with 11 tables — books, chapters, sections, definitions, definitionOccurrences, videoStyles, videoPrompts, videos, highlights, sharedReadings, collections, processingJobs. Extended with flexible work structures, import provenance, chapter types, two-layer definitions (global + in-context), cached stats on books and sections, and a three-table video model (styles → prompts → videos) with variety algorithm and disable support.

**Import Pipeline**: [DONE] `pnpm import-book` CLI tool imports from Project Gutenberg (3,500+ philosophy books) via Gutendex API, EPUB, or plain text. AI classifies structure type, generates metadata, detects chapters, and writes to Convex.

**Processing Pipeline**: [DONE] `pnpm process-chapter` CLI tool uses Claude Agent SDK to split text into sections, identify terms, generate two-layer definitions (global stubs + in-context), and suggest video matches. Non-content chapters (frontmatter/backmatter) are rejected. Chapter processing uses local caches and Convex helpers for definition reuse; global stubs are filled later by `pnpm generate-definitions`.

**Review Pipeline**: [DONE] `pnpm review-book` CLI tool reviews global definition accuracy, consistency, bias, usage coverage, term selection, and accessibility. Outputs structured quality report.

**Lookup Tools**: [DONE] `pnpm lookup` CLI with four subcommands for querying definitions and stats, backed by Convex queries.

**Admin UI**: Prompts page showing the 10 active AI prompts from the central registry. Book, chapter, video, and collection management pages exist. The video page is management-only; uploads now happen through `pnpm upload-video`.

**Reading Experience**: Components and hooks ported from old app. Pages exist but not yet verified with real processed content.

**Auth**: Clerk configured with JWT template "convex" for Convex auth. Admin role check in proxy + Convex layers.

**Not yet done**: Full reading experience verification with real processed content, real AI processing from the web action, complete library/discovery flow, user content flow, social features, caching, Vercel deployment, E2E tests, content migration, and processing books at scale.

---

## Context

The current project (`be-ing`) is a Vite + React SPA that presents David Bentley Hart's philosophical text in a two-pane reading experience with scroll-driven video crossfade, proximity-based definition links, and context-sensitive vocabulary overlays. It works beautifully for one book but is entirely hardcoded — content lives in markdown files and a ~2200-line TypeScript manifest. This new project recreates the same reading experience in a scalable, database-driven architecture that can serve hundreds of public-domain philosophy books, each with AI-generated definitions and ambient video pairings.

## Tech Stack

- **Framework**: Next.js (App Router) with SSG + ISR for public content
- **Database**: Convex (reactive backend with real-time subscriptions)
- **Auth**: Clerk (admin + user roles)
- **AI**: Claude Agent SDK (local CLI tools) for public content + pluggable provider interface
- **Styling**: Tailwind CSS v4
- **Package Manager**: pnpm
- **Hosting**: Vercel (planned)
- **Video**: Vercel Blob (permanent URLs shared across dev/production)

## Convex Schema

### Core Tables

```
books
  title, subtitle (optional), author, slug, description, coverImageId
  era, region, school, topics[], categories[]
  visibility: "public" | "private"
  ownerId (Clerk user ID)
  status: "draft" | "processing" | "review" | "published"
  structureType: "chapters" | "books" | "dialogues" | "letters" | "meditations" | "aphorisms" | "propositions" | "continuous"
  divisionLabel (UI label: "Chapter", "Book", "Letter", etc.)
  sourceUrl, sourceId (e.g., Gutenberg ID), yearPublished, translator
  Indexes: by_slug, by_owner, by_visibility_status, search_books (full-text on title)

chapters
  bookId → books
  title, slug, order, rawText (original text)
  status: "draft" | "processing" | "review" | "published"
  chapterType: "content" | "frontmatter" | "backmatter"
  Indexes: by_book_order, by_book_slug

sections
  chapterId → chapters
  sectionKey, title, description, markdownContent, order
  videoStyle (e.g. "metaphysics/ground-of-being"), aiSuggestedVideoStyle
  definitionCount, definedCount (cached stats)
  Index: by_chapter_order

definitions
  term, slug, description, type: "text" | "image", imageSrc
  sepUrl (Stanford Encyclopedia of Philosophy link)
  bookId → books (null = global, shared across all books)
  ownerId (for private definitions scoped to a user's books)
  Indexes: by_slug, by_book, search_definitions (full-text on term)

definitionOccurrences
  definitionId → definitions
  sectionId → sections
  inContext (context-specific explanation)
  anchorId (e.g., "def-contingency-2")
  order
  Indexes: by_section, by_definition, by_anchor
```

**Key insight**: The current app has `def-contingency`, `def-contingency-2`, etc. — same term, different `inContext` explanations. `definitionOccurrences` normalizes this: one `definitions` row for "Contingency", multiple occurrence rows with different `inContext` values per section.

### Video Tables (three-table model)

```
videoStyles
  category, slug, displayName
  Indexes: by_category, by_category_slug

videoPrompts
  styleId → videoStyles, promptText
  Index: by_style

videos
  title, style, url (Vercel Blob), category, description, tags[], uploadedBy
  styleId → videoStyles (optional), promptId → videoPrompts (optional)
  disabled (optional boolean)
  Indexes: by_category, by_style, by_style_id, by_prompt, search_videos

highlights
  userId, sectionId → sections
  startOffset, endOffset, highlightedText, note, color
  isPublic (shareable)
  Indexes: by_user_section, by_section, by_user

sharedReadings
  userId, bookId → books, shareToken
  title, description, highlightIds[]
  Indexes: by_token, by_user

collections
  title, slug, description, coverImageId
  bookIds[] (ordered), curatedBy, isPublished
  Indexes: by_slug, by_published

processingJobs
  chapterId → chapters
  status: pending → splitting → identifying_terms → generating_definitions → matching_videos → completed | failed
  provider, error, startedAt, completedAt, requestedBy
  Indexes: by_chapter, by_status
```

## Definition Philosophy

Two layers of definitions serve different reading needs:

1. **Global definitions** (`definitions` table, `bookId` = null): Neutral, modern, commonly understood meaning of the term as used in philosophy today. Written so an 8th grader could understand it but a college philosophy student would respect it. Never biased toward any specific author. Shared across all books. Includes optional `sepUrl` for authoritative depth. Created as stubs (description = term name) during chapter processing, then filled in by `pnpm generate-definitions`.

2. **In-context definitions** (`definitionOccurrences.inContext`): Passage-specific rephrasing of what the author means by this term RIGHT HERE. Helps the reader understand the sentence they just read.

Cross-book referencing: The `definitionOccurrences.by_definition` index lets you find every passage across every book where a term is used. Global definitions are reused — Claude looks up existing definitions before generating new ones.

## CLI Tools

### `pnpm import-book` [DONE]

Imports philosophy books from Project Gutenberg or local files into Convex.

**Modes**: `--id <gutenberg-id>`, `--search <query>`, `--file <path>`

**Pipeline**:
1. Fetch book from Gutendex API or read local file
2. Parse EPUB (JSZip + Cheerio, TOC/spine/NCX support) or plain text (Gutenberg boilerplate stripping, chapter detection)
3. AI structure detection — classifies work type (chapters, dialogues, aphorisms, etc.)
4. AI metadata generation — era, region, school, topics, categories, description
5. Title splitting for long Gutenberg titles (title + subtitle)
6. Chapter type classification (content vs frontmatter vs backmatter)
7. Write to Convex via mutations, with duplicate import detection

### `pnpm process-chapter` [DONE]

Processes a chapter's raw text into structured reading content using Claude Agent SDK.

**Steps**:
1. Split into sections — logical reading units with titles and descriptions
2. Identify terms — philosophical terms, proper nouns, advanced vocabulary; flags non-standard usage
3. Generate definitions — two-layer system (global stubs + in-context); existing global definitions are reused through the `findOrCreateDefinition` helper
4. Suggest video matches — thematic pairing of ambient video styles to sections

### `pnpm review-book` [DONE]

Post-processing quality review of all definitions for a book.

**Reviews**: accuracy, consistency, bias, usage coverage, term selection, and accessibility. Claude has Bash tools to investigate specific terms. Outputs a structured quality report with severity ratings and a quality score.

### `pnpm lookup` [DONE]

Query definitions and stats from the command line.

**Subcommands**: `definition <slug>`, `search <query>`, `book-terms <bookId>`, `stats`

Backed by Convex queries in `convex/lookup.ts`.

## AI Prompt Registry

The 10 active AI prompts live in `src/lib/ai/prompts.ts` (single source of truth). Viewable in the admin UI at `/admin/prompts`. A legacy combined prompt remains in the file for reference but is not included in the admin registry.

| Prompt | Tool | Has Bash Tools | Max Turns |
|---|---|---|---|
| Detect Work Structure | import-book | No | 3 |
| Restructure Chapters | import-book | No | 3 |
| Generate Book Metadata | import-book | No | 3 |
| Split Into Sections | process-chapter | No | 3 |
| Identify Terms | process-chapter | No | 3 |
| Generate In-Context | process-chapter | No | 10 |
| Annotate Section Text | process-chapter | No | 10 |
| Generate Global Definition | generate-definitions | No | 3 |
| Suggest Video Matches | process-chapter | No | 3 |
| Review Book Definitions | review-book | Yes | 20 |

## Next.js App Router Structure

```
app/
  layout.tsx                          # Root: ClerkProvider, ConvexProvider
  page.tsx                            # Home: featured collections, browse preview

  (auth)/sign-in, sign-up             # Clerk auth pages

  (library)/
    layout.tsx                        # Nav + search bar shell
    browse/page.tsx                   # All public books with era/region/school/topic filters
    collections/page.tsx              # All curated collections
    collections/[slug]/page.tsx       # Single collection
    search/page.tsx                   # Search results

  (reader)/
    layout.tsx                        # Minimal chrome (immersive reading)
    [bookSlug]/page.tsx               # Book landing: description + chapter list
    [bookSlug]/[chapterSlug]/page.tsx # THE READING EXPERIENCE (core port)

  (dashboard)/
    layout.tsx                        # Authenticated sidebar
    my-books/page.tsx                 # User's private books
    my-books/new/page.tsx             # Paste new chapter
    my-books/[bookId]/[chapterId]/review/page.tsx  # Review AI results

  (admin)/
    layout.tsx                        # Admin-only (Clerk role check)
    books/, videos/, collections/     # Management pages
    prompts/page.tsx                  # View all AI prompts

  shared/[token]/page.tsx             # Public shared annotated reading
```

**URL design**: Reading URLs are clean — `/the-experience-of-god/chapter-3-1` with no prefix.

## Component Architecture

### Reading Components (all `"use client"`)

Port directly from current `frontend.tsx` (551 lines), split into:

| New Component | Source in Current App | Responsibility |
|---|---|---|
| `ReadingPane` | `App` component core | Root two-pane layout, owns all state |
| `TextPane` | Scroll container in `App` | Scrollable text, section refs |
| `SectionBlock` | `SectionBlock` | Markdown rendering, proximity links |
| `ContextPane` | Right pane in `App` | Video + definition overlay |
| `VideoBackground` | `VideoBackground` | Video crossfade layer |
| `DefinitionOverlay` | `SideContent` | Definition display (dark/light mode) |
| `ProximityLink` | `<a>` renderer in SectionBlock | Extracted proximity link component |
| `ChapterNav` | `ChapterNav` | Chapter pills (now from Convex data) |
| `MobileResizeHandle` | Resize handle | Draggable pane divider |

### Custom Hooks (extracted from current monolithic component)

| Hook | Source Logic | Purpose |
|---|---|---|
| `useScrollTracking` | RAF scroll handler in `App` | IntersectionObserver + section visibility ratios |
| `useProximityReveal` | mousemove handler in `SectionBlock` | Cursor distance → CSS `--prox` variable |
| `useVideoOpacities` | `useMemo` in `App` | Section ratios → video opacity map |
| `useHighlights` | New | Text selection → highlight CRUD |
| `usePaneResize` | Touch handlers in `App` | Mobile pane resize |

### Server vs Client Boundary

- **Server components**: Book landing pages, library browse, collections (data fetching + SEO)
- **Client components**: Reading experience (scroll tracking, pointer events, video), search/filter UI, dashboard
- **SSG/ISR**: Public book/chapter pages pre-rendered with `generateStaticParams`, revalidated on content updates
- **Convex integration**: `fetchQuery` for server-side initial data, `useQuery` for client-side real-time (highlights, etc.)

## AI Processing Pipeline

### Provider Interface

```typescript
interface AIProvider {
  splitIntoSections(rawText: string): Promise<SectionSplit[]>;
  identifyTerms(sections: SectionSplit[]): Promise<TermIdentification[]>;
  generateDefinitions(terms: TermIdentification[]): Promise<DefinitionDraft[]>;
  suggestVideoMatches(sections: SectionSplit[], videoLibrary: VideoMeta[]): Promise<VideoMatch[]>;
}
```

### Processing Flow

```
Admin/user pastes raw text
  → Chapter created (status: "draft")
  → AI processing triggered (status: "processing")
    1. splitIntoSections — AI identifies section breaks, generates keys/titles
    2. identifyTerms — AI finds vocabulary needing definitions, flags non-standard usage
    3. generateDefinitions — two-layer system:
       - Existing global definitions are reused through Convex helpers
       - Global definition: stub created (description = term name), later filled by generate-definitions
       - In-context definition: passage-specific rephrasing per occurrence
       - findOrCreateDefinition helper handles dedup
    4. suggestVideoMatches — AI matches sections to tagged video styles by thematic relevance
  → Results saved (status: "review")
  → Admin/user reviews, edits, approves each piece
  → Published (status: "published")
```

### Implementation

- **Local CLI tools** (for public content): `pnpm process-chapter`, `pnpm generate-definitions`, and `pnpm review-book` using Claude Agent SDK — reads from Convex, processes locally, writes results back via mutations
- **Convex actions** (for user content): currently wired to a mock provider for testing; real API-based processing is still future work
- **Prompts**: All prompts centralized in `src/lib/ai/prompts.ts`, visible in admin UI

### Review Workflow

The review UI shows AI-generated content side-by-side with editing controls:
- Section splits: adjust boundaries, rename sections
- Definitions: edit description/inContext, add/remove terms
- Video pairings: preview suggested video, override with different choice
- Batch approve or approve individually
- Preview the rendered reading experience before publishing

## User Content System

- Private books: `visibility: "private"`, `ownerId` scoped
- Full feature parity: same AI pipeline, same reading UX
- All Convex queries filter by visibility — public books visible to all, private only to owner
- Private definitions scoped to book via `bookId` field
- If a term already has a public definition, AI reuses it and only generates the `inContext` occurrence

## Search & Discovery

- **Full-text search**: Convex search indexes on `books.title` and `definitions.term`
- **Browse/filter**: By era (Ancient, Medieval, Early Modern, Modern, Contemporary), region (Western, Indian, Chinese, etc.), school (Analytic, Stoic, Buddhist, etc.), topic
- **Curated collections**: Admin-created reading paths (e.g., "Introduction to Metaphysics")
- **Home page**: Featured collections, recently added, books by category (ISR, 60s revalidation)

## Highlights & Notes

- Text selection triggers `HighlightPopover` with color + note options
- Stored as text anchors (highlighted text + surrounding context) for resilient matching
- Rendered via post-render DOM walk (avoids corrupting markdown parsing)
- Sharing: generate `shareToken` URL at `/shared/[token]`, renders read-only with highlights visible

## Caching Strategy (Planned)

- Next.js `"use cache"` + `cacheTag` for published content
- `generateStaticParams` for pre-rendering public book/chapter pages
- On-demand invalidation via `revalidateTag` when content is published/updated
- Convex query cache as second layer

## Project Structure

```
be-ing-next/
  src/
    app/                             # Next.js App Router (24 pages across 5 route groups)
    components/
      reader/                        # Reading experience components
      review/                        # AI content review components
      library/                       # Browse/search components
      dashboard/                     # User content management
      admin/                         # Admin management
      ui/                            # Shared UI (highlights, popovers, etc.)
    hooks/                           # Custom React hooks
    lib/                             # Utilities
      ai/                            # AI providers, prompts registry, types
      markdown/                      # Markdown parsing
      video/                         # Video utilities
      proximity/                     # Proximity calculations
  convex/
    schema.ts                        # Full schema (10 tables)
    books.ts, chapters.ts, sections.ts, definitions.ts, etc.  # CRUD (16 modules)
    lookup.ts                        # Definition lookup queries for CLI tools
    search.ts                        # Search queries
  cli/
    import-book.ts                   # Import from Gutenberg/EPUB/text
    process-chapter.ts               # Process chapter with Claude Agent SDK
    review-book.ts                   # Post-processing quality review
    lib/
      gutendex.ts                    # Gutendex API client
      epub-parser.ts                 # EPUB parser (JSZip + Cheerio)
      text-parser.ts                 # Plain text parser with boilerplate stripping
      structure-detector.ts          # AI structure classification
      lookup.ts                      # CLI definition lookup interface
      types.ts                       # Shared types
  proxy.ts                           # Clerk auth proxy (Next.js 16 convention)
  public/                            # Static assets only (videos live in Vercel Blob)
```

## Testing Strategy (TDD)

All code is developed test-first. 21 test files, 157+ tests.

### Test Stack
- **Vitest** — Unit and integration tests (fast, Vite-native)
- **React Testing Library** — Component tests
- **Playwright** — E2E tests (planned, not yet started)

### Test File Convention
- Tests live next to source: `foo.ts` → `foo.test.ts`
- Convex tests: `convex/books.test.ts`, `convex/chapters.test.ts`, etc.
- Component tests: `components/reader/SectionBlock.test.tsx`
- CLI tests: `cli/lib/epub-parser.test.ts`, `cli/lib/text-parser.test.ts`, `cli/lib/gutendex.test.ts`

## Implementation Phases

### Phase 1: Foundation + Core Reading Experience
1. [DONE] Create new repo, initialize Next.js + Convex + Clerk + Tailwind
2. [DONE] Define full Convex schema (11 tables, extended with structureType, divisionLabel, chapterType, import provenance, sepUrl, cached stats)
3. Port reading components from current `frontend.tsx` — partially done, components exist but not verified with real data
4. Extract custom hooks (scroll tracking, proximity, video opacity) — partially done
5. Port CSS from `index.css` — partially done
6. Build `[bookSlug]/[chapterSlug]` reader page — page exists, not verified
7. Seed content and verify reading experience — not done (need processed chapters first)

### Phase 2: Admin + Video Management + Authorization
8. [DONE] Build admin layout with Clerk role check
9. [DONE] Admin authorization — proxy layer (`proxy.ts`) + Convex layer (`requireAdmin()`)
10. [DONE] Clerk JWT template "convex" configured for auth
11. [DONE] Admin prompts page — view all 10 active AI prompts from central registry
12. [DONE] Video library management — admin page previews, disables, and deletes records; upload is CLI-only via `pnpm upload-video`
13. Book/chapter CRUD for public content — pages exist, partially wired
14. Video assignment UI — not done

### Phase 3: AI Pipeline + Import
15. [DONE] Define `AIProvider` interface and types
16. [DONE] Build `pnpm import-book` CLI — Gutendex API, EPUB/text parsing, AI structure detection, metadata generation, Convex mutations
17. [DONE] Build `pnpm process-chapter` CLI — Claude Agent SDK with two-layer definitions, Convex helper-based definition reuse, chapter type guard
18. [DONE] Build `pnpm review-book` CLI — quality review with Bash tools
19. [DONE] Build `pnpm lookup` CLI — definition queries and stats
20. [DONE] Central prompt registry in `src/lib/ai/prompts.ts` (10 active prompts)
21. Build review workflow UI — components exist, not fully connected
22. Connect paste-raw-text → AI processing → review → publish flow — not done
23. Process books at scale — one test import done (Steiner), no chapters processed with real AI yet

### Phase 4: Library & Discovery
24. Browse page with era/region/school/topic filters — page exists, minimal
25. Full-text search — search indexes defined, UI minimal
26. Curated collections — page exists, minimal
27. Home page with featured content — page exists, minimal

### Phase 5: User Content
28. User dashboard (my books, paste chapter) — pages exist, not tested with real flow
29. Private book pipeline (same AI, private visibility) — not tested
30. Full feature parity for private content — not tested

### Phase 6: Social Features
31. Text selection + highlight creation — components built, not e2e tested
32. Notes on highlights — components built, not e2e tested
33. Shared readings — components built, not e2e tested

### Phase 7: Production
34. Vercel deployment — not started
35. Caching layer (`"use cache"` + cacheTag + revalidateTag) — not started
36. E2E tests with Playwright — not started
37. Content migration from old app — not started
38. Performance optimization — not started

## Verification

After each phase:
- **Phase 1**: Open `localhost:3000/the-experience-of-god/chapter-3-1` — verify two-pane reading, scroll-driven video crossfade, proximity links, definition overlays, mobile layout all match current app
- **Phase 2**: Upload videos via CLI, manage them in admin, assign a video style to a section, verify playback in reader
- **Phase 3**: Import a book, process a chapter, review results, publish, read the published chapter
- **Phase 4**: Browse library, search for a book, open a collection, verify navigation
- **Phase 5**: Log in as user, paste a chapter, verify private content pipeline end-to-end
- **Phase 6**: Highlight text, add note, share link, verify shared view renders correctly
- **Phase 7**: Deploy to Vercel, verify caching, run E2E tests, migrate content

## Key Files to Reference from Current Project

- `src/frontend.tsx` — All reading UX logic to port (scroll tracking, proximity, video crossfade, layout)
- `src/content-manifest.ts` — Data model blueprint (ContentItem, ChapterManifest, definition patterns)
- `src/index.css` — Custom CSS to port (proximity links, video crossfade, pane splits, section dividers)
- `chapter-three-1.md` — Richest content example (section markers, inline definition links)
- `ai-docs/planning.md` — Architecture decisions and content vision
