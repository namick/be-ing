---
name: push-to-prod
description: Syncs books from the dev Convex database to production. Use when the user wants to push books to prod, sync databases, or deploy book content. Covers setup, usage, data model, and troubleshooting for the sync-to-prod CLI tool.
---

# Push to Production

Sync processed books from the dev Convex deployment to production using `pnpm sync-to-prod`.

## Prerequisites

Before first use:

1. **Add `PROD_CONVEX_URL` to `.env.local`** -- get the prod deployment URL from the Convex dashboard (e.g. `https://xxx-yyy-123.convex.cloud`)
2. **Deploy sync functions to prod** -- run `npx convex deploy` so the prod deployment has the sync mutations from `convex/sync.ts`
3. **Verify dev has data** -- the script reads from whatever `NEXT_PUBLIC_CONVEX_URL` points to

## Usage

```bash
# Push one book (skips if already in prod)
pnpm sync-to-prod --book <slug>

# Push one book, replacing what's in prod
pnpm sync-to-prod --book <slug> --replace

# Push all books (skips existing)
pnpm sync-to-prod --all

# Push all books, replacing existing
pnpm sync-to-prod --all --replace
```

## What gets synced

For each book, the script exports and imports the full data graph:

- **Book record** -- metadata, taxonomy, status, provenance
- **Chapters** -- title, slug, order, rawText, chapterType
- **Sections** -- markdownContent, sectionKey, videoStyle
- **Global definitions** -- upserted by slug (shared across books, updated if changed)
- **Book-scoped definitions** -- created fresh (private to the book)
- **BookDefinition links** -- per-book descriptions of how an author uses a term
- **Definition occurrences** -- in-context snippets with anchor IDs

## What is NOT synced

- **Videos** -- referenced by style string, not ID. Upload separately with `pnpm upload-video`
- **Highlights and shared readings** -- user-generated content
- **Collections** -- curated groupings (manage in prod separately)
- **Processing jobs** -- ephemeral status tracking

## How it works

The script connects to two Convex deployments simultaneously:

1. **Export from dev**: Reads book, chapters, sections, occurrences, and definitions
2. **Resolve definitions**: Collects all referenced definition IDs, batch-fetches them
3. **Delete if replacing**: Per-chapter cascade delete, then book metadata cleanup
4. **Create book in prod**: Inserts book record, gets new prod ID
5. **Upsert definitions**: Global definitions matched by slug (update if exists, create if not). Book-scoped definitions always created fresh
6. **Import chapters**: Each chapter + sections + occurrences in one mutation (stays within Convex write limits)
7. **Create book-definition links**: Maps dev definition IDs to prod IDs via the upsert response

Key files:
- `cli/sync-to-prod.ts` -- the CLI script
- `convex/sync.ts` -- Convex queries (export) and mutations (import)

## Troubleshooting

| Problem | Cause | Fix |
|---------|-------|-----|
| "Missing PROD_CONVEX_URL" | Env var not set | Add `PROD_CONVEX_URL=https://...` to `.env.local` |
| "DEV and PROD URLs are the same" | Both point to same deployment | Check `.env.local` for correct prod URL |
| Mutation fails with document limit | Chapter has too many sections/occurrences | Rare -- chapters are imported individually to stay under Convex's 4096-write limit |
| Definition not found in prod | Definition was orphaned or manually deleted | Re-run with `--replace` to rebuild the full graph |
| Book not appearing after sync | Book status is "draft" in dev | Publish the book in dev first, or check prod for the correct status |
| "api.sync not found" type error | sync.ts not deployed to target | Run `npx convex deploy` to push functions to prod |
