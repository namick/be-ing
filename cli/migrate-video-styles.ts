#!/usr/bin/env npx tsx

import { ConvexHttpClient } from "convex/browser";
import { Id } from "../convex/_generated/dataModel";
import { api } from "../convex/_generated/api";

// ---------------------------------------------------------------------------
// Environment
// ---------------------------------------------------------------------------

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!CONVEX_URL) {
  console.error("Missing NEXT_PUBLIC_CONVEX_URL environment variable.");
  process.exit(1);
}

const client = new ConvexHttpClient(CONVEX_URL);

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function titleCase(str: string): string {
  return str
    .split(" ")
    .map((word, index) => {
      if (
        ["and", "the", "of", "in", "a", "an", "or", "for"].includes(
          word.toLowerCase(),
        ) &&
        index > 0
      ) {
        return word.toLowerCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(" ");
}

function displayNameFromSlug(slug: string): string {
  return titleCase(slug.replace(/-/g, " "));
}

// ---------------------------------------------------------------------------
// Migration
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  console.log("Fetching all videos...");
  const videos = await client.query(api.videos.list, {});
  console.log(`Found ${videos.length} video(s).\n`);

  if (videos.length === 0) {
    console.log("No videos to migrate.");
    return;
  }

  // 1. Deduplicate unique styles (category + style slug)
  const uniqueStyles = new Map<string, { category: string; slug: string }>();
  for (const video of videos) {
    const key = `${video.category}/${video.style}`;
    if (!uniqueStyles.has(key)) {
      uniqueStyles.set(key, { category: video.category, slug: video.style });
    }
  }

  console.log(`Found ${uniqueStyles.size} unique style(s).`);

  // 2. Create videoStyles records
  const styleIdMap = new Map<string, Id<"videoStyles">>(); // "category/slug" -> styleId
  let stylesCreated = 0;

  for (const [key, { category, slug }] of uniqueStyles) {
    const displayName = displayNameFromSlug(slug);
    const styleId = await client.mutation(api.videos.findOrCreateStyle, {
      category,
      slug,
      displayName,
    });
    styleIdMap.set(key, styleId);
    stylesCreated++;
    console.log(`  Style: ${category}/${slug} -> ${displayName} (${styleId})`);
  }

  // 3. Deduplicate unique prompts (style + description text)
  const uniquePrompts = new Map<
    string,
    { styleId: Id<"videoStyles">; promptText: string }
  >();
  for (const video of videos) {
    const styleKey = `${video.category}/${video.style}`;
    const styleId = styleIdMap.get(styleKey)!;
    const promptText = video.description ?? "";
    const promptKey = `${styleId}:${promptText}`;
    if (!uniquePrompts.has(promptKey)) {
      uniquePrompts.set(promptKey, { styleId, promptText });
    }
  }

  console.log(`\nFound ${uniquePrompts.size} unique prompt(s).`);

  // 4. Create videoPrompts records
  const promptIdMap = new Map<string, Id<"videoPrompts">>(); // "styleId:promptText" -> promptId
  let promptsCreated = 0;

  for (const [key, { styleId, promptText }] of uniquePrompts) {
    const promptId = await client.mutation(api.videos.findOrCreatePrompt, {
      styleId,
      promptText,
    });
    promptIdMap.set(key, promptId);
    promptsCreated++;
    const preview = promptText.length > 60 ? promptText.slice(0, 60) + "..." : promptText || "(empty)";
    console.log(`  Prompt: ${preview} (${promptId})`);
  }

  // 5. Backfill each video with styleId + promptId
  console.log(`\nBackfilling ${videos.length} video(s)...`);
  let videosBackfilled = 0;

  for (const video of videos) {
    const styleKey = `${video.category}/${video.style}`;
    const styleId = styleIdMap.get(styleKey)!;
    const promptText = video.description ?? "";
    const promptKey = `${styleId}:${promptText}`;
    const promptId = promptIdMap.get(promptKey)!;

    await client.mutation(api.videos.backfillReferences, {
      videoId: video._id,
      styleId,
      promptId,
    });
    videosBackfilled++;
  }

  console.log(`\n--- Migration Complete ---`);
  console.log(`  Styles created:     ${stylesCreated}`);
  console.log(`  Prompts created:    ${promptsCreated}`);
  console.log(`  Videos backfilled:  ${videosBackfilled}`);
}

main().catch((error) => {
  console.error("\nMigration failed:", error);
  process.exit(1);
});
