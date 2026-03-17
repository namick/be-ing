import { v } from "convex/values";
import { query } from "./_generated/server";

export const listBySection = query({
  args: { sectionId: v.id("sections") },
  handler: async (ctx, args) => {
    const occurrences = await ctx.db
      .query("definitionOccurrences")
      .withIndex("by_section", (q) => q.eq("sectionId", args.sectionId))
      .collect();

    const definitions = await Promise.all(
      occurrences.map(async (occurrence) => {
        const definition = await ctx.db.get(occurrence.definitionId);
        return {
          ...definition,
          inContext: occurrence.inContext,
          anchorId: occurrence.anchorId,
          occurrenceId: occurrence._id,
        };
      }),
    );

    return definitions.filter(
      (d): d is NonNullable<typeof d> => d !== null && d.term !== undefined,
    );
  },
});
