# Plan: Scalable Philosophy Reading Platform (Next.js)

## Context

The current project (`be-ing`) is a Vite + React SPA that presents David Bentley Hart's philosophical text in a two-pane reading experience with scroll-driven video crossfade, proximity-based definition links, and context-sensitive vocabulary overlays. It works beautifully for one book but is entirely hardcoded — content lives in markdown files and a ~2200-line TypeScript manifest. This new project recreates the same reading experience in a scalable, database-driven architecture that can serve hundreds of public-domain philosophy books, each with AI-generated definitions and ambient video pairings.

## Tech Stack

- **Framework**: Next.js (App Router) with SSG + ISR for public content
- **Database**: Convex (reactive backend with real-time subscriptions)
- **Auth**: Clerk (admin + user roles)
- **AI**: Claude Agent SDK (local CLI tool) for public content + pluggable provider interface
- **Styling**: Tailwind CSS v4
- **Hosting**: Vercel
- **Video**: Convex file storage initially, CDN migration later
- **Repo**: New separate repository (e.g., `be-ing-next`), current project stays as reference

## Convex Schema

### Core Tables

```
books
  title, author, slug, description, coverImageId
  era, tradition, topics[], categories[]
  visibility: "public" | "private"
  ownerId (Clerk user ID)
  status: "draft" | "processing" | "review" | "published"
  Indexes: by_slug, by_owner, by_visibility_status, search_books (full-text on title)

chapters
  bookId → books
  title, slug, order, rawText (original pasted text)
  status: "draft" | "processing" | "review" | "published"
  Indexes: by_book_order, by_book_slug

sections
  chapterId → chapters
  sectionKey, title, description, markdownContent, order
  videoId → videos (assigned), aiSuggestedVideoId → videos
  Index: by_chapter_order

definitions
  term, slug, description, type: "text" | "image"
  bookId → books (null = global/public)
  ownerId (for private definitions)
  Indexes: by_slug, by_book, search_definitions (full-text on term)

definitionOccurrences
  definitionId → definitions
  sectionId → sections
  inContext (context-specific explanation)
  anchorId (e.g., "def-contingency-2" — the markdown link target)
  order
  Indexes: by_section, by_definition, by_anchor
```

**Key insight**: The current app has `def-contingency`, `def-contingency-2`, etc. — same term, different `inContext` explanations. `definitionOccurrences` normalizes this: one `definitions` row for "Contingency", multiple occurrence rows with different `inContext` values per section.

### Video & Social Tables

```
videos
  title, storageId (_storage), url (optional CDN override)
  tags[], description, durationSeconds, uploadedBy
  Indexes: search_videos (full-text on description)

highlights
  userId, sectionId → sections
  startOffset, endOffset, highlightedText, note, color
  isPublic (shareable)
  Indexes: by_user_section, by_section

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

## Next.js App Router Structure

```
app/
  layout.tsx                          # Root: ClerkProvider, ConvexProvider
  page.tsx                            # Home: featured collections, browse preview

  (auth)/sign-in, sign-up             # Clerk auth pages

  (library)/
    layout.tsx                        # Nav + search bar shell
    browse/page.tsx                   # All public books with era/tradition/topic filters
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
    2. identifyTerms — AI finds vocabulary needing definitions
    3. generateDefinitions — AI writes general definition + inContext per occurrence
    4. suggestVideoMatches — AI matches sections to tagged videos by thematic relevance
  → Results saved (status: "review")
  → Admin/user reviews, edits, approves each piece
  → Published (status: "published")
```

### Convex Implementation

- **Actions** (external API calls): `processChapter` orchestrator, individual AI step actions
- **Internal mutations**: Save drafts, update job status, save suggestions
- **Scheduled functions**: Break long-running AI into steps with retry logic
- For public content: **Local CLI tool** (`npx process-chapter`) using Claude Agent SDK — reads chapter from Convex, processes locally using subscription-based Claude, pushes results back to Convex via mutations
- For user content: Convex actions call the configured AI provider directly (API-based)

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
- **Browse/filter**: By era (Ancient, Medieval, Modern, Contemporary), tradition (Western, Eastern, Islamic), topic
- **Curated collections**: Admin-created reading paths (e.g., "Introduction to Metaphysics")
- **Home page**: Featured collections, recently added, books by category (ISR, 60s revalidation)

## Highlights & Notes

- Text selection triggers `HighlightPopover` with color + note options
- Stored as text anchors (highlighted text + surrounding context) for resilient matching
- Rendered via post-render DOM walk (avoids corrupting markdown parsing)
- Sharing: generate `shareToken` URL at `/shared/[token]`, renders read-only with highlights visible

## Project Structure

```
be-ing-next/
  app/                           # Next.js App Router (structure above)
  components/
    reader/                      # Reading experience components
    library/                     # Browse/search components
    dashboard/                   # User content management
    admin/                       # Admin management
    ui/                          # Shared UI (highlights, popovers, etc.)
  convex/
    schema.ts                    # Full schema
    books.ts, chapters.ts, sections.ts, definitions.ts, etc.  # CRUD
    search.ts                    # Search queries
    ai/
      process.ts                 # Orchestrator
      providers/types.ts         # AIProvider interface
      providers/claude.ts        # Claude implementation
  hooks/                         # Custom React hooks
  lib/                           # Utilities (markdown parsing, proximity math, etc.)
  cli/
    process-chapter.ts           # Local CLI: reads from Convex, runs Claude Agent SDK, writes back
    providers/claude-agent.ts    # Claude Agent SDK provider implementation
  proxy.ts                      # Clerk auth proxy (Next.js 16 convention, replaces middleware.ts)
  public/                        # Static assets only (videos in Convex storage)
```

## Testing Strategy (TDD)

All code is developed test-first. Write failing tests before implementation code.

### Test Stack
- **Vitest** — Unit and integration tests (fast, Vite-native)
- **React Testing Library** — Component tests
- **Playwright** — E2E tests for critical reading experience flows

### TDD Approach by Layer

**Convex Functions (queries, mutations, actions):**
- Use Convex's `convex-test` package for testing functions against a real-ish backend
- Write tests first for each query/mutation: expected returns, edge cases, access control
- Test that private content is never leaked to unauthorized users

**Utility Functions (lib/, hooks logic):**
- Pure unit tests with Vitest
- Markdown parsing (section splitting, definition link extraction)
- Video opacity computation
- Proximity calculations

**React Components:**
- React Testing Library for component behavior
- Test scroll tracking hook with mocked IntersectionObserver
- Test proximity link activation
- Test definition overlay display on link hover
- Test chapter navigation

**E2E (Playwright):**
- Reading experience: load chapter, scroll, verify video crossfade + definition display
- Admin flow: upload chapter, review AI results, publish
- User flow: paste chapter, read private content

### Test File Convention
- Tests live next to source: `foo.ts` → `foo.test.ts`
- Convex tests: `convex/books.test.ts`, `convex/chapters.test.ts`, etc.
- Component tests: `components/reader/SectionBlock.test.tsx`
- E2E tests: `e2e/reading-experience.spec.ts`

## Implementation Phases

### Phase 1: Foundation + Core Reading Experience
1. Create new repo (`be-ing-next`), initialize Next.js + Convex + Clerk + Tailwind
2. Define full Convex schema
3. Port reading components from current `frontend.tsx`
4. Extract custom hooks (scroll tracking, proximity, video opacity)
5. Port CSS from `index.css`
6. Build `[bookSlug]/[chapterSlug]` reader page
7. Manually seed a small amount of Hart content to verify reading experience
8. Verify reading experience matches current app

### Phase 2: Admin + Video Management + Authorization
9. Build admin layout with Clerk role check
10. Video upload, tagging, and library management
11. Book/chapter CRUD for public content
12. Video assignment UI
13. Admin authorization (two layers):
    - **Proxy layer** (`proxy.ts`): Clerk `clerkMiddleware` checks `publicMetadata.role === "admin"` on `/admin(.*)` routes, redirects non-admins. This is a UX convenience, not a security boundary.
    - **Convex layer**: `requireAdmin()` helper verifies admin role via Clerk JWT session claims. All admin mutations (book/chapter/video/collection CRUD, processing, review approval) call this before executing. This is the real security boundary.
    - Admin role is set via Clerk dashboard: user `publicMetadata: { "role": "admin" }`
    - Clerk session claims are configured to include `publicMetadata` so both proxy and Convex can read the role.

### Phase 3: AI Pipeline + Content Migration
14. Define `AIProvider` interface and types
15. Build local CLI tool (`npm run process-chapter`) using `@anthropic-ai/claude-agent-sdk` — runs through Claude Code with subscription, no API key needed
16. Build Convex orchestrator action + step actions (for user content via mock provider)
17. Build review workflow UI
18. Connect paste-raw-text → AI processing → review → publish flow
19. Re-process existing Hart content through the AI pipeline to validate quality and populate the database

### Phase 4: Library & Discovery
18. Browse page with era/tradition/topic filters
19. Full-text search
20. Curated collections
21. Home page with featured content

### Phase 5: User Content
22. User dashboard (my books, paste chapter)
23. Private book pipeline (same AI, private visibility)
24. Full feature parity for private content

### Phase 6: Social Features
25. Text selection + highlight creation
26. Notes on highlights
27. Shared readings (generate link, public read-only view)

## Verification

After each phase:
- **Phase 1**: Open `localhost:3000/the-experience-of-god/chapter-3-1` — verify two-pane reading, scroll-driven video crossfade, proximity links, definition overlays, mobile layout all match current app
- **Phase 2**: Upload a video via admin, assign to section, verify playback in reader
- **Phase 3**: Paste raw text, watch AI process it, review results, publish, read the published chapter
- **Phase 4**: Browse library, search for a book, open a collection, verify navigation
- **Phase 5**: Log in as user, paste a chapter, verify private content pipeline end-to-end
- **Phase 6**: Highlight text, add note, share link, verify shared view renders correctly

## Key Files to Reference from Current Project

- `src/frontend.tsx` — All reading UX logic to port (scroll tracking, proximity, video crossfade, layout)
- `src/content-manifest.ts` — Data model blueprint (ContentItem, ChapterManifest, definition patterns)
- `src/index.css` — Custom CSS to port (proximity links, video crossfade, pane splits, section dividers)
- `chapter-three-1.md` — Richest content example (section markers, inline definition links)
- `ai-docs/planning.md` — Architecture decisions and content vision
