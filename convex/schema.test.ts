import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const modules = import.meta.glob("./**/*.ts");

describe("books", () => {
  test("create and list published public books", async () => {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });

    // Create a published public book
    await asAdmin.mutation(api.books.create, {
      title: "The Republic",
      author: "Plato",
      slug: "the-republic",
      visibility: "public",
      ownerId: "user_123",
      status: "published",
      era: "Ancient",
      region: "Western",
    });

    const books = await t.query(api.books.list, {});
    expect(books).toHaveLength(1);
    expect(books[0].title).toBe("The Republic");
    expect(books[0].slug).toBe("the-republic");
  });

  test("private books do not appear in public list", async () => {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });

    // Create a private book
    await asAdmin.mutation(api.books.create, {
      title: "Private Notes",
      author: "Author",
      slug: "private-notes",
      visibility: "private",
      ownerId: "user_123",
      status: "published",
    });

    // Create a public but draft book
    await asAdmin.mutation(api.books.create, {
      title: "Draft Book",
      author: "Author",
      slug: "draft-book",
      visibility: "public",
      ownerId: "user_123",
      status: "draft",
    });

    // Create a public published book
    await asAdmin.mutation(api.books.create, {
      title: "Public Book",
      author: "Author",
      slug: "public-book",
      visibility: "public",
      ownerId: "user_123",
      status: "published",
    });

    const books = await t.query(api.books.list, {});
    expect(books).toHaveLength(1);
    expect(books[0].title).toBe("Public Book");
  });

  test("getBySlug returns the correct book", async () => {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });

    await asAdmin.mutation(api.books.create, {
      title: "Meditations",
      author: "Marcus Aurelius",
      slug: "meditations",
      visibility: "public",
      ownerId: "user_456",
      status: "published",
    });

    const book = await t.query(api.books.getBySlug, { slug: "meditations" });
    expect(book).not.toBeNull();
    expect(book!.title).toBe("Meditations");
    expect(book!.author).toBe("Marcus Aurelius");
  });

  test("getBySlug returns null for nonexistent slug", async () => {
    const t = convexTest(schema, modules);

    const book = await t.query(api.books.getBySlug, {
      slug: "does-not-exist",
    });
    expect(book).toBeNull();
  });
});

describe("chapters", () => {
  test("chapters are returned in order", async () => {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });

    const bookId = await asAdmin.mutation(api.books.create, {
      title: "Test Book",
      author: "Author",
      slug: "test-book",
      visibility: "public",
      ownerId: "user_123",
      status: "published",
    });

    // Insert chapters out of order
    await t.run(async (ctx) => {
      await ctx.db.insert("chapters", {
        bookId,
        title: "Chapter 3",
        slug: "chapter-3",
        order: 3,
        status: "published",
      });
      await ctx.db.insert("chapters", {
        bookId,
        title: "Chapter 1",
        slug: "chapter-1",
        order: 1,
        status: "published",
      });
      await ctx.db.insert("chapters", {
        bookId,
        title: "Chapter 2",
        slug: "chapter-2",
        order: 2,
        status: "published",
      });
    });

    const chapters = await t.query(api.chapters.listByBook, { bookId });
    expect(chapters).toHaveLength(3);
    expect(chapters[0].title).toBe("Chapter 1");
    expect(chapters[1].title).toBe("Chapter 2");
    expect(chapters[2].title).toBe("Chapter 3");
  });

  test("getBySlug returns the correct chapter", async () => {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });

    const bookId = await asAdmin.mutation(api.books.create, {
      title: "Test Book",
      author: "Author",
      slug: "test-book",
      visibility: "public",
      ownerId: "user_123",
      status: "published",
    });

    await t.run(async (ctx) => {
      await ctx.db.insert("chapters", {
        bookId,
        title: "Introduction",
        slug: "introduction",
        order: 1,
        status: "published",
      });
    });

    const chapter = await t.query(api.chapters.getBySlug, {
      bookId,
      slug: "introduction",
    });
    expect(chapter).not.toBeNull();
    expect(chapter!.title).toBe("Introduction");
  });
});

describe("sections", () => {
  test("sections are returned in order", async () => {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });

    const bookId = await asAdmin.mutation(api.books.create, {
      title: "Test Book",
      author: "Author",
      slug: "test-book",
      visibility: "public",
      ownerId: "user_123",
      status: "published",
    });

    let chapterId: Id<"chapters">;
    await t.run(async (ctx) => {
      chapterId = await ctx.db.insert("chapters", {
        bookId,
        title: "Chapter 1",
        slug: "chapter-1",
        order: 1,
        status: "published",
      });

      // Insert sections out of order
      await ctx.db.insert("sections", {
        chapterId,
        sectionKey: "section-c",
        title: "Third Section",
        markdownContent: "Content C",
        order: 3,
      });
      await ctx.db.insert("sections", {
        chapterId,
        sectionKey: "section-a",
        title: "First Section",
        markdownContent: "Content A",
        order: 1,
      });
      await ctx.db.insert("sections", {
        chapterId,
        sectionKey: "section-b",
        title: "Second Section",
        markdownContent: "Content B",
        order: 2,
      });
    });

    const sections = await t.query(api.sections.listByChapter, { chapterId });
    expect(sections).toHaveLength(3);
    expect(sections[0].title).toBe("First Section");
    expect(sections[1].title).toBe("Second Section");
    expect(sections[2].title).toBe("Third Section");
  });
});

describe("definitions", () => {
  test("definition occurrences correctly join with definitions", async () => {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });

    const bookId = await asAdmin.mutation(api.books.create, {
      title: "Test Book",
      author: "Author",
      slug: "test-book",
      visibility: "public",
      ownerId: "user_123",
      status: "published",
    });

    let sectionId: Id<"sections">;
    await t.run(async (ctx) => {
      const chapterId = await ctx.db.insert("chapters", {
        bookId,
        title: "Chapter 1",
        slug: "chapter-1",
        order: 1,
        status: "published",
      });

      sectionId = await ctx.db.insert("sections", {
        chapterId,
        sectionKey: "section-1",
        title: "Section 1",
        markdownContent: "Some content about **eudaimonia** and **logos**.",
        order: 1,
      });

      const defEudaimonia = await ctx.db.insert("definitions", {
        term: "Eudaimonia",
        slug: "eudaimonia",
        description: "A state of flourishing or well-being.",
        type: "text",
        bookId,
      });

      const defLogos = await ctx.db.insert("definitions", {
        term: "Logos",
        slug: "logos",
        description: "Reason, word, or principle of order.",
        type: "text",
        bookId,
      });

      await ctx.db.insert("definitionOccurrences", {
        definitionId: defEudaimonia,
        sectionId,
        inContext: "the pursuit of eudaimonia as the highest good",
        anchorId: "def-eudaimonia-1",
      });

      await ctx.db.insert("definitionOccurrences", {
        definitionId: defLogos,
        sectionId,
        inContext: "through logos we understand the cosmos",
        anchorId: "def-logos-1",
      });
    });

    const definitions = await t.query(api.definitions.listBySection, {
      sectionId,
    });
    expect(definitions).toHaveLength(2);

    const terms = definitions.map((d) => d.term).sort();
    expect(terms).toEqual(["Eudaimonia", "Logos"]);

    const eudaimonia = definitions.find((d) => d.term === "Eudaimonia");
    expect(eudaimonia).toBeDefined();
    expect(eudaimonia!.description).toBe(
      "A state of flourishing or well-being.",
    );
    expect(eudaimonia!.inContext).toBe(
      "the pursuit of eudaimonia as the highest good",
    );
    expect(eudaimonia!.anchorId).toBe("def-eudaimonia-1");
  });

  test("listBySection returns empty array when no occurrences", async () => {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });

    const bookId = await asAdmin.mutation(api.books.create, {
      title: "Test Book",
      author: "Author",
      slug: "test-book",
      visibility: "public",
      ownerId: "user_123",
      status: "published",
    });

    let sectionId: Id<"sections">;
    await t.run(async (ctx) => {
      const chapterId = await ctx.db.insert("chapters", {
        bookId,
        title: "Chapter 1",
        slug: "chapter-1",
        order: 1,
        status: "published",
      });

      sectionId = await ctx.db.insert("sections", {
        chapterId,
        sectionKey: "empty-section",
        title: "Empty Section",
        markdownContent: "No definitions here.",
        order: 1,
      });
    });

    const definitions = await t.query(api.definitions.listBySection, {
      sectionId,
    });
    expect(definitions).toHaveLength(0);
  });
});
