# Be-ing

A philosophy reading platform with scroll-driven video crossfade, proximity-based definition links, and context-sensitive vocabulary overlays.

Built with Next.js, Convex, Clerk, and Tailwind CSS.

## Getting Started

### Prerequisites

- Node.js 20+
- A [Convex](https://convex.dev) account
- A [Clerk](https://clerk.com) account
- [Claude Code](https://claude.com/claude-code) installed (for AI chapter processing)

### Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy `.env.local.example` to `.env.local` and fill in your Convex and Clerk credentials.

3. Start the development servers (two terminals):
   ```bash
   npx convex dev           # Terminal 1: Convex backend
   npm run dev              # Terminal 2: Next.js frontend
   ```

4. Open http://localhost:3000

### Environment Variables

| Variable | Source |
|---|---|
| `CONVEX_DEPLOYMENT` | `npx convex dev` (auto-set) |
| `NEXT_PUBLIC_CONVEX_URL` | `npx convex dev` (auto-set) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk dashboard |
| `CLERK_SECRET_KEY` | Clerk dashboard |
| `CLERK_JWT_ISSUER_DOMAIN` | Clerk dashboard |

The Clerk sign-in/sign-up redirect URLs are pre-configured in the example file.

## Usage

- **Browse**: Visit the home page or `/browse` to explore published books
- **Read**: Click into any book and chapter for the immersive reading experience
- **Admin**: Sign in and go to `/admin/books` to manage content
- **Import books**: Use the CLI to process chapters with AI (see [Admin Guide](docs/admin-guide.md))

## Scripts

```bash
npm run dev              # Next.js dev server
npx convex dev           # Convex dev server (separate terminal)
npm test                 # Run tests in watch mode
npm run test:run         # Run tests once
npm run process-chapter  # Process a chapter with AI (local CLI)
```

## Documentation

- [Admin Guide](docs/admin-guide.md) — Detailed guide for importing books, videos, and managing content
