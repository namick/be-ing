import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.ts");

describe("userBooks", () => {
  describe("listMyBooks", () => {
    test("returns empty array when not authenticated", async () => {
      const t = convexTest(schema, modules);

      const books = await t.query(api.userBooks.listMyBooks, {});
      expect(books).toEqual([]);
    });

    test("returns only the authenticated user's private books", async () => {
      const t = convexTest(schema, modules);

      // Create a private book owned by user_1
      const asUser1 = t.withIdentity({ subject: "user_1" });
      await asUser1.mutation(api.userBooks.createMyBook, {
        title: "My Private Book",
        author: "Author One",
        slug: "my-private-book",
      });

      // Create a private book owned by user_2
      const asUser2 = t.withIdentity({ subject: "user_2" });
      await asUser2.mutation(api.userBooks.createMyBook, {
        title: "Other User Book",
        author: "Author Two",
        slug: "other-user-book",
      });

      // Create a public book owned by user_1 (via books.create, requires admin)
      const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });
      await asAdmin.mutation(api.books.create, {
        title: "Public Book",
        author: "Author One",
        slug: "public-book",
        visibility: "public",
        ownerId: "user_1",
        status: "published",
      });

      // user_1 should only see their private book
      const user1Books = await asUser1.query(api.userBooks.listMyBooks, {});
      expect(user1Books).toHaveLength(1);
      expect(user1Books[0].title).toBe("My Private Book");
      expect(user1Books[0].chapterCount).toBe(0);

      // user_2 should only see their private book
      const user2Books = await asUser2.query(api.userBooks.listMyBooks, {});
      expect(user2Books).toHaveLength(1);
      expect(user2Books[0].title).toBe("Other User Book");
    });
  });

  describe("createMyBook", () => {
    test("creates a private draft book for the authenticated user", async () => {
      const t = convexTest(schema, modules);
      const asUser = t.withIdentity({ subject: "user_1" });

      const bookId = await asUser.mutation(api.userBooks.createMyBook, {
        title: "Meditations",
        author: "Marcus Aurelius",
        slug: "meditations",
        description: "A collection of personal writings",
      });

      // Verify the book was created with the right properties
      const book = await t.run(async (ctx) => {
        return await ctx.db.get(bookId);
      });

      expect(book).not.toBeNull();
      expect(book!.title).toBe("Meditations");
      expect(book!.author).toBe("Marcus Aurelius");
      expect(book!.slug).toBe("meditations");
      expect(book!.description).toBe("A collection of personal writings");
      expect(book!.visibility).toBe("private");
      expect(book!.status).toBe("draft");
      expect(book!.ownerId).toBe("user_1");
    });

    test("throws when not authenticated", async () => {
      const t = convexTest(schema, modules);

      await expect(
        t.mutation(api.userBooks.createMyBook, {
          title: "Test",
          author: "Test",
          slug: "test",
        }),
      ).rejects.toThrow("Not authenticated");
    });
  });

  describe("addChapter", () => {
    test("creates a draft chapter for the user's book", async () => {
      const t = convexTest(schema, modules);
      const asUser = t.withIdentity({ subject: "user_1" });

      const bookId = await asUser.mutation(api.userBooks.createMyBook, {
        title: "Test Book",
        author: "Author",
        slug: "test-book",
      });

      const chapterId = await asUser.mutation(api.userBooks.addChapter, {
        bookId,
        title: "Chapter One",
        slug: "chapter-one",
        order: 1,
        rawText: "This is the raw text of the chapter.",
      });

      const chapter = await t.run(async (ctx) => {
        return await ctx.db.get(chapterId);
      });

      expect(chapter).not.toBeNull();
      expect(chapter!.title).toBe("Chapter One");
      expect(chapter!.slug).toBe("chapter-one");
      expect(chapter!.order).toBe(1);
      expect(chapter!.rawText).toBe("This is the raw text of the chapter.");
      expect(chapter!.status).toBe("draft");
      expect(chapter!.bookId).toBe(bookId);
    });

    test("throws when user does not own the book", async () => {
      const t = convexTest(schema, modules);
      const asUser1 = t.withIdentity({ subject: "user_1" });
      const asUser2 = t.withIdentity({ subject: "user_2" });

      const bookId = await asUser1.mutation(api.userBooks.createMyBook, {
        title: "User 1 Book",
        author: "Author",
        slug: "user-1-book",
      });

      await expect(
        asUser2.mutation(api.userBooks.addChapter, {
          bookId,
          title: "Sneaky Chapter",
          slug: "sneaky-chapter",
          order: 1,
          rawText: "Unauthorized content.",
        }),
      ).rejects.toThrow("Not authorized");
    });

    test("throws when not authenticated", async () => {
      const t = convexTest(schema, modules);
      const asUser = t.withIdentity({ subject: "user_1" });

      const bookId = await asUser.mutation(api.userBooks.createMyBook, {
        title: "Test Book",
        author: "Author",
        slug: "test-book",
      });

      await expect(
        t.mutation(api.userBooks.addChapter, {
          bookId,
          title: "Chapter",
          slug: "chapter",
          order: 1,
          rawText: "Text",
        }),
      ).rejects.toThrow("Not authenticated");
    });

    test("chapter count is reflected in listMyBooks", async () => {
      const t = convexTest(schema, modules);
      const asUser = t.withIdentity({ subject: "user_1" });

      const bookId = await asUser.mutation(api.userBooks.createMyBook, {
        title: "Book With Chapters",
        author: "Author",
        slug: "book-with-chapters",
      });

      await asUser.mutation(api.userBooks.addChapter, {
        bookId,
        title: "First",
        slug: "first",
        order: 1,
        rawText: "First chapter.",
      });

      await asUser.mutation(api.userBooks.addChapter, {
        bookId,
        title: "Second",
        slug: "second",
        order: 2,
        rawText: "Second chapter.",
      });

      const books = await asUser.query(api.userBooks.listMyBooks, {});
      expect(books).toHaveLength(1);
      expect(books[0].chapterCount).toBe(2);
    });
  });
});
