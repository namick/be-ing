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

async function drain(t: ReturnType<typeof convexTest>) {
  await t.finishAllScheduledFunctions(() => vi.runAllTimers());
}

type ChapterSpec = {
  chapterType?: "content" | "frontmatter" | "backmatter";
  status?: "draft" | "processing" | "review" | "published";
  /** One entry per section: the definition terms that occur in it. */
  sections: string[][];
};

/**
 * Build a book from a compact spec. Definitions are shared across the whole
 * book by term; a term ending in "!" gets a real description, anything else
 * gets a description echoing the term (which is what "undefined" means here).
 */
async function seedBook(
  t: ReturnType<typeof convexTest>,
  slug: string,
  chapters: ChapterSpec[],
) {
  return await t.run(async (ctx) => {
    const bookId = await ctx.db.insert("books", {
      title: slug,
      author: "Author",
      slug,
      visibility: "public",
      ownerId: "user_1",
      status: "draft",
    });

    const definitionIds = new Map<string, Id<"definitions">>();
    async function definitionFor(term: string) {
      const existing = definitionIds.get(term);
      if (existing) return existing;
      const defined = term.endsWith("!");
      const id = await ctx.db.insert("definitions", {
        term,
        slug: term.replace(/\W+/g, "-").toLowerCase(),
        description: defined ? `A real description of ${term}` : term,
        type: "text",
      });
      definitionIds.set(term, id);
      return id;
    }

    for (const [chapterIndex, spec] of chapters.entries()) {
      const chapterId = await ctx.db.insert("chapters", {
        bookId,
        title: `Chapter ${chapterIndex}`,
        slug: `chapter-${chapterIndex}`,
        order: chapterIndex,
        status: spec.status ?? "draft",
        chapterType: spec.chapterType,
      });

      for (const [sectionIndex, terms] of spec.sections.entries()) {
        const sectionId = await ctx.db.insert("sections", {
          chapterId,
          sectionKey: `${chapterIndex}.${sectionIndex}`,
          markdownContent: "content",
          order: sectionIndex,
        });

        for (const term of terms) {
          await ctx.db.insert("definitionOccurrences", {
            definitionId: await definitionFor(term),
            sectionId,
            inContext: term,
            anchorId: `${chapterIndex}-${sectionIndex}-${term}`,
          });
        }
      }
    }

    return bookId;
  });
}

async function statsFor(t: ReturnType<typeof convexTest>, bookId: Id<"books">) {
  return await t.run(async (ctx) => (await ctx.db.get(bookId))!.stats ?? null);
}

/** Section stats keyed by sectionKey, for asserting the per-section patches. */
async function sectionStats(t: ReturnType<typeof convexTest>, bookId: Id<"books">) {
  return await t.run(async (ctx) => {
    const chapters = await ctx.db
      .query("chapters")
      .withIndex("by_book_order", (q) => q.eq("bookId", bookId))
      .collect();
    const out: Record<string, { definitionCount?: number; definedCount?: number }> = {};
    for (const chapter of chapters) {
      const sections = await ctx.db
        .query("sections")
        .withIndex("by_chapter_order", (q) => q.eq("chapterId", chapter._id))
        .collect();
      for (const section of sections) {
        out[section.sectionKey] = {
          definitionCount: section.definitionCount,
          definedCount: section.definedCount,
        };
      }
    }
    return out;
  });
}

/** Scratch rows left behind after a job should always be zero. */
async function scratchRowCounts(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => ({
    jobs: (await ctx.db.query("statsJobs").collect()).length,
    shards: (await ctx.db.query("statsJobDefinitions").collect()).length,
  }));
}

describe("recalculateBookStats", () => {
  test("counts chapters, sections and unique definitions", async () => {
    const t = convexTest(schema, modules);
    const bookId = await seedBook(t, "small-book", [
      { chapterType: "frontmatter", sections: [["preface"]] },
      { status: "published", sections: [["being!", "logos!"], ["being!"]] },
      { status: "draft", sections: [["being!", "flux"]] },
    ]);

    await t.mutation(api.stats.recalculateBookStats, { bookId });
    await drain(t);

    expect(await statsFor(t, bookId)).toEqual({
      chapterCount: 3,
      contentChapterCount: 2,
      completedChapterCount: 1,
      sectionCount: 3,
      completedSectionCount: 2,
      // "preface" sits in a frontmatter chapter and is not counted at all.
      definitionCount: 3,
      definedCount: 2,
    });
  });

  test("patches per-section definition counts", async () => {
    const t = convexTest(schema, modules);
    const bookId = await seedBook(t, "sections-book", [
      { sections: [["being!", "logos!", "flux"], [], ["being!"]] },
      { chapterType: "backmatter", sections: [["index"]] },
    ]);

    await t.mutation(api.stats.recalculateBookStats, { bookId });
    await drain(t);

    expect(await sectionStats(t, bookId)).toEqual({
      "0.0": { definitionCount: 3, definedCount: 2 },
      "0.1": { definitionCount: 0, definedCount: 0 },
      "0.2": { definitionCount: 1, definedCount: 1 },
      // Sections of non-content chapters are left untouched.
      "1.0": { definitionCount: undefined, definedCount: undefined },
    });
  });

  test("counts a definition once per section however often it occurs", async () => {
    const t = convexTest(schema, modules);
    const bookId = await seedBook(t, "repeats-book", [
      { sections: [["being!", "being!", "being!", "logos!"]] },
    ]);

    await t.mutation(api.stats.recalculateBookStats, { bookId });
    await drain(t);

    expect(await sectionStats(t, bookId)).toEqual({
      "0.0": { definitionCount: 2, definedCount: 2 },
    });
    expect((await statsFor(t, bookId))!.definitionCount).toBe(2);
  });

  test("cleans up its scratch rows", async () => {
    const t = convexTest(schema, modules);
    const bookId = await seedBook(t, "cleanup-book", [
      { sections: [["being!"]] },
    ]);

    await t.mutation(api.stats.recalculateBookStats, { bookId });
    await drain(t);

    expect(await scratchRowCounts(t)).toEqual({ jobs: 0, shards: 0 });
  });

  test("does nothing for a book that no longer exists", async () => {
    const t = convexTest(schema, modules);
    const bookId = await seedBook(t, "deleted-book", [
      { sections: [["being!"]] },
    ]);

    await t.mutation(api.stats.recalculateBookStats, { bookId });
    await t.run(async (ctx) => ctx.db.delete(bookId));
    await drain(t);

    expect(await scratchRowCounts(t)).toEqual({ jobs: 0, shards: 0 });
  });
});

describe("recalculateBookStats across chunks", () => {
  // Big enough to exhaust the per-run chapter and section budgets, so the job
  // has to resume from its cursors — both between chapters and mid-chapter.
  const CHAPTERS = 30;
  const SECTIONS_PER_CHAPTER = 12;

  async function seedLargeBook(t: ReturnType<typeof convexTest>) {
    const chapters: ChapterSpec[] = [];
    for (let c = 0; c < CHAPTERS; c++) {
      const sections: string[][] = [];
      for (let s = 0; s < SECTIONS_PER_CHAPTER; s++) {
        // "shared!" spans every section; the rest are unique to the section.
        sections.push([
          "shared!",
          `term-${c}-${s}!`,
          `undefined-term-${c}-${s}`,
        ]);
      }
      chapters.push({ status: "published", sections });
    }
    return await seedBook(t, "large-book", chapters);
  }

  test("totals match a single logical pass", async () => {
    const t = convexTest(schema, modules);
    const bookId = await seedLargeBook(t);
    const sections = CHAPTERS * SECTIONS_PER_CHAPTER;

    await t.mutation(api.stats.recalculateBookStats, { bookId });

    // Run just the first chunk. It has to stop partway and leave the book's
    // aggregate alone, or the rest of this test proves nothing about chunking.
    vi.runAllTimers();
    await t.finishInProgressScheduledFunctions();
    const midJob = await t.run(async (ctx) => ctx.db.query("statsJobs").first());
    expect(midJob).not.toBeNull();
    expect(midJob!.sectionCount).toBeGreaterThan(0);
    expect(midJob!.sectionCount).toBeLessThan(sections);
    expect(await statsFor(t, bookId)).toBeNull();

    await drain(t);

    expect(await statsFor(t, bookId)).toEqual({
      chapterCount: CHAPTERS,
      contentChapterCount: CHAPTERS,
      completedChapterCount: CHAPTERS,
      sectionCount: sections,
      completedSectionCount: sections,
      // One shared term plus two per section.
      definitionCount: 1 + sections * 2,
      definedCount: 1 + sections,
    });
    expect(await scratchRowCounts(t)).toEqual({ jobs: 0, shards: 0 });
  });

  test("patches every section exactly once", async () => {
    const t = convexTest(schema, modules);
    const bookId = await seedLargeBook(t);

    await t.mutation(api.stats.recalculateBookStats, { bookId });
    await drain(t);

    const stats = Object.values(await sectionStats(t, bookId));
    expect(stats).toHaveLength(CHAPTERS * SECTIONS_PER_CHAPTER);
    expect(
      stats.every((s) => s.definitionCount === 3 && s.definedCount === 2),
    ).toBe(true);
  });
});

describe("recalculateBookStats with duplicate order values", () => {
  // Nothing enforces distinct `order` values, and the walk resumes by order, so
  // documents sharing one must still be counted exactly once each.
  test("counts chapters that share an order", async () => {
    const t = convexTest(schema, modules);
    const bookId = await t.run(async (ctx) => {
      const bookId = await ctx.db.insert("books", {
        title: "Tied chapters",
        author: "Author",
        slug: "tied-chapters",
        visibility: "public",
        ownerId: "user_1",
        status: "draft",
      });
      for (let i = 0; i < 4; i++) {
        const chapterId = await ctx.db.insert("chapters", {
          bookId,
          title: `Chapter ${i}`,
          slug: `chapter-${i}`,
          order: 0, // every chapter claims the same position
          status: "draft",
        });
        await ctx.db.insert("sections", {
          chapterId,
          sectionKey: `${i}.0`,
          markdownContent: "content",
          order: 0,
        });
      }
      return bookId;
    });

    await t.mutation(api.stats.recalculateBookStats, { bookId });
    await drain(t);

    expect(await statsFor(t, bookId)).toMatchObject({
      chapterCount: 4,
      contentChapterCount: 4,
      sectionCount: 4,
    });
  });

  test("counts sections that share an order across a page boundary", async () => {
    const t = convexTest(schema, modules);
    // More sections than fit in one page, all claiming order 0, so the walk has
    // to resume in the middle of the tied group.
    const SECTIONS = 60;
    const bookId = await t.run(async (ctx) => {
      const bookId = await ctx.db.insert("books", {
        title: "Tied sections",
        author: "Author",
        slug: "tied-sections",
        visibility: "public",
        ownerId: "user_1",
        status: "draft",
      });
      const chapterId = await ctx.db.insert("chapters", {
        bookId,
        title: "Chapter 0",
        slug: "chapter-0",
        order: 0,
        status: "published",
      });
      for (let i = 0; i < SECTIONS; i++) {
        await ctx.db.insert("sections", {
          chapterId,
          sectionKey: `0.${i}`,
          markdownContent: "content",
          order: 0,
        });
      }
      return bookId;
    });

    await t.mutation(api.stats.recalculateBookStats, { bookId });
    await drain(t);

    expect(await statsFor(t, bookId)).toMatchObject({
      sectionCount: SECTIONS,
      completedSectionCount: SECTIONS,
    });
    expect(Object.keys(await sectionStats(t, bookId))).toHaveLength(SECTIONS);
  });
});

describe("recalculateBookStats concurrency", () => {
  test("coalesces a request made while a job is running", async () => {
    const t = convexTest(schema, modules);
    const bookId = await seedBook(t, "coalesce-book", [
      { status: "published", sections: [["being!", "logos!"]] },
    ]);

    await t.mutation(api.stats.recalculateBookStats, { bookId });
    await t.mutation(api.stats.recalculateBookStats, { bookId });

    const jobs = await t.run(async (ctx) =>
      ctx.db.query("statsJobs").collect(),
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0].restartRequested).toBe(true);

    await drain(t);

    expect(await statsFor(t, bookId)).toMatchObject({
      sectionCount: 1,
      definitionCount: 2,
      definedCount: 2,
    });
    expect(await scratchRowCounts(t)).toEqual({ jobs: 0, shards: 0 });
  });

  test("picks up data that changed after the job started", async () => {
    const t = convexTest(schema, modules);
    const bookId = await seedBook(t, "restart-book", [
      { sections: [["being!"]] },
    ]);

    await t.mutation(api.stats.recalculateBookStats, { bookId });

    // Add a chapter, then ask again while the first pass is still queued.
    await t.run(async (ctx) => {
      const chapterId = await ctx.db.insert("chapters", {
        bookId,
        title: "Chapter 1",
        slug: "chapter-1",
        order: 1,
        status: "draft",
      });
      await ctx.db.insert("sections", {
        chapterId,
        sectionKey: "1.0",
        markdownContent: "content",
        order: 0,
      });
    });
    await t.mutation(api.stats.recalculateBookStats, { bookId });
    await drain(t);

    expect(await statsFor(t, bookId)).toMatchObject({
      chapterCount: 2,
      sectionCount: 2,
    });
  });

  test("takes over a job whose chunk never ran", async () => {
    const t = convexTest(schema, modules);
    const bookId = await seedBook(t, "stalled-book", [
      { sections: [["being!", "logos!"]] },
    ]);

    // A job row left behind by a run that died, old enough to be abandoned.
    await t.run(async (ctx) => {
      await ctx.db.insert("statsJobs", {
        bookId,
        chapterCursor: { order: null, skip: 0 },
        sectionCursor: { order: null, skip: 0 },
        chapterCount: 99,
        contentChapterCount: 99,
        completedChapterCount: 99,
        sectionCount: 99,
        completedSectionCount: 99,
        restartRequested: false,
        updatedAt: Date.now() - 60 * 60 * 1000,
      });
    });

    await t.mutation(api.stats.recalculateBookStats, { bookId });
    await drain(t);

    expect(await statsFor(t, bookId)).toMatchObject({
      chapterCount: 1,
      sectionCount: 1,
      definitionCount: 2,
    });
    expect(await scratchRowCounts(t)).toEqual({ jobs: 0, shards: 0 });
  });
});

describe("recalculateAllBookStats", () => {
  test("recalculates every book", async () => {
    const t = convexTest(schema, modules);
    const first = await seedBook(t, "book-a", [{ sections: [["being!"]] }]);
    const second = await seedBook(t, "book-b", [
      { sections: [["logos!"], ["flux"]] },
    ]);

    await t.mutation(api.stats.recalculateAllBookStats, {});
    await drain(t);

    expect(await statsFor(t, first)).toMatchObject({ sectionCount: 1 });
    expect(await statsFor(t, second)).toMatchObject({
      sectionCount: 2,
      definitionCount: 2,
      definedCount: 1,
    });
    expect(await scratchRowCounts(t)).toEqual({ jobs: 0, shards: 0 });
  });
});
