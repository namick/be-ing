// One-off data repair mutations, driven by cli/repair-anchors.ts.
// Deployed to both dev and prod so the same repair can be applied to either.

import { v } from "convex/values";
import { mutation } from "./_generated/server";

/**
 * Overwrite the rendered markdown of specific sections in a chapter.
 *
 * Used to rewrite dead definition-link anchors in place. Sections are addressed
 * by their chapter-unique `sectionKey` so the caller never has to hold Convex
 * IDs, and a key with no matching section is skipped rather than failing the
 * batch — the caller reports the count it got back.
 */
export const patchSectionMarkdown = mutation({
  args: {
    chapterId: v.id("chapters"),
    sections: v.array(
      v.object({
        sectionKey: v.string(),
        markdownContent: v.string(),
      }),
    ),
  },
  returns: v.object({
    patched: v.number(),
    skipped: v.array(v.string()),
  }),
  handler: async (ctx, args) => {
    const sections = await ctx.db
      .query("sections")
      .withIndex("by_chapter_order", (q) => q.eq("chapterId", args.chapterId))
      .collect();
    const idByKey = new Map(sections.map((s) => [s.sectionKey, s._id]));

    let patched = 0;
    const skipped: string[] = [];
    for (const section of args.sections) {
      const sectionId = idByKey.get(section.sectionKey);
      if (!sectionId) {
        skipped.push(section.sectionKey);
        continue;
      }
      await ctx.db.patch(sectionId, {
        markdownContent: section.markdownContent,
      });
      patched++;
    }

    return { patched, skipped };
  },
});
