# Video Upload CLI

Upload background videos for the philosophy reading platform. Videos are stored in **Vercel Blob** and referenced by URL in the Convex database, so the same URLs work in both dev and production.

## Prerequisites

1. **Vercel Blob store** — Create one in Vercel Dashboard → Storage → Create → Blob
2. **Environment variables** in `.env.local`:
   - `NEXT_PUBLIC_CONVEX_URL` — your Convex deployment URL
   - `BLOB_READ_WRITE_TOKEN` — from Vercel Dashboard → Storage → Blob → Tokens
3. **Convex dev running** — `pnpm convex dev` in a separate terminal (so the `createFromUrl` mutation is deployed)

## Workflow

### 1. Generate videos

Each prompt folder under `videos/` contains a `prompt.txt`. Copy its contents into your video generation tool. Drop the resulting `.mp4` file into the same folder alongside the `prompt.txt`:

```
videos/metaphysics/01-the-ground-of-being/
├── prompt.txt          ← paste this into the video gen tool
└── ground-of-being.mp4 ← drop the generated video here
```

The filename doesn't matter — the CLI derives the title from the folder name and the description from `prompt.txt`.

### 2. Upload

```bash
# Source env vars (the CLI needs them)
source <(grep -v '^#' .env.local | sed 's/^/export /')

# Upload everything in the videos/ directory
pnpm upload-video --dir ./videos

# Or upload a single video
pnpm upload-video --file videos/metaphysics/01-the-ground-of-being/ground.mp4 \
  --title "The Ground of Being" --category metaphysics
```

The `--dir` mode scans all category subdirectories, finds `.mp4` files, and uploads each one to Vercel Blob, then creates a Convex record with the Blob URL, category, title, tags, and description.

### 3. Track what's uploaded

The CLI maintains a manifest at `videos/uploaded.md` to avoid re-uploading files. After each successful upload, the file path is appended to this manifest. On subsequent `--dir` runs, any file already listed in `uploaded.md` is skipped.

To force re-upload a video, remove its line from `uploaded.md`.

To re-upload everything, delete `uploaded.md` entirely. (You'll get duplicate Convex records — delete the old ones from the admin UI or Convex dashboard.)

### 4. Verify

```bash
# List all uploaded videos
pnpm upload-video --list

# List videos in a specific category
pnpm upload-video --list --category metaphysics
```

## Directory Structure

```
videos/                              ← gitignored, not in repo
├── uploaded.md                      ← tracks uploaded files (auto-generated)
├── metaphysics/
│   ├── 01-the-ground-of-being/
│   │   ├── prompt.txt
│   │   └── *.mp4
│   ├── 02-substance-and-accident/
│   │   ├── prompt.txt
│   │   └── *.mp4
│   └── ...
├── epistemology/
│   └── ...
└── ... (12 categories × 5 prompts = 60 folders)
```

## Categories

| Slug | Name |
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

## File Preparation

Videos should be MP4, H.264, no audio, 10-30 second loops, under 10MB:

```bash
ffmpeg -i raw.mp4 -c:v libx264 -crf 26 -preset slow \
  -vf "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2" \
  -an -movflags +faststart -t 20 output.mp4
```

## Troubleshooting

- **"Missing BLOB_READ_WRITE_TOKEN"** — You need to create a Blob store in Vercel Dashboard and copy the token to `.env.local`
- **"Missing NEXT_PUBLIC_CONVEX_URL"** — Make sure you sourced `.env.local` before running the command
- **Duplicate uploads** — The CLI checks `videos/uploaded.md` to skip already-uploaded files. If you see duplicates, delete the old records from the Convex dashboard
