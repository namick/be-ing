# Video System Plan

## Overview

Background videos are a core part of the reading experience — they play behind philosophical text, crossfading as the reader scrolls between sections. Videos are stored in **Vercel Blob** (environment-independent) so the same URLs work in both dev and production Convex deployments.

## Key Concepts

- **Style** — A visual theme described by a prompt (e.g. `ground-of-being`). Each prompt folder defines one style. Many videos can share the same style.
- **Category** — A philosophical theme grouping (e.g. `metaphysics`). Each category has 5 styles.
- **Section → Style → Random Video** — Text sections link to a style (e.g. `metaphysics/ground-of-being`), not to a specific video. At render time, a random video from that style is selected using a deterministic hash of the section key.

## Storage Architecture

**Vercel Blob** for video files, **Convex** for metadata records.

```
CLI (local)
  ├─ reads .mp4 files from videos/<category>/<style-folder>/
  ├─ uploads each to Vercel Blob → permanent public CDN URL
  └─ creates Convex record with { title, style, url, category, tags, description }

Both dev and production Convex databases reference the same Blob URLs.
No export/import needed for videos — they're URL-based.
```

**Why not Convex file storage?** Convex dev and production deployments have isolated file storage. A `storageId` from dev won't work in production. Vercel Blob URLs are permanent and environment-independent.

## Schema

### Videos table

```ts
videos: defineTable({
  title: v.string(),
  style: v.string(),                        // e.g. "ground-of-being" — groups videos by visual theme
  storageId: v.optional(v.id("_storage")),   // Convex storage (admin UI uploads only)
  url: v.string(),                           // Canonical serving URL (Vercel Blob)
  tags: v.array(v.string()),
  category: v.string(),                      // e.g. "metaphysics"
  description: v.optional(v.string()),       // The prompt text that generated this style
  durationSeconds: v.optional(v.number()),
  uploadedBy: v.string(),
})
  .index("by_category", ["category"])
  .index("by_style", ["category", "style"])
```

Multiple videos share the same `category` + `style`. The `by_style` index enables efficient querying of all videos for a given style.

### Sections table (video fields)

```ts
sections: defineTable({
  // ... other fields ...
  videoStyle: v.optional(v.string()),           // e.g. "metaphysics/ground-of-being"
  aiSuggestedVideoStyle: v.optional(v.string()),
})
```

Sections reference a style, not a specific video ID. At render time (`convex/reading.ts`), all videos matching the style are queried, and one is selected deterministically using a hash of the section key.

### Two create paths

- `videos.create` — Admin UI: uploads to Convex storage, requires Clerk admin auth
- `videos.createFromUrl` — CLI: takes a Blob URL directly, no auth required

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

See `ai-docs/upload-video-context.md` for full usage instructions.

```bash
pnpm upload-video --dir ./videos             # Bulk upload new videos
pnpm upload-video --file video.mp4 --category metaphysics  # Single file
pnpm upload-video --list                     # List all uploaded videos
```

The CLI:
1. Derives **category** from the parent directory, **style** from the prompt folder name, **title** from the folder name title-cased, and **description** from `prompt.txt`
2. Uploads the file to Vercel Blob as-is (no re-encoding)
3. Creates a Convex record with the Blob URL
4. Records the file in `videos/uploaded.md` to prevent re-uploads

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
4. **Fallback:** `getRandomVideo()` in `src/lib/video.ts` deterministically picks a video by section ID hash

## Implementation Status

- [x] Schema — `style` field on videos, `videoStyle` on sections, `by_style` index
- [x] Convex mutations — `createFromUrl`, `listByStyle`, `listByCategory`
- [x] Reading query — style-based video selection with deterministic random pick + random fallback
- [x] CLI tool — `cli/upload-video.ts` with style derivation, bulk upload, manifest tracking
- [x] Package.json — `pnpm upload-video` script
- [x] Directory structure — 60 style folders with `prompt.txt` in each
- [x] Gitignore — `/videos/` excluded from repo
- [x] Context doc — `ai-docs/upload-video-context.md`
- [x] Vercel Blob setup — Public store created, `BLOB_READ_WRITE_TOKEN` in `.env.local`
- [x] Video matching prompt — `SUGGEST_VIDEO_MATCHES` outputs `videoStyle` (category/style format)
- [x] Pipeline wiring — Both CLI and Convex action save `videoStyle` to sections
- [x] Standalone matching — `pnpm process-chapter <id> --videos-only` to match videos on existing sections
- [x] Random fallback — Sections without a `videoStyle` get a random video via deterministic hash
- [ ] Admin UI — Update `/admin/videos` to show category/style grouping
