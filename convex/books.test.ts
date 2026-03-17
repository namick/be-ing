import { describe, test, expect } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.ts");

describe("books", () => {
  function setup() {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });
    return { t, asAdmin };
  }

  describe("listAll", () => {
    test("returns books of all statuses", async () => {
      const { t, asAdmin } = setup();

      // Create books with different statuses
      await asAdmin.mutation(api.books.create, {
        title: "Draft Book",
        author: "Author A",
        slug: "draft-book",
        visibility: "public",
        ownerId: "test",
        status: "draft",
      });
      await asAdmin.mutation(api.books.create, {
        title: "Published Book",
        author: "Author B",
        slug: "published-book",
        visibility: "public",
        ownerId: "test",
        status: "published",
      });
      await asAdmin.mutation(api.books.create, {
        title: "Review Book",
        author: "Author C",
        slug: "review-book",
        visibility: "private",
        ownerId: "test",
        status: "review",
      });

      const allBooks = await t.query(api.books.listAll);
      expect(allBooks).toHaveLength(3);

      const statuses = allBooks.map((b) => b.status).sort();
      expect(statuses).toEqual(["draft", "published", "review"]);
    });

    test("returns empty array when no books exist", async () => {
      const { t } = setup();
      const allBooks = await t.query(api.books.listAll);
      expect(allBooks).toHaveLength(0);
    });
  });

  describe("list (published only)", () => {
    test("returns only public+published books", async () => {
      const { t, asAdmin } = setup();

      await asAdmin.mutation(api.books.create, {
        title: "Draft Book",
        author: "Author A",
        slug: "draft-book",
        visibility: "public",
        ownerId: "test",
        status: "draft",
      });
      await asAdmin.mutation(api.books.create, {
        title: "Published Book",
        author: "Author B",
        slug: "published-book",
        visibility: "public",
        ownerId: "test",
        status: "published",
      });
      await asAdmin.mutation(api.books.create, {
        title: "Private Published",
        author: "Author C",
        slug: "private-published",
        visibility: "private",
        ownerId: "test",
        status: "published",
      });

      const publicBooks = await t.query(api.books.list);
      expect(publicBooks).toHaveLength(1);
      expect(publicBooks[0].title).toBe("Published Book");
    });
  });

  describe("update", () => {
    test("modifies book fields", async () => {
      const { t, asAdmin } = setup();

      const bookId = await asAdmin.mutation(api.books.create, {
        title: "Original Title",
        author: "Original Author",
        slug: "original-title",
        visibility: "public",
        ownerId: "test",
        status: "draft",
      });

      await asAdmin.mutation(api.books.update, {
        bookId,
        title: "Updated Title",
        status: "published",
      });

      const book = await t.query(api.books.getById, { bookId });
      expect(book).not.toBeNull();
      expect(book!.title).toBe("Updated Title");
      expect(book!.status).toBe("published");
      // Unchanged fields should stay the same
      expect(book!.author).toBe("Original Author");
      expect(book!.slug).toBe("original-title");
    });

    test("throws when book does not exist", async () => {
      const { asAdmin } = setup();

      // Create and delete a book to get a valid-format but non-existent ID
      const bookId = await asAdmin.mutation(api.books.create, {
        title: "Temp",
        author: "Temp",
        slug: "temp",
        visibility: "public",
        ownerId: "test",
        status: "draft",
      });
      await asAdmin.mutation(api.books.remove, { bookId });

      await expect(
        asAdmin.mutation(api.books.update, { bookId, title: "New Title" }),
      ).rejects.toThrow("Book not found");
    });
  });

  describe("remove", () => {
    test("deletes book and cascades to chapters and sections", async () => {
      const { t, asAdmin } = setup();

      const bookId = await asAdmin.mutation(api.books.create, {
        title: "To Delete",
        author: "Author",
        slug: "to-delete",
        visibility: "public",
        ownerId: "test",
        status: "draft",
      });

      const chapterId = await asAdmin.mutation(api.chapters.create, {
        bookId,
        title: "Chapter 1",
        slug: "chapter-1",
        order: 0,
        rawText: "Some text",
      });

      // Delete the book
      await asAdmin.mutation(api.books.remove, { bookId });

      // Book should be gone
      const book = await t.query(api.books.getById, { bookId });
      expect(book).toBeNull();

      // Chapter should be gone
      const chapters = await t.query(api.chapters.listByBook, { bookId });
      expect(chapters).toHaveLength(0);
    });
  });
});

describe("chapters", () => {
  function setup() {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });
    return { t, asAdmin };
  }

  async function createTestBook(asAdmin: ReturnType<typeof convexTest>["withIdentity"]) {
    return await asAdmin.mutation(api.books.create, {
      title: "Test Book",
      author: "Test Author",
      slug: "test-book",
      visibility: "public",
      ownerId: "test",
      status: "draft",
    });
  }

  describe("create", () => {
    test("creates a chapter with default draft status", async () => {
      const { t, asAdmin } = setup();
      const bookId = await createTestBook(asAdmin);

      const chapterId = await asAdmin.mutation(api.chapters.create, {
        bookId,
        title: "Chapter One",
        slug: "chapter-one",
        order: 0,
      });

      const chapters = await t.query(api.chapters.listByBook, { bookId });
      expect(chapters).toHaveLength(1);
      expect(chapters[0].title).toBe("Chapter One");
      expect(chapters[0].status).toBe("draft");
      expect(chapters[0].slug).toBe("chapter-one");
    });

    test("creates a chapter with raw text", async () => {
      const { t, asAdmin } = setup();
      const bookId = await createTestBook(asAdmin);

      await asAdmin.mutation(api.chapters.create, {
        bookId,
        title: "Chapter with Text",
        slug: "chapter-with-text",
        order: 1,
        rawText: "This is the chapter content.",
      });

      const chapters = await t.query(api.chapters.listByBook, { bookId });
      expect(chapters).toHaveLength(1);
      expect(chapters[0].rawText).toBe("This is the chapter content.");
    });

    test("throws when book does not exist", async () => {
      const { asAdmin } = setup();
      const bookId = await createTestBook(asAdmin);
      await asAdmin.mutation(api.books.remove, { bookId });

      await expect(
        asAdmin.mutation(api.chapters.create, {
          bookId,
          title: "Orphan Chapter",
          slug: "orphan",
          order: 0,
        }),
      ).rejects.toThrow("Book not found");
    });
  });

  describe("updateStatus", () => {
    test("transitions chapter status", async () => {
      const { t, asAdmin } = setup();
      const bookId = await createTestBook(asAdmin);

      const chapterId = await asAdmin.mutation(api.chapters.create, {
        bookId,
        title: "Status Test",
        slug: "status-test",
        order: 0,
      });

      // draft -> processing
      await asAdmin.mutation(api.chapters.updateStatus, {
        chapterId,
        status: "processing",
      });

      let chapters = await t.query(api.chapters.listByBook, { bookId });
      expect(chapters[0].status).toBe("processing");

      // processing -> review
      await asAdmin.mutation(api.chapters.updateStatus, {
        chapterId,
        status: "review",
      });

      chapters = await t.query(api.chapters.listByBook, { bookId });
      expect(chapters[0].status).toBe("review");

      // review -> published
      await asAdmin.mutation(api.chapters.updateStatus, {
        chapterId,
        status: "published",
      });

      chapters = await t.query(api.chapters.listByBook, { bookId });
      expect(chapters[0].status).toBe("published");
    });

    test("throws when chapter does not exist", async () => {
      const { asAdmin } = setup();
      const bookId = await createTestBook(asAdmin);
      const chapterId = await asAdmin.mutation(api.chapters.create, {
        bookId,
        title: "Temp",
        slug: "temp",
        order: 0,
      });

      // Delete the book (cascades to chapter)
      await asAdmin.mutation(api.books.remove, { bookId });

      await expect(
        asAdmin.mutation(api.chapters.updateStatus, {
          chapterId,
          status: "published",
        }),
      ).rejects.toThrow("Chapter not found");
    });
  });

  describe("update", () => {
    test("updates chapter fields", async () => {
      const { t, asAdmin } = setup();
      const bookId = await createTestBook(asAdmin);

      const chapterId = await asAdmin.mutation(api.chapters.create, {
        bookId,
        title: "Original",
        slug: "original",
        order: 0,
      });

      await asAdmin.mutation(api.chapters.update, {
        chapterId,
        title: "Updated Title",
        order: 5,
      });

      const chapters = await t.query(api.chapters.listByBook, { bookId });
      expect(chapters[0].title).toBe("Updated Title");
      expect(chapters[0].order).toBe(5);
      expect(chapters[0].slug).toBe("original"); // unchanged
    });
  });
});
