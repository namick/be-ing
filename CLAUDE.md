# Be-ing Next

Philosophy reading platform built with Next.js, Convex, Clerk, and Tailwind CSS.

## Development

```bash
npm run dev              # Next.js dev server
npx convex dev           # Convex dev server (separate terminal)
npm test                 # Run tests in watch mode
npm run test:run         # Run tests once
npm run process-chapter  # Process a chapter with AI (local CLI)
npm run import-book      # Import a book from Project Gutenberg
```

## Environment Variables

Copy `.env.local.example` to `.env.local` and fill in:
- `NEXT_PUBLIC_CONVEX_URL` — from `npx convex dev`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` — from Clerk dashboard
- `CLERK_SECRET_KEY` — from Clerk dashboard
- `CLERK_JWT_ISSUER_DOMAIN` — from Clerk dashboard
- `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` — set to `/`
- `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` — set to `/`

## AI Processing

The CLI tool (`npm run process-chapter`) uses `@anthropic-ai/claude-agent-sdk` which runs through Claude Code with your Claude subscription — no API key needed. Optional env vars:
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
npm run import-book -- --id 2680              # Import by Gutenberg ID
npm run import-book -- --search "meditations"  # Search and pick
npm run import-book -- --file book.epub        # Import local file
```

Requires `NEXT_PUBLIC_CONVEX_URL`. AI features require Claude Code installed.

## Testing

TDD approach. 24 test files, 204+ tests.
Tests next to source: `foo.ts` → `foo.test.ts`
