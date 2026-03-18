# Video System Plan

## Overview

Background videos are a core part of the reading experience — they play behind philosophical text, crossfading as the reader scrolls between sections. Videos are stored in **Vercel Blob** (external, environment-independent) so the same URLs work in both dev and production Convex deployments.

## Storage Architecture

**Vercel Blob** for video files, **Convex** for metadata records.

```
CLI (local)
  ├─ reads .mp4 from videos/ directory
  ├─ uploads to Vercel Blob → permanent public CDN URL
  └─ creates Convex record with { title, url, category, tags, description }

Both dev and production Convex databases reference the same Blob URLs.
No export/import needed for videos — they're URL-based.
```

**Why not Convex file storage?** Convex dev and production deployments have isolated file storage. A `storageId` from dev won't work in production. Since the book workflow exports/imports the dev database to production, video references via `storageId` would break. Vercel Blob URLs are permanent and environment-independent.

**Pricing:** ~$0.014/month to store 600MB of videos on Vercel Blob (Pro plan). Negligible.

## Schema (implemented)

```ts
videos: defineTable({
  title: v.string(),
  storageId: v.optional(v.id("_storage")), // Convex storage (admin UI uploads only)
  url: v.string(),                          // Canonical serving URL (Vercel Blob)
  tags: v.array(v.string()),
  category: v.string(),                     // Philosophical theme category
  description: v.optional(v.string()),
  durationSeconds: v.optional(v.number()),
  uploadedBy: v.string(),
})
  .index("by_category", ["category"])
  .searchIndex("search_videos", {
    searchField: "description",
    filterFields: ["category"],
  }),
```

Two create paths:
- `videos.create` — Admin UI: uploads to Convex storage, gets `storageId` + derived URL. Requires Clerk admin auth.
- `videos.createFromUrl` — CLI: takes a Blob URL directly, no `storageId`, no auth. Follows same pattern as `import.createImportedBook`.

## Video Categories (12 themes × 5 prompts = 60 total)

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

Prompts for each category live in `ai-docs/video-generation-prompts.md`.

## CLI: `pnpm upload-video` (implemented)

```bash
# Upload a single video
pnpm upload-video --file video.mp4 --title "The Ground of Being" --category metaphysics

# Bulk upload from the videos/ directory
pnpm upload-video --dir ./videos

# List all uploaded videos
pnpm upload-video --list

# List videos in a specific category
pnpm upload-video --list --category epistemology
```

### Directory Convention

```
videos/                          ← gitignored
├── metaphysics/
│   ├── 01-the-ground-of-being/
│   │   ├── prompt.txt           ← paste into video gen tool
│   │   └── ground-of-being.mp4  ← drop generated video here
│   ├── 02-substance-and-accident/
│   │   ├── prompt.txt
│   │   └── substance.mp4
│   └── ...
├── epistemology/
│   └── ...
└── ...
```

When using `--dir`, the CLI:
1. Scans for `.mp4` files inside category/prompt subdirectories
2. Uses the subdirectory name as `category`
3. Derives `title` from the prompt subdirectory name
4. Reads `prompt.txt` from the same directory as `description`
5. Generates tags from category + title words

### Required Environment Variables

- `NEXT_PUBLIC_CONVEX_URL` — Convex deployment URL
- `BLOB_READ_WRITE_TOKEN` — Vercel Blob token (from Vercel Dashboard → Storage → Blob)

## Video-to-Section Matching

The `SUGGEST_VIDEO_MATCHES` prompt pairs videos to sections. With categories, matching improves:

1. **Pre-filter by relevance:** Use book `topics`, `era`, `region`, `school` to select relevant video categories
2. **Category-aware prompt:** Include category grouping in the video list so the AI understands thematic structure
3. **Fallback:** `getRandomVideo()` in `src/lib/video.ts` deterministically picks a video by section ID hash

## File Size & Format Guidelines

- **Format:** MP4 (H.264, no audio)
- **Resolution:** 1920×1080 or 1280×720
- **Duration:** 10-30 seconds (loops via `<video loop>`)
- **Target size:** Under 10MB per video (~600MB total for 60 videos)
- **Compression:** CRF 23-28

```bash
ffmpeg -i raw.mp4 -c:v libx264 -crf 26 -preset slow \
  -vf "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2" \
  -an -movflags +faststart -t 20 output.mp4
```

## Implementation Status

- [x] Schema updated — `storageId` optional, `category` field, `by_category` index
- [x] Convex mutations — `createFromUrl` for CLI, `create` for admin UI, `listByCategory`
- [x] CLI tool — `cli/upload-video.ts` with single-file and bulk-upload modes
- [x] Package.json — `pnpm upload-video` script
- [x] Directory structure — 60 prompt folders with `prompt.txt` in each
- [x] Gitignore — `/videos/` excluded from repo
- [ ] Vercel Blob setup — Create Blob store in Vercel Dashboard, get token
- [ ] Video matching enhancement — Update `SUGGEST_VIDEO_MATCHES` prompt with category info
- [ ] Admin UI — Update `/admin/videos` to show category grouping
