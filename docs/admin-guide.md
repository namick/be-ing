# Admin Guide: Importing Books and Managing Content

This guide covers the end-to-end workflow for importing public domain philosophy books into Be-ing, from raw text to published reading experience.

## Overview

The content pipeline works in stages:

```
Raw text → Create book/chapter → AI processing → Review → Publish
```

AI processing is done locally via a CLI tool that uses your Claude subscription through Claude Code — no API keys needed.

## Prerequisites

- The dev servers running (`pnpm convex dev` + `pnpm dev`)
- [Claude Code](https://claude.com/claude-code) installed and authenticated with your Claude subscription
- `BLOB_READ_WRITE_TOKEN` set in `.env.local` if you plan to upload videos
- Signed in to the app at http://localhost:3000
- Admin role configured (see below)

## Admin Setup (One-Time)

You need to do two things in the Clerk dashboard to enable admin access:

### 1. Customize the session token

Go to **Clerk Dashboard > Sessions > Edit session token** and set the claims to:

```json
{
  "metadata": "{{user.public_metadata}}"
}
```

This makes the user's `publicMetadata` (including their role) available in both the proxy and Convex.

### 2. Set admin role on your user

Go to **Clerk Dashboard > Users**, click on your user, scroll to **Public metadata**, and set:

```json
{
  "role": "admin"
}
```

Any user with `role: "admin"` in their public metadata can access the admin area. Users without this role will be redirected to the home page if they try to visit `/admin`.

## Step 1: Upload Videos (Optional, CLI Only)

The AI pipeline can match ambient background videos to book sections by theme. Upload videos before processing chapters so the AI has a library to match against.

Video files are uploaded with the CLI to Vercel Blob. Convex stores metadata only, which keeps dev and production deployments pointing at the same permanent video URLs.

```bash
pnpm upload-video --dir ./videos
pnpm upload-video --file ./videos/metaphysics/01-the-ground-of-being/clip.mp4 --category metaphysics
pnpm upload-video --list
```

Use the `videos/<category>/<style-folder>/prompt.txt` convention when bulk uploading. The CLI derives the category, style, title, and description from that folder structure.

The admin video page at **http://localhost:3000/admin/videos** is for previewing, disabling, and deleting existing video records. It is not an upload surface anymore.

## Step 2: Create a Book

1. Go to **http://localhost:3000/admin/books**
2. Click **Add Book** (or the new book link)
3. Fill in:
   - **Title**: Full book title
   - **Author**: Author name
   - **Slug**: Auto-generated from title, but you can edit it. This becomes the URL (e.g., `/the-experience-of-god`)
   - **Description**: Brief summary of the book
   - **Era**: e.g., Ancient, Medieval, Early Modern, Modern, Contemporary
   - **Region**: e.g., Western, Indian, Chinese, Japanese, African, Middle Eastern
   - **School**: e.g., Analytic, Continental, Stoic, Buddhist, Islamic, Christian
   - **Topics**: Select from controlled list (e.g., Metaphysics, Ethics, Epistemology)
4. Save. The book starts in **draft** status.

## Step 3: Add Chapters

From the book detail page:

1. Click to add a new chapter
2. Fill in:
   - **Title**: Chapter title
   - **Slug**: URL-friendly name (e.g., `chapter-1` or `the-nature-of-being`)
   - **Order**: Numeric position (1, 2, 3...)
   - **Raw Text**: Paste the full chapter text here — this is what the AI processes

The raw text should be the plain text of the chapter. The AI will handle splitting it into sections, identifying terms, generating definitions, and adding markdown formatting with definition links.

## Step 4: Process with AI (CLI)

This is the core step. The CLI tool sends the chapter text to Claude via your subscription, which returns structured sections, definitions, and video matches.

### Find the Chapter ID

After creating a chapter, you need its Convex document ID. You can find this in the Convex dashboard:

1. Go to your Convex dashboard (the URL printed when you ran `pnpm convex dev`)
2. Navigate to the **chapters** table
3. Find your chapter and copy its `_id` value (looks like `k57...abc`)

Alternatively, use the Convex CLI:
```bash
pnpm convex run chapters:listByBook '{"bookId": "<your-book-id>"}'
```

### Run the Processor

```bash
pnpm process-chapter <chapterId>
```

Example:
```bash
pnpm process-chapter k57abc123def456
```

The CLI will print progress as it goes through 3 steps:

```
Fetching chapter: k57abc123def456
  Title: "Chapter 1: Being and Wonder"
  Raw text length: 15234 characters

Starting processing job...
  Job ID: m89xyz...

Step 1/3: Splitting into sections...
  Found 8 sections
    - wonder-intro: "The Experience of Wonder"
    - being-itself: "Being Itself"
    ...

Step 2/3: Identifying terms and generating in-context definitions...
  Found 23 terms
    - Contingency (contingency) in wonder-intro
    - Esse (esse) in being-itself
    ...

Step 3/3: Matching videos...
  Video library has 12 styles
    - wonder-intro -> metaphysics/ground-of-being (confidence: 0.85)
    ...

Saving results to Convex...

Processing complete! Chapter is now in 'review' status.
```

Chapter processing creates global definition stubs and detailed in-context explanations. After processing one chapter or a batch of chapters, fill any new global definition stubs:

```bash
pnpm generate-definitions
```

That command writes the neutral, reusable global descriptions for terms created during chapter processing.

### Configuration

| Environment Variable | Default | Description |
|---|---|---|
| `CLAUDE_CODE_PATH` | `claude` | Path to the Claude Code executable |
| `CLAUDE_MODEL` | `opus` | Model to use (`haiku`, `sonnet`, `opus`) |

These are optional. The defaults work if Claude Code is installed normally.

### What the AI Does

1. **Splits into sections**: Identifies natural topic breaks and generates a section key, title, description, and markdown content for each. Definition links are embedded as `[term](#def-slug)` in the markdown.

2. **Identifies terms and generates in-context definitions**: Finds philosophical terms, proper nouns, and advanced vocabulary that would benefit from definitions. For each occurrence, it writes a short explanation of what the author means in that specific passage.

3. **Creates global definition stubs**: Reuses an existing global definition when the term is already known, or creates a stub for `pnpm generate-definitions` to fill later. Global definitions are neutral and shared across books.

4. **Matches videos**: Pairs each section with the best-fitting ambient video style from your library based on thematic relevance and mood. The reader chooses an enabled video from that style at render time.

## Step 5: Review

After processing, the chapter moves to **review** status.

1. Go to the book detail page in admin
2. Click **Review** next to the processed chapter
3. The review page shows:
   - A progress indicator (should show "Complete")
   - Each section with editable fields:
     - **Section key** and **title**
     - **Description**
     - **Markdown content** (the actual text with definition links)
   - Each definition occurrence:
     - **Term** and **general definition** (shared across all occurrences)
     - **In-context explanation** (specific to this section)
     - **Anchor ID** (the `#def-slug` that links to it)
4. Edit anything that needs fixing:
   - Fix section boundaries or titles
   - Correct or improve definitions
   - Adjust in-context explanations
   - Remove irrelevant terms
5. When satisfied, click **Approve & Publish**

If the AI output is poor, click **Reject & Re-process** — this deletes all generated content and reverts the chapter to draft so you can try again (perhaps after editing the raw text).

## Step 6: Publish the Book

Once all chapters are published, update the book's status:

1. Go to the book detail page in admin
2. Edit the book and set status to **published**

The book will now appear in the public library at `/browse` and the reading experience is live at `/<book-slug>/<chapter-slug>`.

## Batch Processing Tips

When importing a large book with many chapters:

1. **Create the book first**, then add all chapters with their raw text and correct order numbers.

2. **Process chapters sequentially** — each CLI run uses your Claude subscription, and the AI needs context from the full chapter text:
   ```bash
   pnpm process-chapter <chapter1-id>
   pnpm process-chapter <chapter2-id>
   pnpm process-chapter <chapter3-id>
   ```

3. **Use `sonnet` or `haiku` for drafts, `opus` for final** — if you want to quickly test the pipeline on a chapter, process it with a faster model first:
   ```bash
   CLAUDE_MODEL=haiku pnpm process-chapter <chapterId>
   ```
   Then reject and re-process with the default `opus` model for the final version.

4. **Generate global definitions after each batch**:
   ```bash
   pnpm generate-definitions
   ```

5. **Review in batches** — process several chapters, generate global definitions, then review the book:
   ```bash
   pnpm review-book <bookId>
   ```

6. **Upload videos before processing** — the AI can only match video styles that are already in the library. Upload your full video collection before running the chapter processor.

## Collections

Once you have published books, you can organize them into curated collections:

1. Go to **http://localhost:3000/admin/collections**
2. Create a collection with a title, slug, and description
3. Select which books to include (checkboxes)
4. Click **Publish** to make it visible on the home page

Collections appear as featured reading paths on the home page (e.g., "Introduction to Metaphysics", "The Problem of Consciousness").

## Processing via Web UI (Mock Only)

The admin UI also has a "Process with AI" button on book detail pages. This triggers processing on the Convex server side, but currently uses a **mock AI provider** that produces placeholder content (splits on double newlines, identifies capitalized words as terms, etc.). It's useful for testing the pipeline flow but not for real content.

For real AI-processed content, always use the CLI.

## Troubleshooting

**CLI says "Missing NEXT_PUBLIC_CONVEX_URL"**
Make sure your `.env.local` file exists and has the Convex URL set. The CLI reads from it.

**Processing fails partway through**
The processing job will be marked as failed and the chapter reverts to draft. Check the error output, fix the issue, and run the CLI again.

**Chapter stuck in "processing" status**
If the CLI crashed without saving results, the chapter may be stuck. You can reset it by rejecting it from the review page (even if there's nothing to review), which reverts it to draft.

**"No result from Claude query"**
Make sure Claude Code is installed and authenticated. Run `claude --version` to verify. If you installed it in a non-standard location, set `CLAUDE_CODE_PATH`.
