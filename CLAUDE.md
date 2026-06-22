# Be-ing Next

Philosophy reading platform built with Next.js, Convex, Clerk, and Tailwind CSS.

Always use **pnpm** (not npm) as the package manager for this project.

## Documentation (`ai-docs/`)

Reference docs for AI agents working on this project. Read the relevant file before starting work in that area.

| File | Purpose |
|------|---------|
| `plan.md` | Master project plan — current status, completed milestones, and next steps for the platform |
| `design.md` | Frontend design system — "critical edition" concept, color/type tokens, shared components, patterns, copy voice. Read before any UI work. |
| `claude-agent-sdk-system-prompts.md` | How the Claude Agent SDK works (subprocess architecture, system prompt configuration, all `query()` options) |
| `clerk.md` | Clerk auth integration guide — proxy.ts setup, ClerkProvider, keyless mode, Convex JWT template |
| `video-system-plan.md` | Video system architecture — three-table model (styles → prompts → videos), variety algorithm, disable support, Vercel Blob storage, upload CLI, migration script |
| `bulk-import-plan.md` | Bulk import pipeline — data sources (Gutenberg, Standard Ebooks), processing workflow, scale strategy |
| `multi-provider-benchmarking.md` | Multi-provider LLM support (Claude/Codex/OpenRouter) via the `AgentRunner` abstraction + the `/admin/benchmarks` UI and `pnpm benchmark` CLI. Read before touching `src/lib/ai/runners/`, `src/lib/benchmark/`, or provider switching. Local-only. |
| `tmp/` | Scratch files — processing redesign notes, test book lists (not authoritative) |
