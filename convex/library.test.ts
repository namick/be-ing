import { describe, test, expect } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { api } from "./_generated/api";

const modules = import.meta.glob("./**/*.ts");

describe("library", () => {
  function setup() {
    const t = convexTest(schema, modules);
    const asAdmin = t.withIdentity({ subject: "admin_1", metadata: { role: "admin" } });
    return { t, asAdmin };
  }

  async function createBook(
    asAdmin: ReturnType<ReturnType<typeof convexTest>["withIdentity"]>,
    overrides: Partial<{
      title: string;
      author: string;
      slug: string;
      visibility: "public" | "private";
      status: "draft" | "processing" | "review" | "published";
      era: string;
      region: string;
      school: string;
      topics: string[];
      description: string;
    }> = {},
  ) {
    return await asAdmin.mutation(api.books.create, {
      title: overrides.title ?? "Test Book",
      author: overrides.author ?? "Test Author",
      slug: overrides.slug ?? `book-${Math.random().toString(36).slice(2, 8)}`,
      visibility: overrides.visibility ?? "public",
      ownerId: "test",
      status: overrides.status ?? "published",
      era: overrides.era,
      region: overrides.region,
      school: overrides.school,
      topics: overrides.topics,
      description: overrides.description,
    });
  }

  describe("browse", () => {
    test("returns only published public books", async () => {
      const { t, asAdmin } = setup();

      await createBook(asAdmin, {
        title: "Published Public",
        slug: "pub-public",
        visibility: "public",
        status: "published",
      });
      await createBook(asAdmin, {
        title: "Draft Public",
        slug: "draft-public",
        visibility: "public",
        status: "draft",
      });
      await createBook(asAdmin, {
        title: "Published Private",
        slug: "pub-private",
        visibility: "private",
        status: "published",
      });

      const books = await t.query(api.library.browse, {});
      expect(books).toHaveLength(1);
      expect(books[0].title).toBe("Published Public");
    });

    test("filters by era", async () => {
      const { t, asAdmin } = setup();

      await createBook(asAdmin, {
        title: "Ancient Book",
        slug: "ancient",
        era: "Ancient",
      });
      await createBook(asAdmin, {
        title: "Modern Book",
        slug: "modern",
        era: "Modern",
      });
      await createBook(asAdmin, {
        title: "No Era Book",
        slug: "no-era",
      });

      const ancientBooks = await t.query(api.library.browse, {
        era: "Ancient",
      });
      expect(ancientBooks).toHaveLength(1);
      expect(ancientBooks[0].title).toBe("Ancient Book");

      const modernBooks = await t.query(api.library.browse, { era: "Modern" });
      expect(modernBooks).toHaveLength(1);
      expect(modernBooks[0].title).toBe("Modern Book");
    });

    test("filters by region", async () => {
      const { t, asAdmin } = setup();

      await createBook(asAdmin, {
        title: "Western Book",
        slug: "western",
        region: "Western",
      });
      await createBook(asAdmin, {
        title: "Indian Book",
        slug: "indian",
        region: "Indian",
      });

      const westernBooks = await t.query(api.library.browse, {
        region: "Western",
      });
      expect(westernBooks).toHaveLength(1);
      expect(westernBooks[0].title).toBe("Western Book");
    });

    test("filters by school", async () => {
      const { t, asAdmin } = setup();

      await createBook(asAdmin, {
        title: "Stoic Book",
        slug: "stoic",
        school: "Stoic",
      });
      await createBook(asAdmin, {
        title: "Analytic Book",
        slug: "analytic",
        school: "Analytic",
      });

      const stoicBooks = await t.query(api.library.browse, {
        school: "Stoic",
      });
      expect(stoicBooks).toHaveLength(1);
      expect(stoicBooks[0].title).toBe("Stoic Book");
    });

    test("filters by era, region, and school combined", async () => {
      const { t, asAdmin } = setup();

      await createBook(asAdmin, {
        title: "Ancient Western Stoic",
        slug: "ancient-western-stoic",
        era: "Ancient",
        region: "Western",
        school: "Stoic",
      });
      await createBook(asAdmin, {
        title: "Ancient Indian Buddhist",
        slug: "ancient-indian-buddhist",
        era: "Ancient",
        region: "Indian",
        school: "Buddhist",
      });
      await createBook(asAdmin, {
        title: "Modern Western Analytic",
        slug: "modern-western-analytic",
        era: "Modern",
        region: "Western",
        school: "Analytic",
      });

      const results = await t.query(api.library.browse, {
        era: "Ancient",
        region: "Western",
      });
      expect(results).toHaveLength(1);
      expect(results[0].title).toBe("Ancient Western Stoic");
    });

    test("returns all published public books when no filters", async () => {
      const { t, asAdmin } = setup();

      await createBook(asAdmin, { title: "Book 1", slug: "book-1" });
      await createBook(asAdmin, { title: "Book 2", slug: "book-2" });
      await createBook(asAdmin, { title: "Book 3", slug: "book-3" });

      const books = await t.query(api.library.browse, {});
      expect(books).toHaveLength(3);
    });
  });

  describe("search", () => {
    test("finds books by title", async () => {
      const { t, asAdmin } = setup();

      await createBook(asAdmin, {
        title: "Being and Time",
        slug: "being-and-time",
      });
      await createBook(asAdmin, {
        title: "Critique of Pure Reason",
        slug: "critique",
      });

      const results = await t.query(api.library.search, {
        queryText: "Being",
      });
      expect(results.length).toBeGreaterThanOrEqual(1);
      expect(results.some((b) => b.title === "Being and Time")).toBe(true);
    });

    test("returns empty for empty query", async () => {
      const { t, asAdmin } = setup();

      await createBook(asAdmin, { title: "Some Book", slug: "some-book" });

      const results = await t.query(api.library.search, { queryText: "" });
      expect(results).toHaveLength(0);
    });

    test("returns empty for whitespace query", async () => {
      const { t } = setup();

      const results = await t.query(api.library.search, { queryText: "   " });
      expect(results).toHaveLength(0);
    });
  });

  describe("getFeatured", () => {
    test("returns collections and recent books", async () => {
      const { t, asAdmin } = setup();

      // Create published books
      await createBook(asAdmin, { title: "Recent 1", slug: "recent-1" });
      await createBook(asAdmin, { title: "Recent 2", slug: "recent-2" });

      // Create a published collection
      const bookId = await createBook(asAdmin, {
        title: "Collection Book",
        slug: "collection-book",
      });
      await asAdmin.mutation(api.collections.create, {
        title: "Featured Collection",
        slug: "featured",
        description: "A featured collection",
        bookIds: [bookId],
        curatedBy: "test",
      });
      // Need to publish it
      const allCollections = await t.query(api.collections.listAll);
      await asAdmin.mutation(api.collections.publish, {
        collectionId: allCollections[0]._id,
      });

      const featured = await t.query(api.library.getFeatured, {});
      expect(featured.collections.length).toBeGreaterThanOrEqual(1);
      expect(featured.collections[0].title).toBe("Featured Collection");
      expect(featured.recentBooks.length).toBeGreaterThanOrEqual(2);
    });

    test("returns empty arrays when no data", async () => {
      const { t } = setup();

      const featured = await t.query(api.library.getFeatured, {});
      expect(featured.collections).toHaveLength(0);
      expect(featured.recentBooks).toHaveLength(0);
    });
  });

  describe("getCollection", () => {
    test("returns collection with resolved books", async () => {
      const { t, asAdmin } = setup();

      const bookId1 = await createBook(asAdmin, {
        title: "Book One",
        slug: "book-one",
      });
      const bookId2 = await createBook(asAdmin, {
        title: "Book Two",
        slug: "book-two",
      });

      await asAdmin.mutation(api.collections.create, {
        title: "My Collection",
        slug: "my-collection",
        description: "A test collection",
        bookIds: [bookId1, bookId2],
        curatedBy: "test",
      });

      // Publish it
      const allCollections = await t.query(api.collections.listAll);
      await asAdmin.mutation(api.collections.publish, {
        collectionId: allCollections[0]._id,
      });

      const result = await t.query(api.library.getCollection, {
        slug: "my-collection",
      });
      expect(result).not.toBeNull();
      expect(result!.title).toBe("My Collection");
      expect(result!.books).toHaveLength(2);
      expect(result!.books[0]!.title).toBe("Book One");
      expect(result!.books[1]!.title).toBe("Book Two");
    });

    test("returns null for unpublished collection", async () => {
      const { t, asAdmin } = setup();

      await asAdmin.mutation(api.collections.create, {
        title: "Unpublished",
        slug: "unpublished",
        description: "Not yet published",
        bookIds: [],
        curatedBy: "test",
      });

      const result = await t.query(api.library.getCollection, {
        slug: "unpublished",
      });
      expect(result).toBeNull();
    });

    test("returns null for non-existent slug", async () => {
      const { t } = setup();

      const result = await t.query(api.library.getCollection, {
        slug: "does-not-exist",
      });
      expect(result).toBeNull();
    });
  });

  describe("listCollections", () => {
    test("returns only published collections", async () => {
      const { t, asAdmin } = setup();

      await asAdmin.mutation(api.collections.create, {
        title: "Published",
        slug: "published-col",
        description: "Published collection",
        bookIds: [],
        curatedBy: "test",
      });
      await asAdmin.mutation(api.collections.create, {
        title: "Unpublished",
        slug: "unpublished-col",
        description: "Unpublished collection",
        bookIds: [],
        curatedBy: "test",
      });

      // Publish only the first
      const allCollections = await t.query(api.collections.listAll);
      const published = allCollections.find((c) => c.slug === "published-col");
      await asAdmin.mutation(api.collections.publish, {
        collectionId: published!._id,
      });

      const result = await t.query(api.library.listCollections, {});
      expect(result).toHaveLength(1);
      expect(result[0].title).toBe("Published");
    });
  });
});
