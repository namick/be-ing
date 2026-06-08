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

/** Helper to create a book and chapter for processing tests */
async function setupBookAndChapter(t: ReturnType<typeof convexTest>) {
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

  return { bookId, chapterId: chapterId!, asAdmin };
}

describe("startProcessing", () => {
  test("creates a job and updates chapter status to processing", async () => {
    const t = convexTest(schema, modules);
    const { chapterId, asAdmin } = await setupBookAndChapter(t);

    const jobId = await asAdmin.mutation(api.processing.startProcessing, {
      chapterId,
      requestedBy: "user_123",
    });

    expect(jobId).toBeDefined();

    // Verify the job was created
    await t.run(async (ctx) => {
      const job = await ctx.db.get(jobId);
      expect(job).not.toBeNull();
      expect(job!.status).toBe("pending");
      expect(job!.chapterId).toBe(chapterId);
      expect(job!.requestedBy).toBe("user_123");
      expect(job!.startedAt).toBeDefined();
    });

    // Verify chapter status was updated
    await t.run(async (ctx) => {
      const chapter = await ctx.db.get(chapterId);
      expect(chapter!.status).toBe("processing");
    });
  });
});

describe("saveProcessingResults", () => {
  test("creates sections and definitions from AI output", async () => {
    const t = convexTest(schema, modules);
    const { bookId, chapterId, asAdmin } = await setupBookAndChapter(t);

    const jobId = await asAdmin.mutation(api.processing.startProcessing, {
      chapterId,
      requestedBy: "user_123",
    });

    await t.mutation(api.processing.saveProcessingResults, {
      chapterId,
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
          description: "Definition of Eudaimonia.",
          type: "text",
          occurrences: [
            {
              sectionKey: "eudaimonia-is-the",
              inContext: "Eudaimonia appears in this context.",
              anchorId: "def-eudaimonia",
            },
          ],
        },
        {
          term: "Logos",
          slug: "logos",
          description: "Definition of Logos.",
          type: "text",
          occurrences: [
            {
              sectionKey: "logos-is-reason",
              inContext: "Logos appears in this context.",
              anchorId: "def-logos",
            },
          ],
        },
      ],
    });
    await drainScheduledFunctions(t);

    // Verify sections were created
    const sections = await t.query(api.sections.listByChapter, { chapterId });
    expect(sections).toHaveLength(2);
    expect(sections[0].sectionKey).toBe("eudaimonia-is-the");
    expect(sections[0].order).toBe(0);
    expect(sections[1].sectionKey).toBe("logos-is-reason");
    expect(sections[1].order).toBe(1);

    // Verify definitions were created with occurrences
    const defsSection0 = await t.query(api.definitions.listBySection, {
      sectionId: sections[0]._id,
    });
    expect(defsSection0).toHaveLength(1);
    expect(defsSection0[0].term).toBe("Eudaimonia");
    expect(defsSection0[0].inContext).toBe(
      "Eudaimonia appears in this context.",
    );
    expect(defsSection0[0].anchorId).toBe("def-eudaimonia");

    const defsSection1 = await t.query(api.definitions.listBySection, {
      sectionId: sections[1]._id,
    });
    expect(defsSection1).toHaveLength(1);
    expect(defsSection1[0].term).toBe("Logos");

    // Verify chapter status updated to review
    await t.run(async (ctx) => {
      const chapter = await ctx.db.get(chapterId);
      expect(chapter!.status).toBe("review");
    });

    // Verify job status updated to completed
    await t.run(async (ctx) => {
      const job = await ctx.db.get(jobId);
      expect(job!.status).toBe("completed");
      expect(job!.completedAt).toBeDefined();
    });
  });
});

describe("approveChapter", () => {
  test("transitions chapter status to published", async () => {
    const t = convexTest(schema, modules);
    const { bookId, chapterId, asAdmin } = await setupBookAndChapter(t);

    // Go through the processing flow to reach "review" status
    const jobId = await asAdmin.mutation(api.processing.startProcessing, {
      chapterId,
      requestedBy: "user_123",
    });

    await t.mutation(api.processing.saveProcessingResults, {
      chapterId,
      jobId,
      bookId,
      sections: [
        {
          sectionKey: "section-1",
          title: "Section 1",
          description: "Content.",
          markdownContent: "Content.",
        },
      ],
      definitions: [],
    });
    await drainScheduledFunctions(t);

    // Now chapter should be in "review" status
    await t.run(async (ctx) => {
      const chapter = await ctx.db.get(chapterId);
      expect(chapter!.status).toBe("review");
    });

    // Approve it
    await asAdmin.mutation(api.processing.approveChapter, { chapterId });

    await t.run(async (ctx) => {
      const chapter = await ctx.db.get(chapterId);
      expect(chapter!.status).toBe("published");
    });
  });
});

describe("rejectChapter", () => {
  test("removes generated content and resets chapter to draft", async () => {
    const t = convexTest(schema, modules);
    const { bookId, chapterId, asAdmin } = await setupBookAndChapter(t);

    const jobId = await asAdmin.mutation(api.processing.startProcessing, {
      chapterId,
      requestedBy: "user_123",
    });

    await t.mutation(api.processing.saveProcessingResults, {
      chapterId,
      jobId,
      bookId,
      sections: [
        {
          sectionKey: "section-1",
          title: "Section 1",
          description: "Content.",
          markdownContent: "Content.",
        },
      ],
      definitions: [
        {
          term: "TestTerm",
          slug: "testterm",
          description: "A test term.",
          type: "text",
          occurrences: [
            {
              sectionKey: "section-1",
              inContext: "TestTerm in context.",
              anchorId: "def-testterm",
            },
          ],
        },
      ],
    });
    await drainScheduledFunctions(t);

    // Verify content exists before rejection
    const sectionsBefore = await t.query(api.sections.listByChapter, {
      chapterId,
    });
    expect(sectionsBefore).toHaveLength(1);

    const defsBefore = await t.query(api.definitions.listBySection, {
      sectionId: sectionsBefore[0]._id,
    });
    expect(defsBefore).toHaveLength(1);

    // Reject the chapter
    await asAdmin.mutation(api.processing.rejectChapter, { chapterId });

    // Verify sections are deleted
    const sectionsAfter = await t.query(api.sections.listByChapter, {
      chapterId,
    });
    expect(sectionsAfter).toHaveLength(0);

    // Verify chapter is back to draft
    await t.run(async (ctx) => {
      const chapter = await ctx.db.get(chapterId);
      expect(chapter!.status).toBe("draft");
    });

    // Verify definitions with no remaining occurrences are deleted
    await t.run(async (ctx) => {
      const defs = await ctx.db
        .query("definitions")
        .withIndex("by_book", (q) => q.eq("bookId", bookId))
        .collect();
      expect(defs).toHaveLength(0);
    });
  });
});
