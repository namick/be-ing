import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const modules = import.meta.glob("./**/*.ts");

/** Helper: create a book, chapter, section, and highlights for shared reading tests */
async function setupWithHighlights(t: ReturnType<typeof convexTest>) {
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
      markdownContent: "Some content about eudaimonia and logos.",
      order: 1,
    });
  });

  const asUser = t.withIdentity({ subject: "user_1" });

  const h1 = await asUser.mutation(api.highlights.create, {
    sectionId,
    startOffset: 0,
    endOffset: 10,
    highlightedText: "Some conte",
    note: "Important",
  });

  const h2 = await asUser.mutation(api.highlights.create, {
    sectionId,
    startOffset: 20,
    endOffset: 30,
    highlightedText: "eudaimonia",
    color: "blue",
  });

  return { bookId, sectionId: sectionId!, highlightIds: [h1, h2], asUser };
}

describe("sharedReadings", () => {
  describe("create", () => {
    test("requires auth", async () => {
      const t = convexTest(schema, modules);
      const { bookId, highlightIds } = await setupWithHighlights(t);

      await expect(
        t.mutation(api.sharedReadings.create, {
          bookId,
          highlightIds,
        }),
      ).rejects.toThrow("Not authenticated");
    });

    test("creates a shared reading with a generated token", async () => {
      const t = convexTest(schema, modules);
      const { bookId, highlightIds, asUser } = await setupWithHighlights(t);

      const sharedReadingId = await asUser.mutation(
        api.sharedReadings.create,
        {
          bookId,
          title: "My Reading Notes",
          description: "Key passages from the book",
          highlightIds,
        },
      );

      expect(sharedReadingId).toBeDefined();

      // Verify the shared reading was created
      await t.run(async (ctx) => {
        const sr = await ctx.db.get(sharedReadingId);
        expect(sr).not.toBeNull();
        expect(sr!.userId).toBe("user_1");
        expect(sr!.bookId).toBe(bookId);
        expect(sr!.shareToken).toBeDefined();
        expect(sr!.shareToken.length).toBeGreaterThan(0);
        expect(sr!.title).toBe("My Reading Notes");
        expect(sr!.description).toBe("Key passages from the book");
        expect(sr!.highlightIds).toHaveLength(2);
      });
    });

    test("marks included highlights as public", async () => {
      const t = convexTest(schema, modules);
      const { bookId, highlightIds, asUser } = await setupWithHighlights(t);

      // Verify highlights start as private
      await t.run(async (ctx) => {
        for (const id of highlightIds) {
          const h = await ctx.db.get(id);
          expect(h!.isPublic).toBe(false);
        }
      });

      await asUser.mutation(api.sharedReadings.create, {
        bookId,
        highlightIds,
      });

      // After creating shared reading, highlights should be public
      await t.run(async (ctx) => {
        for (const id of highlightIds) {
          const h = await ctx.db.get(id);
          expect(h!.isPublic).toBe(true);
        }
      });
    });
  });

  describe("getByToken", () => {
    test("returns the shared reading with resolved data", async () => {
      const t = convexTest(schema, modules);
      const { bookId, highlightIds, asUser } = await setupWithHighlights(t);

      const sharedReadingId = await asUser.mutation(
        api.sharedReadings.create,
        {
          bookId,
          title: "Shared Notes",
          highlightIds,
        },
      );

      // Get the token
      let shareToken: string;
      await t.run(async (ctx) => {
        const sr = await ctx.db.get(sharedReadingId);
        shareToken = sr!.shareToken;
      });

      // Query by token (no auth required)
      const result = await t.query(api.sharedReadings.getByToken, {
        shareToken: shareToken!,
      });

      expect(result).not.toBeNull();
      expect(result!.title).toBe("Shared Notes");
      expect(result!.book).not.toBeNull();
      expect(result!.book!.title).toBe("Test Book");
      expect(result!.highlights).toHaveLength(2);
    });

    test("returns null for invalid token", async () => {
      const t = convexTest(schema, modules);

      const result = await t.query(api.sharedReadings.getByToken, {
        shareToken: "nonexistent-token",
      });

      expect(result).toBeNull();
    });
  });

  describe("listMine", () => {
    test("requires auth", async () => {
      const t = convexTest(schema, modules);

      await expect(
        t.query(api.sharedReadings.listMine, {}),
      ).rejects.toThrow("Not authenticated");
    });

    test("returns only the current user's shared readings", async () => {
      const t = convexTest(schema, modules);
      const { bookId, highlightIds, asUser } = await setupWithHighlights(t);

      await asUser.mutation(api.sharedReadings.create, {
        bookId,
        title: "Reading 1",
        highlightIds,
      });

      await asUser.mutation(api.sharedReadings.create, {
        bookId,
        title: "Reading 2",
        highlightIds,
      });

      // Create another user's shared reading
      const asUser2 = t.withIdentity({ subject: "user_2" });
      // User 2 needs their own highlight
      let sectionId: Id<"sections">;
      await t.run(async (ctx) => {
        const chapters = await ctx.db
          .query("chapters")
          .withIndex("by_book_order", (q) => q.eq("bookId", bookId))
          .collect();
        const sections = await ctx.db
          .query("sections")
          .withIndex("by_chapter_order", (q) =>
            q.eq("chapterId", chapters[0]._id),
          )
          .collect();
        sectionId = sections[0]._id;
      });

      const h3 = await asUser2.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 5,
        highlightedText: "Some ",
      });

      await asUser2.mutation(api.sharedReadings.create, {
        bookId,
        title: "User 2 Reading",
        highlightIds: [h3],
      });

      // User 1 should only see their 2 shared readings
      const user1Readings = await asUser.query(
        api.sharedReadings.listMine,
        {},
      );
      expect(user1Readings).toHaveLength(2);
      expect(user1Readings.map((r) => r.title).sort()).toEqual([
        "Reading 1",
        "Reading 2",
      ]);

      // User 2 should only see their 1 shared reading
      const user2Readings = await asUser2.query(
        api.sharedReadings.listMine,
        {},
      );
      expect(user2Readings).toHaveLength(1);
      expect(user2Readings[0].title).toBe("User 2 Reading");
    });
  });

  describe("remove", () => {
    test("deletes the shared reading", async () => {
      const t = convexTest(schema, modules);
      const { bookId, highlightIds, asUser } = await setupWithHighlights(t);

      const sharedReadingId = await asUser.mutation(
        api.sharedReadings.create,
        {
          bookId,
          highlightIds,
        },
      );

      await asUser.mutation(api.sharedReadings.remove, { sharedReadingId });

      await t.run(async (ctx) => {
        const sr = await ctx.db.get(sharedReadingId);
        expect(sr).toBeNull();
      });
    });

    test("does not change highlight isPublic status", async () => {
      const t = convexTest(schema, modules);
      const { bookId, highlightIds, asUser } = await setupWithHighlights(t);

      const sharedReadingId = await asUser.mutation(
        api.sharedReadings.create,
        {
          bookId,
          highlightIds,
        },
      );

      // Highlights should be public
      await t.run(async (ctx) => {
        for (const id of highlightIds) {
          const h = await ctx.db.get(id);
          expect(h!.isPublic).toBe(true);
        }
      });

      // Remove the shared reading
      await asUser.mutation(api.sharedReadings.remove, { sharedReadingId });

      // Highlights should still be public
      await t.run(async (ctx) => {
        for (const id of highlightIds) {
          const h = await ctx.db.get(id);
          expect(h!.isPublic).toBe(true);
        }
      });
    });

    test("throws when not owner", async () => {
      const t = convexTest(schema, modules);
      const { bookId, highlightIds, asUser } = await setupWithHighlights(t);

      const sharedReadingId = await asUser.mutation(
        api.sharedReadings.create,
        {
          bookId,
          highlightIds,
        },
      );

      const asUser2 = t.withIdentity({ subject: "user_2" });
      await expect(
        asUser2.mutation(api.sharedReadings.remove, { sharedReadingId }),
      ).rejects.toThrow("Not authorized");
    });

    test("requires auth", async () => {
      const t = convexTest(schema, modules);
      const { bookId, highlightIds, asUser } = await setupWithHighlights(t);

      const sharedReadingId = await asUser.mutation(
        api.sharedReadings.create,
        {
          bookId,
          highlightIds,
        },
      );

      await expect(
        t.mutation(api.sharedReadings.remove, { sharedReadingId }),
      ).rejects.toThrow("Not authenticated");
    });
  });
});
