import { convexTest } from "convex-test";
import { expect, test, describe } from "vitest";
import schema from "./schema";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const modules = import.meta.glob("./**/*.ts");

/** Helper: create a book, chapter, and section for highlight tests */
async function setupSection(t: ReturnType<typeof convexTest>) {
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
  let sectionId: Id<"sections">;
  await t.run(async (ctx) => {
    chapterId = await ctx.db.insert("chapters", {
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

  return { bookId, chapterId: chapterId!, sectionId: sectionId! };
}

describe("highlights", () => {
  describe("create", () => {
    test("requires auth", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);

      await expect(
        t.mutation(api.highlights.create, {
          sectionId,
          startOffset: 0,
          endOffset: 10,
          highlightedText: "Some conte",
        }),
      ).rejects.toThrow("Not authenticated");
    });

    test("creates a highlight with defaults", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser = t.withIdentity({ subject: "user_1" });

      const highlightId = await asUser.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 10,
        highlightedText: "Some conte",
      });

      expect(highlightId).toBeDefined();

      // Verify the highlight was created with correct defaults
      await t.run(async (ctx) => {
        const highlight = await ctx.db.get(highlightId);
        expect(highlight).not.toBeNull();
        expect(highlight!.userId).toBe("user_1");
        expect(highlight!.color).toBe("yellow");
        expect(highlight!.isPublic).toBe(false);
        expect(highlight!.note).toBeUndefined();
      });
    });

    test("creates a highlight with custom color and note", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser = t.withIdentity({ subject: "user_1" });

      const highlightId = await asUser.mutation(api.highlights.create, {
        sectionId,
        startOffset: 5,
        endOffset: 15,
        highlightedText: "content ab",
        note: "Important passage",
        color: "blue",
      });

      await t.run(async (ctx) => {
        const highlight = await ctx.db.get(highlightId);
        expect(highlight!.note).toBe("Important passage");
        expect(highlight!.color).toBe("blue");
      });
    });
  });

  describe("listBySection", () => {
    test("returns user highlights for a section", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser = t.withIdentity({ subject: "user_1" });

      await asUser.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 10,
        highlightedText: "Some conte",
      });

      await asUser.mutation(api.highlights.create, {
        sectionId,
        startOffset: 20,
        endOffset: 30,
        highlightedText: "eudaimonia",
      });

      const highlights = await asUser.query(api.highlights.listBySection, {
        sectionId,
      });
      expect(highlights).toHaveLength(2);
    });

    test("includes public highlights from other users", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser1 = t.withIdentity({ subject: "user_1" });
      const asUser2 = t.withIdentity({ subject: "user_2" });

      // User 1 creates a highlight
      await asUser1.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 10,
        highlightedText: "Some conte",
      });

      // User 2 creates a highlight and makes it public
      const h2 = await asUser2.mutation(api.highlights.create, {
        sectionId,
        startOffset: 20,
        endOffset: 30,
        highlightedText: "eudaimonia",
      });
      await asUser2.mutation(api.highlights.update, {
        highlightId: h2,
        isPublic: true,
      });

      // User 1 should see their own (private) + user 2's public highlight
      const user1Highlights = await asUser1.query(
        api.highlights.listBySection,
        { sectionId },
      );
      expect(user1Highlights).toHaveLength(2);
    });

    test("user isolation - private highlights not visible to others", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser1 = t.withIdentity({ subject: "user_1" });
      const asUser2 = t.withIdentity({ subject: "user_2" });

      // User 1 creates a private highlight
      await asUser1.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 10,
        highlightedText: "Some conte",
      });

      // User 2 should not see user 1's private highlight
      const user2Highlights = await asUser2.query(
        api.highlights.listBySection,
        { sectionId },
      );
      expect(user2Highlights).toHaveLength(0);
    });
  });

  describe("listByUser", () => {
    test("requires auth", async () => {
      const t = convexTest(schema, modules);

      await expect(
        t.query(api.highlights.listByUser, {}),
      ).rejects.toThrow("Not authenticated");
    });

    test("returns all highlights for the user sorted by creation time desc", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser = t.withIdentity({ subject: "user_1" });

      await asUser.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 5,
        highlightedText: "First",
      });

      await asUser.mutation(api.highlights.create, {
        sectionId,
        startOffset: 10,
        endOffset: 20,
        highlightedText: "Second",
      });

      const highlights = await asUser.query(api.highlights.listByUser, {});
      expect(highlights).toHaveLength(2);
      // Most recent first
      expect(highlights[0].highlightedText).toBe("Second");
      expect(highlights[1].highlightedText).toBe("First");
    });
  });

  describe("update", () => {
    test("updates note and color", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser = t.withIdentity({ subject: "user_1" });

      const highlightId = await asUser.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 10,
        highlightedText: "Some conte",
      });

      await asUser.mutation(api.highlights.update, {
        highlightId,
        note: "Updated note",
        color: "green",
      });

      await t.run(async (ctx) => {
        const highlight = await ctx.db.get(highlightId);
        expect(highlight!.note).toBe("Updated note");
        expect(highlight!.color).toBe("green");
      });
    });

    test("updates isPublic", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser = t.withIdentity({ subject: "user_1" });

      const highlightId = await asUser.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 10,
        highlightedText: "Some conte",
      });

      await asUser.mutation(api.highlights.update, {
        highlightId,
        isPublic: true,
      });

      await t.run(async (ctx) => {
        const highlight = await ctx.db.get(highlightId);
        expect(highlight!.isPublic).toBe(true);
      });
    });

    test("throws when not owner", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser1 = t.withIdentity({ subject: "user_1" });
      const asUser2 = t.withIdentity({ subject: "user_2" });

      const highlightId = await asUser1.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 10,
        highlightedText: "Some conte",
      });

      await expect(
        asUser2.mutation(api.highlights.update, {
          highlightId,
          note: "Sneaky edit",
        }),
      ).rejects.toThrow("Not authorized");
    });

    test("requires auth", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser = t.withIdentity({ subject: "user_1" });

      const highlightId = await asUser.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 10,
        highlightedText: "Some conte",
      });

      await expect(
        t.mutation(api.highlights.update, {
          highlightId,
          note: "Unauthed edit",
        }),
      ).rejects.toThrow("Not authenticated");
    });
  });

  describe("remove", () => {
    test("deletes the highlight", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser = t.withIdentity({ subject: "user_1" });

      const highlightId = await asUser.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 10,
        highlightedText: "Some conte",
      });

      await asUser.mutation(api.highlights.remove, { highlightId });

      await t.run(async (ctx) => {
        const highlight = await ctx.db.get(highlightId);
        expect(highlight).toBeNull();
      });
    });

    test("throws when not owner", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser1 = t.withIdentity({ subject: "user_1" });
      const asUser2 = t.withIdentity({ subject: "user_2" });

      const highlightId = await asUser1.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 10,
        highlightedText: "Some conte",
      });

      await expect(
        asUser2.mutation(api.highlights.remove, { highlightId }),
      ).rejects.toThrow("Not authorized");
    });

    test("requires auth", async () => {
      const t = convexTest(schema, modules);
      const { sectionId } = await setupSection(t);
      const asUser = t.withIdentity({ subject: "user_1" });

      const highlightId = await asUser.mutation(api.highlights.create, {
        sectionId,
        startOffset: 0,
        endOffset: 10,
        highlightedText: "Some conte",
      });

      await expect(
        t.mutation(api.highlights.remove, { highlightId }),
      ).rejects.toThrow("Not authenticated");
    });
  });
});
