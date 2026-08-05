# Be-ing

A philosophy reading platform with scroll-driven video crossfade, proximity-based definition links, and context-sensitive vocabulary overlays.

Built with Next.js, Convex, Clerk, and Tailwind CSS.

> **Source-available, not open source.** This repo is public as a portfolio and
> reference work. All rights reserved — see [LICENSE](LICENSE). Read it, learn
> from it; please don't ship it.

## Getting Started

### Prerequisites

- Node.js 24+ recommended
- [pnpm](https://pnpm.io/)
- A [Convex](https://convex.dev) account
- A [Clerk](https://clerk.com) account
- [Claude Code](https://claude.com/claude-code) installed (for AI chapter processing)
- [Vercel CLI](https://vercel.com/docs/cli) installed globally for deployment/env/log inspection:
  ```bash
  npm i -g vercel
  ```

### Setup

1. Install dependencies:
   ```bash
   pnpm install
   ```

2. In the main checkout, copy `.env.local.example` to `.env.local` and fill in your Convex and Clerk credentials.

   In git worktrees, keep `.env.local` symlinked to the main checkout — the gitignored secrets live only there. This is automated two ways: `pnpm install` runs `scripts/link-env.mjs` (its `postinstall` hook), and a Claude Code `SessionStart` hook (`.claude/settings.json`) runs the same linker whenever a session starts in a worktree (so it works even if `pnpm install` hasn't run there yet). The `pnpm` pipeline CLIs load `.env.local` themselves via `tsx --env-file-if-exists=.env.local`, so once the symlink exists they reach Convex without any vars exported in the shell. To repair the symlink manually:
   ```bash
   pnpm link-env
   ```

3. Start the development servers (two terminals):
   ```bash
   pnpm convex dev          # Terminal 1: Convex backend
   pnpm dev                 # Terminal 2: Next.js frontend
   ```

4. Open http://localhost:3000

### Environment Variables

| Variable | Source |
|---|---|
| `CONVEX_DEPLOYMENT` | `pnpm convex dev` (auto-set) |
| `NEXT_PUBLIC_CONVEX_URL` | `pnpm convex dev` (auto-set) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk dashboard |
| `CLERK_SECRET_KEY` | Clerk dashboard |
| `CLERK_JWT_ISSUER_DOMAIN` | Clerk dashboard |
| `PROD_CONVEX_URL` | Production Convex deployment for `pnpm sync-to-prod` |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token for `pnpm upload-video` |

The Clerk sign-in/sign-up redirect URLs are pre-configured in the example file.

## Usage

- **Browse**: Visit the home page or `/browse` to explore published books
- **Read**: Click into any book and chapter for the immersive reading experience
- **Admin**: Sign in and go to `/admin/books` to manage content
- **Import books**: Use the CLI to process chapters with AI (see [Admin Guide](docs/admin-guide.md))
- **Upload videos**: Use `pnpm upload-video`; the admin video page is for managing existing video records, not uploading files

## Scripts

```bash
pnpm link-env             # Symlink .env.local from another worktree/main checkout
pnpm dev                 # Next.js dev server
pnpm convex dev          # Convex dev server (separate terminal)
pnpm build               # Production build
pnpm lint                # ESLint
pnpm test                # Run tests in watch mode
pnpm test:run            # Run tests once
pnpm import-book         # Import public-domain books from Gutenberg/EPUB/text
pnpm process-chapter     # Process a chapter with AI (local CLI)
pnpm generate-definitions # Fill global definition stubs
pnpm review-book         # Review definitions for a processed book
pnpm lookup              # Query definitions/stats from Convex
pnpm upload-video        # Upload videos to Vercel Blob and Convex metadata
pnpm sync-to-prod        # Copy processed books from dev Convex to prod Convex
```

## Documentation

- [Admin Guide](docs/admin-guide.md) — Detailed guide for importing books, videos, and managing content
