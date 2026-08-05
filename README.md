<div align="center">

# Be-ing

### *Read the hard books.*

Philosophy glosses every technical term the moment you hit it — in the margin, in
context, in the author's own sense of the word. The book that used to read like another
language finally reads like a book.

**[be-ing.art →](https://be-ing.art)**

[![Live](https://img.shields.io/badge/live-be--ing.art-A03123?style=flat-square)](https://be-ing.art)
[![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![Convex](https://img.shields.io/badge/Convex-EE342F?style=flat-square)](https://convex.dev/)
[![Clerk](https://img.shields.io/badge/Clerk-6C47FF?style=flat-square&logo=clerk&logoColor=white)](https://clerk.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind v4](https://img.shields.io/badge/Tailwind_v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg?style=flat-square)](LICENSE)

<!-- SCREENSHOT: the reader, mid-chapter, with a margin gloss open.
     This is the money shot — it should be the first thing anyone sees. -->
<!-- ![The reader](docs/screenshots/reader.png) -->

</div>

---

## The problem

Difficult philosophy isn't hard because the sentences are long. It's hard because a
handful of words are doing enormous, unadvertised work. *Being*, *contingency*,
*substance*, *intuition* — each carries a technical sense that the author assumes you
already hold, and that shifts between authors and sometimes between chapters.

The usual fixes all break reading. A glossary at the back means flipping. A translator's
footnote means a different page. Wikipedia means a different century's argument. Every
one of them costs you the thread, and the thread is the whole thing.

## The approach

Be-ing puts the definition where your eye already is, and makes it specific to the
sentence you're actually reading.

Every glossed term carries **two** definitions:

- a **general** definition — what the term means across philosophy, shared by every book
- an **in-context** definition — what *this author* means by it in *this sentence*

The second one is the interesting one. The same word gets explained differently each time
it appears, because it *is* doing something different each time. That's not a glossary.
It's closer to what a good critical edition does in its margins — which is where the
design language comes from.

<!-- SCREENSHOT: a single glossed term expanded, showing general vs in-context.
     Close crop — this is the core idea in one image. -->
<!-- ![A gloss](docs/screenshots/gloss.png) -->

---

## Reading it

**Margin glosses.** Terms are marked with a rubric underline. Open one and the definition
appears alongside the text, not over it — you never lose your place.

**Sections, not pages.** Books are split into book → chapter → section, where a section is
a 150–300 word reading chunk the AI proposes during import. Short enough to hold in your
head, long enough to be an argument.

**Video behind the text.** Each section is tagged with a visual style
(`metaphysics/ground-of-being`), and ambient video crossfades as you scroll between
sections. Sections point at a *style*, never a specific file — a variety algorithm
round-robins across the videos in that style so a long chapter doesn't loop.

**Your own books.** Upload EPUB, PDF, or plain text and run it through the same pipeline.

**Highlights, notes, and shareable readings.** Mark passages, keep notes, share a reading
by link.

<!-- SCREENSHOT: the library / browse view — shows the typographic book covers.
     Good second image; the covers carry the design language well. -->
<!-- ![The library](docs/screenshots/library.png) -->

---

## Making a book

The library is public-domain philosophy — Spinoza, Kant, Nietzsche, the Stoics — imported
and glossed by a four-stage CLI pipeline:

```bash
pnpm import-book           # Gutenberg → strip boilerplate → split into chapters
pnpm process-chapter       # sections, terms, in-context definitions, links
pnpm generate-definitions  # fill the shared global definitions
pnpm review-book           # AI quality report before publishing
```

Nearly all the cost lives in stage two, and getting it wrong is expensive in a way that
compounds across a whole library.

### Making stage two ~35× cheaper

The original design made **one AI call per occurrence of every term**, all resuming a
shared session so the model kept the chapter in mind. Resuming a session works like
forwarding an entire email thread to ask one new question: by the twelfth call you're
sending ~10,000 tokens of replayed history to get back an 80-token answer.

It also asked the model to **re-emit the entire section text verbatim** with
`[term](#anchor)` markup inserted. That's the most expensive kind of output token, it can
quietly alter the author's words, and the JSON wrapper failed often enough that roughly a
third of windows shipped with no links at all.

Two changes:

1. **Let code insert the links.** The model already reports each term, where it occurs,
   and its anchor — so inserting the markup is a deterministic find-and-replace.
   `src/lib/ai/annotate-links.ts` is a pure function: Unicode-aware whole-word matching,
   compound phrases beating their parts (*ontological poverty* wins over a bare
   *ontological*), original casing preserved. Zero tokens, byte-identical text, and the
   parse-failure bug is gone by construction. 16 unit tests.

2. **Identify and define in one batched call.** A single `IDENTIFY_AND_DEFINE` prompt
   returns terms *and* their in-context definitions per batch of four sections — no
   session resume, no neighboring-context padding.

Measured A/B on the same chapter, same model, pipeline as the only variable:

| | Legacy | Batched | |
|---|---|---|---|
| AI calls (identify + define + annotate) | 106 | **3** | ~35× fewer |
| Annotate-phase wall clock | ~12 min | **~3 min** | |
| Total run | 19.3 min | **9.9 min** | includes shared global-def phase |
| In-context definitions produced | 102 | 97 | equivalent coverage |
| Median definition length | 36 words | 27 words | both inside the 25–60 contract |

Full write-up, including where the estimates are honest about their limits:
**[Making book import cheaper →](https://be-ing.art/blog/token-efficient-book-import/)**

### Not married to one model

The pipeline runs through an `AgentRunner` abstraction over Claude, Codex, and OpenRouter,
with a benchmark suite and an `/admin/benchmarks` UI for comparing prompts across
providers on fixed fixtures. Prompt changes get measured, not vibed.

---

## Built with

| | |
|---|---|
| **Framework** | Next.js (App Router), React, TypeScript |
| **Backend** | [Convex](https://convex.dev/) — reactive DB, server functions, file storage |
| **Auth** | [Clerk](https://clerk.com/) |
| **Styling** | Tailwind v4, Literata + Geist Mono |
| **Media** | Vercel Blob for video, CDN-served across both deployments |
| **AI** | Claude Agent SDK, with Codex and OpenRouter behind the same interface |
| **Hosting** | Vercel |

The design system is documented in [`ai-docs/design.md`](ai-docs/design.md) — "a critical
edition for the web." Paper grounds, one disciplined rubric red, asterisms for section
breaks, dotted TOC leaders. Red is never a button fill.

---

## Running it locally

**Prerequisites** — Node 24+, [pnpm](https://pnpm.io/), a [Convex](https://convex.dev)
account, a [Clerk](https://clerk.com) account, and [Claude
Code](https://claude.com/claude-code) if you want to run the AI pipeline.

```bash
pnpm install
cp .env.local.example .env.local   # then fill it in
pnpm convex dev                    # terminal 1
pnpm dev                           # terminal 2
```

Open http://localhost:3000.

### Environment

| Variable | Source |
|---|---|
| `CONVEX_DEPLOYMENT` | set by `pnpm convex dev` |
| `NEXT_PUBLIC_CONVEX_URL` | set by `pnpm convex dev` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk dashboard |
| `CLERK_SECRET_KEY` | Clerk dashboard |
| `CLERK_JWT_ISSUER_DOMAIN` | Clerk dashboard — also set this in the **Convex** deployment env, for prod and previews |
| `PROD_CONVEX_URL` | production Convex deployment, for `pnpm sync-to-prod` |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob, for `pnpm upload-video` |

<details>
<summary><b>Working in git worktrees</b></summary>

<br>

`.env.local` is gitignored and lives only in the main checkout, so worktrees symlink to
it. That's automated twice over — `pnpm install` runs `scripts/link-env.mjs` via
`postinstall`, and a Claude Code `SessionStart` hook runs the same linker when a session
starts in a worktree (so it works even before `pnpm install` has run there). To repair it
by hand:

```bash
pnpm link-env
```

The pipeline CLIs load `.env.local` themselves via `tsx --env-file-if-exists`, so once the
symlink exists they reach Convex with nothing exported in the shell.

</details>

### Scripts

```bash
pnpm dev                   # Next.js dev server
pnpm convex dev            # Convex backend (separate terminal)
pnpm build                 # production build
pnpm lint                  # ESLint
pnpm test                  # tests (watch)   ·  pnpm test:run for one pass

pnpm import-book           # import from Gutenberg / EPUB / text
pnpm process-chapter       # AI: sections, terms, in-context definitions
pnpm generate-definitions  # fill global definition stubs
pnpm review-book           # AI quality report
pnpm lookup                # query definitions and stats
pnpm upload-video          # push videos to Blob + Convex metadata
pnpm sync-to-prod          # copy processed books dev → prod
```

`/admin/books` manages content once you're signed in. The
[Admin Guide](docs/admin-guide.md) covers importing books and videos in detail.

---

## Repo notes

The demo seed (`convex/seed.ts`) uses Plato's *Theaetetus* — Jowett's translation, public
domain, via [Project Gutenberg #1726](https://www.gutenberg.org/ebooks/1726). Quoted
passages are verbatim from that edition; the definitions and glosses around them are
original. Anything under `books/` is gitignored and stays local: **keep copyrighted source
texts out of this repo.**

## License

[MIT](LICENSE) — take what's useful.
