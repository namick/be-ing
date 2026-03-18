import { describe, test, expect } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.ts");

describe("lookup", () => {
  describe("batchGetGlobalDefinitions", () => {
    test("returns definitions for multiple slugs", async () => {
      const t = convexTest(schema, modules);

      await t.run(async (ctx) => {
        await ctx.db.insert("definitions", {
          term: "Ontological",
          slug: "ontological",
          description: "Relating to the nature of being.",
          type: "text",
        });
        await ctx.db.insert("definitions", {
          term: "Contingency",
          slug: "contingency",
          description: "The quality of being dependent on something else.",
          type: "text",
        });
        await ctx.db.insert("definitions", {
          term: "Epistemology",
          slug: "epistemology",
          description: "The study of knowledge.",
          type: "text",
          sepUrl: "https://plato.stanford.edu/entries/epistemology/",
        });
      });

      const results = await t.query(api.lookup.batchGetGlobalDefinitions, {
        slugs: ["ontological", "contingency", "epistemology"],
      });

      expect(results).toHaveLength(3);
      expect(results[0]).not.toBeNull();
      expect(results[0]!.term).toBe("Ontological");
      expect(results[0]!.slug).toBe("ontological");
      expect(results[0]!.description).toBe("Relating to the nature of being.");
      expect(results[1]).not.toBeNull();
      expect(results[1]!.term).toBe("Contingency");
      expect(results[2]).not.toBeNull();
      expect(results[2]!.sepUrl).toBe(
        "https://plato.stanford.edu/entries/epistemology/",
      );
    });

    test("returns null for slugs with no global definition", async () => {
      const t = convexTest(schema, modules);

      await t.run(async (ctx) => {
        await ctx.db.insert("definitions", {
          term: "Ontological",
          slug: "ontological",
          description: "Relating to the nature of being.",
          type: "text",
        });
      });

      const results = await t.query(api.lookup.batchGetGlobalDefinitions, {
        slugs: ["ontological", "nonexistent", "also-missing"],
      });

      expect(results).toHaveLength(3);
      expect(results[0]).not.toBeNull();
      expect(results[0]!.term).toBe("Ontological");
      expect(results[1]).toBeNull();
      expect(results[2]).toBeNull();
    });

    test("returns empty array for empty slugs input", async () => {
      const t = convexTest(schema, modules);

      const results = await t.query(api.lookup.batchGetGlobalDefinitions, {
        slugs: [],
      });

      expect(results).toHaveLength(0);
    });

    test("skips book-scoped definitions and returns only globals", async () => {
      const t = convexTest(schema, modules);

      // Create a book to scope a definition to
      const asAdmin = t.withIdentity({
        subject: "admin_1",
        metadata: { role: "admin" },
      });
      const bookId = await asAdmin.mutation(api.books.create, {
        title: "Test Book",
        author: "Test Author",
        slug: "test-book",
        visibility: "public",
        ownerId: "test",
        status: "draft",
      });

      await t.run(async (ctx) => {
        // Book-scoped definition (should be skipped)
        await ctx.db.insert("definitions", {
          term: "Sufferance",
          slug: "sufferance",
          description: "A book-specific definition.",
          type: "text",
          bookId,
          ownerId: "test",
        });
      });

      const results = await t.query(api.lookup.batchGetGlobalDefinitions, {
        slugs: ["sufferance"],
      });

      expect(results).toHaveLength(1);
      expect(results[0]).toBeNull();
    });

    test("returns global definition even when book-scoped one also exists", async () => {
      const t = convexTest(schema, modules);

      const asAdmin = t.withIdentity({
        subject: "admin_1",
        metadata: { role: "admin" },
      });
      const bookId = await asAdmin.mutation(api.books.create, {
        title: "Test Book",
        author: "Test Author",
        slug: "test-book",
        visibility: "public",
        ownerId: "test",
        status: "draft",
      });

      await t.run(async (ctx) => {
        // Global definition
        await ctx.db.insert("definitions", {
          term: "Sufferance",
          slug: "sufferance",
          description: "Patient endurance, especially of hardship.",
          type: "text",
        });
        // Book-scoped definition with same slug
        await ctx.db.insert("definitions", {
          term: "Sufferance",
          slug: "sufferance",
          description: "A book-specific definition.",
          type: "text",
          bookId,
          ownerId: "test",
        });
      });

      const results = await t.query(api.lookup.batchGetGlobalDefinitions, {
        slugs: ["sufferance"],
      });

      expect(results).toHaveLength(1);
      expect(results[0]).not.toBeNull();
      expect(results[0]!.description).toBe(
        "Patient endurance, especially of hardship.",
      );
    });
  });
});
