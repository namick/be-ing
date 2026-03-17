"use node";

import { v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  splitIntoSections,
  identifyTerms,
  generateDefinitions,
  suggestVideoMatches,
} from "./aiProviders/mock";

/**
 * Convex action that orchestrates the AI processing pipeline.
 * Actions can call external APIs and run longer than mutations.
 */
export const processChapter = action({
  args: {
    chapterId: v.id("chapters"),
    provider: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<{ success: true; jobId: Id<"processingJobs"> }> => {
    const providerName = args.provider ?? "mock";

    // Step 1: Create the processing job and mark chapter as processing
    const jobId: Id<"processingJobs"> = await ctx.runMutation(
      internal.processing.startProcessingInternal,
      {
        chapterId: args.chapterId,
        requestedBy: "user", // TODO: get from auth context
        provider: providerName,
      },
    );

    try {
      // Step 2: Fetch the chapter's raw text
      const chapterData = await ctx.runQuery(
        internal.internal.getChapterRawText,
        { chapterId: args.chapterId },
      );

      if (!chapterData.rawText) {
        throw new Error("Chapter has no raw text to process");
      }

      // Step 3: Split into sections
      await ctx.runMutation(internal.processing.updateJobStatus, {
        jobId,
        status: "splitting",
      });
      const sections = splitIntoSections(chapterData.rawText);

      // Step 4: Identify terms
      await ctx.runMutation(internal.processing.updateJobStatus, {
        jobId,
        status: "identifying_terms",
      });
      const terms = identifyTerms(sections);

      // Step 5: Generate definitions
      await ctx.runMutation(internal.processing.updateJobStatus, {
        jobId,
        status: "generating_definitions",
      });
      const definitions = generateDefinitions(terms);

      // Step 6: Match videos
      await ctx.runMutation(internal.processing.updateJobStatus, {
        jobId,
        status: "matching_videos",
      });
      const videoLibrary = await ctx.runQuery(
        internal.internal.getVideoLibrary,
        {},
      );
      // Video matches are computed but not yet stored in sections
      // (future: could update sections with suggested video IDs)
      suggestVideoMatches(sections, videoLibrary);

      // Step 7: Save all results
      await ctx.runMutation(internal.processing.saveProcessingResultsInternal, {
        chapterId: args.chapterId,
        jobId,
        bookId: chapterData.bookId,
        sections: sections.map((s) => ({
          sectionKey: s.sectionKey,
          title: s.title,
          description: s.description,
          markdownContent: s.markdownContent,
        })),
        definitions: definitions.map((d) => ({
          term: d.term,
          slug: d.slug,
          description: d.description,
          type: d.type,
          occurrences: d.occurrences.map((o) => ({
            sectionKey: o.sectionKey,
            inContext: o.inContext,
            anchorId: o.anchorId,
          })),
        })),
      });

      return { success: true, jobId };
    } catch (error) {
      // On failure: mark job as failed and revert chapter to draft
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      await ctx.runMutation(internal.processing.updateJobStatus, {
        jobId,
        status: "failed",
        error: errorMessage,
      });
      await ctx.runMutation(internal.processing.revertChapterToDraft, {
        chapterId: args.chapterId,
      });
      throw error;
    }
  },
});
