# Video System Plan

## Overview

Background videos are a core part of the reading experience — they play behind philosophical text, crossfading as the reader scrolls between sections. Videos are stored in **Vercel Blob** (environment-independent) so the same URLs work in both dev and production Convex deployments.

## Key Concepts

- **Style** — A visual theme described by a prompt (e.g. `ground-of-being`). Stored in the `videoStyles` table. Many videos can share the same style.
- **Prompt** — The text description used to generate videos for a style. Stored in `videoPrompts`. A style can have multiple prompts, each producing different videos.
- **Category** — A philosophical theme grouping (e.g. `metaphysics`). Each category has multiple styles.
- **Section → Style → Variety Algorithm** — Text sections link to a style string (e.g. `metaphysics/ground-of-being`), not to a specific video. At render time, the variety algorithm distributes sections across prompts and videos using round-robin for maximum diversity.

## Storage Architecture

**Vercel Blob** for video files, **Convex** for metadata records.

```
CLI (local)
  ├─ reads .mp4 files from videos/<category>/<style-folder>/
  ├─ uploads each to Vercel Blob → permanent public CDN URL
  ├─ finds or creates videoStyle + videoPrompt records
  └─ creates Convex video record linked to style and prompt

Both dev and production Convex databases reference the same Blob URLs.
No export/import needed for videos — they're URL-based.
```

**Why not Convex file storage?** Convex dev and production deployments have isolated file storage. A `storageId` from dev won't work in production. Vercel Blob URLs are permanent and environment-independent.

## Schema — Three-Table Model

### videoStyles table

```ts
videoStyles: defineTable({
  category: v.string(),          // "metaphysics"
  slug: v.string(),              // "ground-of-being"
  displayName: v.string(),       // "Ground of Being"
})
  .index("by_category", ["category"])
  .index("by_category_slug", ["category", "slug"])
```

### videoPrompts table

```ts
videoPrompts: defineTable({
  styleId: v.id("videoStyles"),
  promptText: v.string(),
}).index("by_style", ["styleId"])
```

### videos table

```ts
videos: defineTable({
  title: v.string(),
  style: v.string(),                        // kept for backwards compat
  storageId: v.optional(v.id("_storage")),
  url: v.string(),                           // Canonical serving URL (Vercel Blob)
  tags: v.array(v.string()),
  category: v.string(),                      // kept for backwards compat
  description: v.optional(v.string()),       // kept for backwards compat
  durationSeconds: v.optional(v.number()),
  uploadedBy: v.string(),
  styleId: v.optional(v.id("videoStyles")),
  promptId: v.optional(v.id("videoPrompts")),
  disabled: v.optional(v.boolean()),
})
  .index("by_category", ["category"])
  .index("by_style", ["category", "style"])
  .index("by_style_id", ["styleId"])
  .index("by_prompt", ["promptId"])
```

### Sections table (video fields — unchanged)

```ts
sections: defineTable({
  // ... other fields ...
  videoStyle: v.optional(v.string()),           // e.g. "metaphysics/ground-of-being"
  aiSuggestedVideoStyle: v.optional(v.string()),
})
```

Sections reference a style string, not a specific video ID. At render time (`convex/reading.ts`), the variety algorithm looks up the `videoStyles` record, loads prompts and videos, and distributes sections across them.

## Variety Algorithm (convex/reading.ts)

Replaces the old hash-based selection. Goal: when multiple sections share a style, each gets a different video.

```
1. Group sections by videoStyle string
2. For each style group:
   a. Look up videoStyles record by category+slug
   b. Load all videoPrompts for that style
   c. For each prompt, load enabled videos (disabled !== true)
   d. Interleave across prompts: prompt0-vid0, prompt1-vid0, prompt2-vid0, prompt0-vid1, ...
   e. Round-robin sections across the flat interleaved list
   f. Fallback: if no style record, use old by_style index on videos table
3. Sections without videoStyle: round-robin across ALL enabled videos (sorted by URL)
```

With 3 prompts × 4 videos each and 8 sections: every section gets a different video.

## Queries & Mutations (convex/videos.ts)

- `list` — All videos
- `listByCategory(category)` — Videos in a category
- `listByStyle(category, style)` — Videos for a specific style
- `listStyles()` — All videoStyles records
- `listPromptsForStyle(styleId)` — Prompts for a style
- `listVideosForPrompt(promptId)` — Videos for a prompt
- `findOrCreateStyle(category, slug, displayName)` — Upsert a style
- `findOrCreatePrompt(styleId, promptText)` — Upsert a prompt
- `backfillReferences(videoId, styleId, promptId)` — Link video to style+prompt
- `toggleDisabled(videoId)` — Admin: toggle disabled flag
- `createFromUrl(...)` — CLI upload (Vercel Blob URL, includes styleId/promptId)

## Video Categories (12 themes × 5 styles = 60 styles)

| Category Slug | Display Name |
|---|---|
| `metaphysics` | Metaphysics & Being |
| `epistemology` | Epistemology & Knowledge |
| `ethics` | Ethics & Moral Philosophy |
| `existentialism` | Existentialism & Phenomenology |
| `ancient` | Ancient Philosophy |
| `eastern` | Eastern Philosophy |
| `political` | Political Philosophy & Justice |
| `mind` | Philosophy of Mind & Consciousness |
| `aesthetics` | Aesthetics & Philosophy of Art |
| `language` | Philosophy of Language & Logic |
| `time` | Philosophy of Time |
| `nature` | Philosophy of Nature & Science |

Prompts for each style live in `ai-docs/video-generation-prompts.md` and in `prompt.txt` files in each folder under `videos/`.

## CLI: `pnpm upload-video`

```bash
pnpm upload-video --dir ./videos             # Bulk upload new videos
pnpm upload-video --file video.mp4 --category metaphysics  # Single file
pnpm upload-video --list                     # List all uploaded videos
```

The CLI:
1. Derives **category** from the parent directory, **style** from the prompt folder name, **title** from the folder name title-cased, and **description** from `prompt.txt`
2. Uploads the file to Vercel Blob as-is (no re-encoding)
3. Finds or creates `videoStyle` and `videoPrompt` records
4. Creates a Convex video record linked to style and prompt
5. Records the file in `videos/uploaded.md` to prevent re-uploads

## CLI: `pnpm migrate-video-styles`

One-time migration script to populate the three-table model from existing flat video records:
1. Reads all videos, deduplicates unique category/style combos
2. Creates `videoStyles` records
3. Creates `videoPrompts` records (from video descriptions)
4. Backfills `styleId`, `promptId`, `disabled: false` on every video

### Directory Convention

```
videos/                              ← gitignored
├── uploaded.md                      ← tracks uploaded files (auto-generated)
├── metaphysics/
│   ├── 01-the-ground-of-being/
│   │   ├── prompt.txt               ← describes this style (used as description)
│   │   ├── grok-video-abc.mp4       ← many videos per style
│   │   └── grok-video-def.mp4
│   └── ...
└── ...
```

### Required Environment Variables

- `NEXT_PUBLIC_CONVEX_URL` — Convex deployment URL
- `BLOB_READ_WRITE_TOKEN` — Vercel Blob token (from Vercel Dashboard → Storage → Blob)

## Video-to-Section Matching

The `SUGGEST_VIDEO_MATCHES` prompt pairs sections to styles. With categories, matching can be improved:

1. **Pre-filter by relevance:** Use book `topics`, `era`, `region`, `school` to select relevant video categories
2. **Category-aware prompt:** Include category and style info in the video list so the AI understands thematic structure
3. **Output format:** The AI should return style references (e.g. `metaphysics/ground-of-being`), not specific video IDs
4. **Fallback:** Sections without a `videoStyle` get round-robin across all enabled videos

## Admin UI

### Videos page (`/admin/videos`)

Three-level hierarchy: Category → Style → Prompt → Video grid

- Category sections expand to show styles
- Style sections expand to show prompt groups with video grids
- Each video card has:
  - Hover-to-play preview (portrait aspect ratio)
  - Delete button (trash icon)
  - Disable toggle (eye icon) — disabled videos show at 40% opacity
- Disabled videos are filtered out of the reading experience but visible in admin
- Upload is intentionally not part of the admin UI anymore. Use `pnpm upload-video` so files go to Vercel Blob and dev/prod can share permanent URLs.

## Implementation Status

- [x] Schema — Three-table model: `videoStyles`, `videoPrompts`, `videos` with cross-references
- [x] Convex mutations — Full CRUD + `findOrCreate` for styles/prompts, `toggleDisabled`
- [x] Variety algorithm — Round-robin across prompts and videos, replaces hash-based selection
- [x] Disabled filter — `disabled !== true` filter in reading query and fallback
- [x] CLI upload — Now creates/links style and prompt records automatically
- [x] Migration script — `pnpm migrate-video-styles` backfills existing data
- [x] Admin UI — Three-level hierarchy with preview, delete, and disable toggle
- [x] Admin upload removal — uploads are CLI-only through `pnpm upload-video`
- [x] Internal query — `getVideoLibrary` reads from `videoStyles` with fallback
- [x] Package.json — `pnpm upload-video` and `pnpm migrate-video-styles` scripts
- [x] Directory structure — 60 style folders with `prompt.txt` in each
- [x] Gitignore — `/videos/` excluded from repo
- [x] Vercel Blob setup — Public store created, `BLOB_READ_WRITE_TOKEN` in `.env.local`
- [x] Video matching prompt — `SUGGEST_VIDEO_MATCHES` outputs `videoStyle` (category/style format)
- [x] Pipeline wiring — Both CLI and Convex action save `videoStyle` to sections
- [x] Standalone matching — `pnpm process-chapter <id> --videos-only`
- [x] Random fallback — Sections without a `videoStyle` get round-robin across all enabled videos

### Future (Phase 6 — Cleanup)

- [ ] Make `styleId`/`promptId` required on videos (remove optionality)
- [ ] Remove old `category`/`style`/`description` string fields from videos
- [ ] Remove old indexes (`by_category`, `by_style` on string fields)
