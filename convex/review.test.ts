import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const modules = import.meta.glob("./**/*.ts");

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

async function drainScheduledFunctions(t: ReturnType<typeof convexTest>) {
  await t.finishAllScheduledFunctions(() => vi.runAllTimers());
}

/** Helper to create a book, chapter, process it, and land in "review" status */
async function setupReviewState(t: ReturnType<typeof convexTest>) {
  const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });

  const bookId = await asAdmin.mutation(api.books.create, {
    title: "Test Book",
    author: "Author",
    slug: "test-book",
    visibility: "public",
    ownerId: "user_123",
    status: "draft",
  });

  let chapterId: Id<"chapters">;
  await t.run(async (ctx) => {
    chapterId = await ctx.db.insert("chapters", {
      bookId,
      title: "Chapter 1",
      slug: "chapter-1",
      order: 1,
      rawText: "Eudaimonia is the highest good.\n\nLogos is reason and order.",
      status: "draft",
    });
  });

  const jobId = await asAdmin.mutation(api.processing.startProcessing, {
    chapterId: chapterId!,
    requestedBy: "user_123",
  });

  await t.mutation(api.processing.saveProcessingResults, {
    chapterId: chapterId!,
    jobId,
    bookId,
    sections: [
      {
        sectionKey: "eudaimonia-is-the",
        title: "Section 1",
        description: "Eudaimonia is the highest good.",
        markdownContent: "Eudaimonia is the highest good.",
      },
      {
        sectionKey: "logos-is-reason",
        title: "Section 2",
        description: "Logos is reason and order.",
        markdownContent: "Logos is reason and order.",
      },
    ],
    definitions: [
      {
        term: "Eudaimonia",
        slug: "eudaimonia",
        description: "Human flourishing or well-being.",
        type: "text",
        occurrences: [
          {
            sectionKey: "eudaimonia-is-the",
            inContext:
              "Eudaimonia refers to the ultimate goal of human existence.",
            anchorId: "def-eudaimonia",
          },
        ],
      },
      {
        term: "Logos",
        slug: "logos",
        description: "Reason, word, or principle.",
        type: "text",
        occurrences: [
          {
            sectionKey: "logos-is-reason",
            inContext: "Logos represents the rational principle governing all.",
            anchorId: "def-logos",
          },
        ],
      },
    ],
  });
  await drainScheduledFunctions(t);

  return { bookId, chapterId: chapterId!, jobId, asAdmin };
}

describe("getChapterReview", () => {
  test("returns chapter, sections, definitions, and processing job", async () => {
    const t = convexTest(schema, modules);
    const { chapterId } = await setupReviewState(t);

    const review = await t.query(api.review.getChapterReview, { chapterId });
    expect(review).not.toBeNull();
    expect(review!.chapter.title).toBe("Chapter 1");
    expect(review!.chapter.status).toBe("review");

    // Should have 2 sections
    expect(review!.sections).toHaveLength(2);
    expect(review!.sections[0].sectionKey).toBe("eudaimonia-is-the");
    expect(review!.sections[0].title).toBe("Section 1");
    expect(review!.sections[1].sectionKey).toBe("logos-is-reason");

    // First section should have 1 definition occurrence
    expect(review!.sections[0].definitionOccurrences).toHaveLength(1);
    expect(
      review!.sections[0].definitionOccurrences[0].definition!.term,
    ).toBe("Eudaimonia");
    expect(review!.sections[0].definitionOccurrences[0].inContext).toBe(
      "Eudaimonia refers to the ultimate goal of human existence.",
    );

    // Second section should have 1 definition occurrence
    expect(review!.sections[1].definitionOccurrences).toHaveLength(1);
    expect(
      review!.sections[1].definitionOccurrences[0].definition!.term,
    ).toBe("Logos");

    // Should have a processing job
    expect(review!.processingJob).not.toBeNull();
    expect(review!.processingJob!.status).toBe("completed");
  });

  test("returns null for non-existent chapter", async () => {
    const t = convexTest(schema, modules);
    const { chapterId, bookId, asAdmin } = await setupReviewState(t);

    // Delete the book (cascades to chapter)
    await asAdmin.mutation(api.books.remove, { bookId });

    const review = await t.query(api.review.getChapterReview, { chapterId });
    expect(review).toBeNull();
  });
});

describe("getProcessingStatus", () => {
  test("returns the latest processing job for a chapter", async () => {
    const t = convexTest(schema, modules);
    const { chapterId } = await setupReviewState(t);

    const status = await t.query(api.review.getProcessingStatus, {
      chapterId,
    });
    expect(status).not.toBeNull();
    expect(status!.status).toBe("completed");
  });

  test("returns null when no jobs exist", async () => {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });
    const bookId = await asAdmin.mutation(api.books.create, {
      title: "Empty Book",
      author: "Author",
      slug: "empty-book",
      visibility: "public",
      ownerId: "user_123",
      status: "draft",
    });

    let chapterId: Id<"chapters">;
    await t.run(async (ctx) => {
      chapterId = await ctx.db.insert("chapters", {
        bookId,
        title: "Chapter",
        slug: "chapter",
        order: 0,
        status: "draft",
      });
    });

    const status = await t.query(api.review.getProcessingStatus, {
      chapterId: chapterId!,
    });
    expect(status).toBeNull();
  });
});

describe("updateSection", () => {
  test("modifies section fields", async () => {
    const t = convexTest(schema, modules);
    const { chapterId, asAdmin } = await setupReviewState(t);

    const review = await t.query(api.review.getChapterReview, { chapterId });
    const sectionId = review!.sections[0]._id;

    await asAdmin.mutation(api.review.updateSection, {
      sectionId,
      title: "Updated Title",
      description: "Updated description.",
      markdownContent: "Updated markdown.",
    });

    const updatedReview = await t.query(api.review.getChapterReview, {
      chapterId,
    });
    expect(updatedReview!.sections[0].title).toBe("Updated Title");
    expect(updatedReview!.sections[0].description).toBe(
      "Updated description.",
    );
    expect(updatedReview!.sections[0].markdownContent).toBe(
      "Updated markdown.",
    );
  });

  test("updates only specified fields", async () => {
    const t = convexTest(schema, modules);
    const { chapterId, asAdmin } = await setupReviewState(t);

    const review = await t.query(api.review.getChapterReview, { chapterId });
    const sectionId = review!.sections[0]._id;

    // Only update title
    await asAdmin.mutation(api.review.updateSection, {
      sectionId,
      title: "New Title Only",
    });

    const updatedReview = await t.query(api.review.getChapterReview, {
      chapterId,
    });
    expect(updatedReview!.sections[0].title).toBe("New Title Only");
    // Other fields should be unchanged
    expect(updatedReview!.sections[0].description).toBe(
      "Eudaimonia is the highest good.",
    );
    expect(updatedReview!.sections[0].markdownContent).toBe(
      "Eudaimonia is the highest good.",
    );
  });

  test("throws when section does not exist", async () => {
    const t = convexTest(schema, modules);
    const { chapterId, asAdmin } = await setupReviewState(t);

    const review = await t.query(api.review.getChapterReview, { chapterId });
    const sectionId = review!.sections[0]._id;

    // Remove section first
    await asAdmin.mutation(api.review.removeSection, { sectionId });

    await expect(
      asAdmin.mutation(api.review.updateSection, {
        sectionId,
        title: "Should fail",
      }),
    ).rejects.toThrow("Section not found");
  });
});

describe("updateDefinitionOccurrence", () => {
  test("modifies inContext field", async () => {
    const t = convexTest(schema, modules);
    const { chapterId, asAdmin } = await setupReviewState(t);

    const review = await t.query(api.review.getChapterReview, { chapterId });
    const occurrenceId = review!.sections[0].definitionOccurrences[0]._id;

    await asAdmin.mutation(api.review.updateDefinitionOccurrence, {
      occurrenceId,
      inContext: "Updated in-context explanation.",
    });

    const updatedReview = await t.query(api.review.getChapterReview, {
      chapterId,
    });
    expect(updatedReview!.sections[0].definitionOccurrences[0].inContext).toBe(
      "Updated in-context explanation.",
    );
  });

  test("throws when occurrence does not exist", async () => {
    const t = convexTest(schema, modules);
    const { chapterId, asAdmin } = await setupReviewState(t);

    const review = await t.query(api.review.getChapterReview, { chapterId });
    const occurrenceId = review!.sections[0].definitionOccurrences[0]._id;

    // Remove it first
    await asAdmin.mutation(api.review.removeDefinitionOccurrence, { occurrenceId });

    await expect(
      asAdmin.mutation(api.review.updateDefinitionOccurrence, {
        occurrenceId,
        inContext: "Should fail",
      }),
    ).rejects.toThrow("Definition occurrence not found");
  });
});

describe("updateDefinition", () => {
  test("modifies definition term and description", async () => {
    const t = convexTest(schema, modules);
    const { chapterId, asAdmin } = await setupReviewState(t);

    const review = await t.query(api.review.getChapterReview, { chapterId });
    const definitionId =
      review!.sections[0].definitionOccurrences[0].definition!._id;

    await asAdmin.mutation(api.review.updateDefinition, {
      definitionId,
      term: "Eudaemonia",
      description: "Updated definition of flourishing.",
    });

    const updatedReview = await t.query(api.review.getChapterReview, {
      chapterId,
    });
    expect(
      updatedReview!.sections[0].definitionOccurrences[0].definition!.term,
    ).toBe("Eudaemonia");
    expect(
      updatedReview!.sections[0].definitionOccurrences[0].definition!
        .description,
    ).toBe("Updated definition of flourishing.");
  });
});

describe("removeSection", () => {
  test("deletes the section and cascades to its occurrences", async () => {
    const t = convexTest(schema, modules);
    const { chapterId, asAdmin } = await setupReviewState(t);

    const review = await t.query(api.review.getChapterReview, { chapterId });
    expect(review!.sections).toHaveLength(2);

    const sectionId = review!.sections[0]._id;
    const occurrenceId = review!.sections[0].definitionOccurrences[0]._id;

    await asAdmin.mutation(api.review.removeSection, { sectionId });

    // Should only have 1 section left
    const updatedReview = await t.query(api.review.getChapterReview, {
      chapterId,
    });
    expect(updatedReview!.sections).toHaveLength(1);
    expect(updatedReview!.sections[0].sectionKey).toBe("logos-is-reason");

    // The occurrence should be deleted too
    await t.run(async (ctx) => {
      const occ = await ctx.db.get(occurrenceId);
      expect(occ).toBeNull();
    });
  });

  test("throws when section does not exist", async () => {
    const t = convexTest(schema, modules);
    const { chapterId, asAdmin } = await setupReviewState(t);

    const review = await t.query(api.review.getChapterReview, { chapterId });
    const sectionId = review!.sections[0]._id;

    await asAdmin.mutation(api.review.removeSection, { sectionId });

    // Trying again should throw
    await expect(
      asAdmin.mutation(api.review.removeSection, { sectionId }),
    ).rejects.toThrow("Section not found");
  });
});

describe("removeDefinitionOccurrence", () => {
  test("deletes just the occurrence, not the section or definition", async () => {
    const t = convexTest(schema, modules);
    const { chapterId, asAdmin } = await setupReviewState(t);

    const review = await t.query(api.review.getChapterReview, { chapterId });
    const occurrenceId = review!.sections[0].definitionOccurrences[0]._id;
    const definitionId =
      review!.sections[0].definitionOccurrences[0].definition!._id;

    await asAdmin.mutation(api.review.removeDefinitionOccurrence, { occurrenceId });

    // Section should still exist but with no occurrences
    const updatedReview = await t.query(api.review.getChapterReview, {
      chapterId,
    });
    expect(updatedReview!.sections).toHaveLength(2);
    expect(updatedReview!.sections[0].definitionOccurrences).toHaveLength(0);

    // Definition should still exist in the database
    await t.run(async (ctx) => {
      const def = await ctx.db.get(definitionId);
      expect(def).not.toBeNull();
      expect(def!.term).toBe("Eudaimonia");
    });
  });

  test("throws when occurrence does not exist", async () => {
    const t = convexTest(schema, modules);
    const { chapterId, asAdmin } = await setupReviewState(t);

    const review = await t.query(api.review.getChapterReview, { chapterId });
    const occurrenceId = review!.sections[0].definitionOccurrences[0]._id;

    await asAdmin.mutation(api.review.removeDefinitionOccurrence, { occurrenceId });

    await expect(
      asAdmin.mutation(api.review.removeDefinitionOccurrence, { occurrenceId }),
    ).rejects.toThrow("Definition occurrence not found");
  });
});
