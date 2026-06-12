# Be-ing Design System — "A Critical Edition for the Web"

The product is a modern gloss on difficult books. The design language is borrowed from
the apparatus of scholarly/critical editions: rubrication, margin glosses, numerals,
asterisms, table-of-contents leaders, a colophon. Quiet paper surfaces, one disciplined
red, typography doing the talking.

## Tokens (defined in `src/app/globals.css` via Tailwind v4 `@theme`)

| Token | Value | Use |
|---|---|---|
| `paper` | `#FAF7F0` | page ground |
| `sheet` | `#FFFDF7` | raised cards / "sheets" on paper |
| `vellum` | `#F1ECDF` | recessed wells, code-ish blocks |
| `ink` | `#20222B` | primary text (blue-black, *not* warm black) |
| `ink-muted` | `#5D6070` | secondary text |
| `ink-faint` | `#9094A3` | tertiary/metadata text |
| `line` | `#E5DFD0` | hairlines/borders on paper |
| `line-strong` | `#CDC6B4` | emphasized borders |
| `rubric` | `#A03123` | THE accent. Glossed terms, marks, eyebrow glyphs. Never large fills. |
| `rubric-bright` | `#C2452F` | rubric on dark ground / hover marks |
| `night` | `#14151C` | dark ground (footer, reader context pane) |
| `night-soft` | `#1F212B` | raised surfaces on night |
| `laurel` | `#586E54` | success states only |

Use as Tailwind classes: `bg-paper`, `text-ink`, `border-line`, `text-rubric`, etc.

## Type

- **Serif (display + body):** Literata — `font-serif` (default on `<body>`). Variable
  optical size. Display headlines: `font-serif font-medium tracking-tight`, sizes via
  clamp/`text-4xl..text-6xl`. Body: `text-[1.0625rem] leading-relaxed` or `text-lg`.
  Italics are real and beautiful — use them for emphasis and book titles.
- **Mono (apparatus voice):** Geist Mono — `font-mono`. ALL labels, eyebrows, buttons,
  badges, numerals, metadata. Usually `text-xs uppercase tracking-[0.14em]`.
- Author names / small labels in serif: uppercase + `tracking-[0.12em]`, never
  `font-variant: small-caps` (Google build lacks the feature).

## Recurring patterns

- **Eyebrow:** `.eyebrow` class (mono, xs, uppercase, tracked). Prefix with a rubric
  glyph: `<span class="text-rubric">※</span>`. Glyph set: ※ † ‡ ⁂ ¶ §. Use sparingly,
  one per section header.
- **Section break:** asterism `⁂` (the `.section-divider` class renders it).
- **Glossed term (signature):** `.gloss-term` — rubric underline, tinted on hover/active.
  This treatment marks "defined word" everywhere: landing specimen, reader links
  (`.proximity-link` shares the rubric system).
- **Buttons:** `.btn` + `.btn-primary` (ink fill) / `.btn-outline` (line border) /
  `.btn-ghost`. Mono uppercase. Red is never a button fill.
- **Cards:** `bg-sheet border border-line rounded-md` with `hover:border-line-strong`
  + slight shadow. Radius is 4–8px (`rounded`/`rounded-md`) — never pills, never 0.
- **Book cards:** use `src/components/site/BookCard.tsx` — typographic "cover":
  rubric top rule, mono era label, serif title, tracked author.
- **TOC rows:** dotted leaders — `flex items-baseline gap-3`, middle element
  `flex-1 border-b border-dotted border-line-strong`.
- **Status badges:** mono xs uppercase, tinted: draft `text-ink-faint`, processing
  `text-rubric`, review `text-ink-muted`, published `text-laurel`.

## Layout

- Content max-width: `max-w-6xl` for page shells, `max-w-2xl`/`max-w-3xl` for prose.
- "Margin label" sections on wide screens: label/eyebrow in a left margin column
  (`lg:grid lg:grid-cols-[11rem_1fr] lg:gap-10`), content right — echoes a glossed page.
- Shared chrome: `SiteHeader` / `SiteFooter` in `src/components/site/`.

## Motion & quality floor

- One orchestrated moment per page max. Hover transitions 150ms. Respect
  `prefers-reduced-motion` (globals handles the shared animations).
- Visible `focus-visible` rings (globals sets a default).
- Responsive to 360px. `::selection` is rubric-tinted (global).

## Voice

Plain, reader-side, confident. "Start reading free", "Bring your own books".
No "unlock/supercharge/elevate", no exclamation marks. Errors say what happened and
what to do. Empty states are invitations ("Nothing here yet — browse the library").

## Don'ts

- Don't use red as a fill or gradient. No gradients anywhere.
- Don't introduce new fonts, colors, or icon libraries (no emoji as icons either;
  use the glyph set above or inline SVG).
- Don't edit `globals.css`, `src/app/layout.tsx`, or `src/components/site/*` from
  feature work — they are the shared foundation.
- Don't break the reader's scroll/video logic — retheme chrome only.
