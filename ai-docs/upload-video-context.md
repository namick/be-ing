# Video Upload CLI

Upload background videos for the philosophy reading platform. Videos are stored in **Vercel Blob** and referenced by URL in the Convex database, so the same URLs work in both dev and production.

## Key Concepts

- **Style** — A visual theme described by a prompt (e.g. "ground-of-being"). Each prompt folder defines one style. Many videos can share the same style.
- **Category** — A philosophical theme grouping (e.g. "metaphysics"). Each category has 5 styles.
- Text sections link to a **style** (e.g. `metaphysics/ground-of-being`), not to a specific video. At render time, a random video from that style is selected.

## Prerequisites

1. **Vercel Blob store** — Create one in Vercel Dashboard → Storage → Create → Blob
2. **Environment variables** in `.env.local`:
   - `NEXT_PUBLIC_CONVEX_URL` — your Convex deployment URL
   - `BLOB_READ_WRITE_TOKEN` — from Vercel Dashboard → Storage → Blob → Tokens
3. **Convex dev running** — `pnpm convex dev` in a separate terminal (so the `createFromUrl` mutation is deployed)

## Workflow

### 1. Add videos to prompt folders

Each prompt folder under `videos/` contains a `prompt.txt` that describes the visual style. Drop one or more `.mp4` files into the folder. All videos in the same folder share the same style and description.

```
videos/metaphysics/01-the-ground-of-being/
├── prompt.txt              ← describes this style (used as description)
├── grok-video-abc123.mp4   ← one video of this style
├── grok-video-def456.mp4   ← another video of this style
└── grok-video-ghi789.mp4   ← yet another — all share the same style
```

Upload videos exactly as they are. Do not re-encode, resize, strip audio, or modify the files in any way.

The CLI derives everything automatically from the directory structure:
- **Category** — from the parent directory name (e.g. `metaphysics`)
- **Style** — from the prompt folder name, minus the number prefix (e.g. `ground-of-being`)
- **Title** — from the prompt folder name, title-cased (e.g. "Ground of Being")
- **Description** — from `prompt.txt` in the same folder

The filename of the `.mp4` does not matter.

### 2. Upload

```bash
# Source env vars (the CLI needs them)
source <(grep -v '^#' .env.local | sed 's/^/export /')

# Upload all new videos in the videos/ directory
pnpm upload-video --dir ./videos

# Or upload a single video
pnpm upload-video --file videos/metaphysics/01-the-ground-of-being/video.mp4 --category metaphysics
```

The `--dir` mode scans all category subdirectories, finds `.mp4` files, and for each one:
1. Uploads the file to Vercel Blob
2. Creates a Convex `videos` record with the Blob URL, category, style, title, tags, and description
3. Records the file in `videos/uploaded.md` so it won't be re-uploaded

### 3. Track what's uploaded

The CLI maintains a manifest at `videos/uploaded.md` to avoid re-uploading files. On subsequent `--dir` runs, any file already listed in `uploaded.md` is skipped.

To force re-upload a video, remove its line from `uploaded.md`.

### 4. Verify

```bash
# List all uploaded videos grouped by category and style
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
│   │   └── *.mp4 (one or more)
│   ├── 02-substance-and-accident/
│   │   ├── prompt.txt
│   │   └── *.mp4
│   └── ...
├── epistemology/
│   └── ...
└── ... (12 categories × 5 styles = 60 folders)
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

## Troubleshooting

- **"Missing BLOB_READ_WRITE_TOKEN"** — Create a Blob store in Vercel Dashboard and copy the token to `.env.local`
- **"Missing NEXT_PUBLIC_CONVEX_URL"** — Make sure you sourced `.env.local` before running the command
- **Duplicate uploads** — The CLI checks `videos/uploaded.md` to skip already-uploaded files. If you see duplicates, delete the old records from the Convex dashboard
