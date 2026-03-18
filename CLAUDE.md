# Be-ing Next

Philosophy reading platform built with Next.js, Convex, Clerk, and Tailwind CSS.

## Development

```bash
pnpm dev                 # Next.js dev server
pnpm convex dev          # Convex dev server (separate terminal)
pnpm test                # Run tests in watch mode
pnpm test:run            # Run tests once
pnpm process-chapter     # Process a chapter with AI (local CLI)
pnpm import-book         # Import a book from Project Gutenberg
pnpm review-book         # Review a book's definitions for consistency
pnpm lookup              # Look up definitions in the database
pnpm upload-video        # Upload background videos to Vercel Blob
```

## Environment Variables

Copy `.env.local.example` to `.env.local` and fill in:
- `NEXT_PUBLIC_CONVEX_URL` — from `pnpm convex dev`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` — from Clerk dashboard
- `CLERK_SECRET_KEY` — from Clerk dashboard
- `CLERK_JWT_ISSUER_DOMAIN` — from Clerk dashboard
- `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` — set to `/`
- `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` — set to `/`

Clerk also requires a **JWT template named "convex"** in the Clerk Dashboard → JWT Templates (use the Convex preset). Include `{"metadata": "{{user.public_metadata}}"}` in the claims for admin role detection. Set `publicMetadata.role = "admin"` on admin users.

`CLERK_JWT_ISSUER_DOMAIN` must also be set as a Convex environment variable (Dashboard → Settings → Environment Variables).

## AI Processing

The CLI tool (`pnpm process-chapter`) uses `@anthropic-ai/claude-agent-sdk` which runs through Claude Code with your Claude subscription — no API key needed. Optional env vars:
- `CLAUDE_CODE_PATH` — path to claude executable (default: `claude`)
- `CLAUDE_MODEL` — model name: `haiku`, `sonnet`, `opus` (default: `sonnet`)

The web UI "Process with AI" button uses a mock provider for testing the pipeline flow.

## Project Structure

- `src/app/` — Next.js App Router (24 pages across 5 route groups)
- `src/components/reader/` — Reading experience components
- `src/components/review/` — AI content review components
- `src/hooks/` — Custom React hooks
- `src/lib/` — Utilities (markdown, video, proximity, AI providers)
- `convex/` — Backend: schema, queries, mutations, actions (16 modules)
- `cli/` — Local CLI tools for AI processing
- `docs/` — Documentation (admin guide)

## Route Groups

- `(reader)` — Immersive reading experience (no chrome)
- `(library)` — Browse, search, collections
- `(admin)` — Book/video/collection management
- `(dashboard)` — User's private books
- `(auth)` — Sign in/up pages

## Book Import

```bash
pnpm import-book --id 2680              # Import by Gutenberg ID
pnpm import-book --search "meditations"  # Search and pick
pnpm import-book --file book.epub        # Import local file
```

Requires `NEXT_PUBLIC_CONVEX_URL`. AI features require Claude Code installed.

## Video Upload

```bash
pnpm upload-video --file video.mp4 --title "Title" --category metaphysics
pnpm upload-video --dir ./videos       # Bulk upload from directory
pnpm upload-video --list               # List uploaded videos
```

Videos are stored in **Vercel Blob** (not Convex file storage) so the same URLs work in both dev and production. Requires `BLOB_READ_WRITE_TOKEN` from Vercel Dashboard → Storage → Blob.

Video files go in the `videos/` directory (gitignored), organized by category and prompt folder. Each prompt folder has a `prompt.txt` for the video generation tool. See `ai-docs/video-system-plan.md` for details.

## Deployment Strategy

Build content in the Convex dev backend. When ready for production:
```bash
pnpm convex export --include-file-storage --path ./backup  # export from dev
pnpm convex deploy                                          # push functions to prod
pnpm convex import --prod ./backup/snapshot_xxx.zip         # import data to prod
```
Content is processed once in dev, then transferred to prod. No re-processing needed.

## AI Prompts

All AI prompts live in `src/lib/ai/prompts.ts` (single source of truth). View them at `/admin/prompts`. Providers import templates from here via `interpolate()`.

## Testing

TDD approach. 28 test files, 247 tests.
Tests next to source: `foo.ts` → `foo.test.ts`
