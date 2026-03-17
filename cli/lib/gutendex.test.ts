import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  buildSearchUrl,
  searchBooks,
  getDownloadUrl,
  downloadFile,
  resetThrottle,
  getLastDownloadTime,
  fetchAllPhilosophyBooks,
  type GutenbergBook,
  type GutenbergSearchResult,
} from "./gutendex";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeBook(formats: Record<string, string> = {}): Pick<GutenbergBook, "formats"> {
  return { formats };
}

function makeFullBook(overrides: Partial<GutenbergBook> = {}): GutenbergBook {
  return {
    id: 1,
    title: "Test Book",
    authors: [{ name: "Author", birth_year: 1800, death_year: 1870 }],
    subjects: ["Philosophy"],
    bookshelves: [],
    languages: ["en"],
    formats: {},
    download_count: 100,
    media_type: "Text",
    copyright: false,
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// getDownloadUrl
// ---------------------------------------------------------------------------

describe("getDownloadUrl", () => {
  it("returns epub when available", () => {
    const book = makeBook({
      "application/epub+zip": "https://example.com/book.epub",
      "text/plain; charset=utf-8": "https://example.com/book.txt",
      "text/html": "https://example.com/book.html",
    });

    const result = getDownloadUrl(book);
    expect(result).toEqual({
      url: "https://example.com/book.epub",
      format: "application/epub+zip",
    });
  });

  it("falls back to text/plain when no epub", () => {
    const book = makeBook({
      "text/plain; charset=utf-8": "https://example.com/book.txt",
      "text/html": "https://example.com/book.html",
    });

    const result = getDownloadUrl(book);
    expect(result).toEqual({
      url: "https://example.com/book.txt",
      format: "text/plain; charset=utf-8",
    });
  });

  it("falls back to text/html when no text/plain", () => {
    const book = makeBook({
      "text/html; charset=utf-8": "https://example.com/book.html",
      "image/jpeg": "https://example.com/cover.jpg",
    });

    const result = getDownloadUrl(book);
    expect(result).toEqual({
      url: "https://example.com/book.html",
      format: "text/html; charset=utf-8",
    });
  });

  it("returns null when no known formats exist", () => {
    const book = makeBook({
      "image/jpeg": "https://example.com/cover.jpg",
      "application/rdf+xml": "https://example.com/meta.rdf",
    });

    expect(getDownloadUrl(book)).toBeNull();
  });

  it("returns null for empty formats", () => {
    expect(getDownloadUrl(makeBook({}))).toBeNull();
  });

  it("uses preferred format when specified", () => {
    const book = makeBook({
      "application/epub+zip": "https://example.com/book.epub",
      "text/html; charset=utf-8": "https://example.com/book.html",
    });

    const result = getDownloadUrl(book, "text/html");
    expect(result).toEqual({
      url: "https://example.com/book.html",
      format: "text/html; charset=utf-8",
    });
  });

  it("falls back to priority list when preferred format not found", () => {
    const book = makeBook({
      "application/epub+zip": "https://example.com/book.epub",
      "text/plain; charset=utf-8": "https://example.com/book.txt",
    });

    const result = getDownloadUrl(book, "application/pdf");
    expect(result).toEqual({
      url: "https://example.com/book.epub",
      format: "application/epub+zip",
    });
  });
});

// ---------------------------------------------------------------------------
// buildSearchUrl / searchBooks
// ---------------------------------------------------------------------------

describe("buildSearchUrl", () => {
  it("applies default topic and language", () => {
    const url = buildSearchUrl();
    expect(url).toBe(
      "https://gutendex.com/books?topic=philosophy&languages=en",
    );
  });

  it("includes search query", () => {
    const url = buildSearchUrl({ query: "plato" });
    expect(url).toContain("search=plato");
    expect(url).toContain("topic=philosophy");
  });

  it("overrides topic", () => {
    const url = buildSearchUrl({ topic: "ethics" });
    expect(url).toContain("topic=ethics");
    expect(url).not.toContain("topic=philosophy");
  });

  it("supports multiple languages", () => {
    const url = buildSearchUrl({ languages: ["en", "fr"] });
    expect(url).toContain("languages=en%2Cfr");
  });

  it("includes page number when > 1", () => {
    const url = buildSearchUrl({ page: 3 });
    expect(url).toContain("page=3");
  });

  it("omits page when 1 or undefined", () => {
    expect(buildSearchUrl({ page: 1 })).not.toContain("page=");
    expect(buildSearchUrl()).not.toContain("page=");
  });
});

describe("searchBooks", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("calls fetch with the correct URL and returns parsed JSON", async () => {
    const mockResult: GutenbergSearchResult = {
      count: 1,
      next: null,
      previous: null,
      results: [makeFullBook()],
    };

    const mockFetch = vi.mocked(fetch);
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockResult),
    } as Response);

    const result = await searchBooks({ query: "kant" });

    expect(mockFetch).toHaveBeenCalledOnce();
    const calledUrl = mockFetch.mock.calls[0][0] as string;
    expect(calledUrl).toContain("search=kant");
    expect(calledUrl).toContain("topic=philosophy");
    expect(result).toEqual(mockResult);
  });

  it("throws on non-OK response", async () => {
    const mockFetch = vi.mocked(fetch);
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
    } as Response);

    await expect(searchBooks()).rejects.toThrow("Gutendex search failed: 500");
  });
});

// ---------------------------------------------------------------------------
// Throttle / downloadFile
// ---------------------------------------------------------------------------

describe("downloadFile throttle", () => {
  beforeEach(() => {
    resetThrottle();
    vi.stubGlobal("fetch", vi.fn());
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("does not delay the first download", async () => {
    const mockFetch = vi.mocked(fetch);
    mockFetch.mockResolvedValue({
      ok: true,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)),
    } as Response);

    const start = Date.now();
    const promise = downloadFile("https://example.com/file.txt");
    // Advance timers just enough to flush microtasks
    await vi.advanceTimersByTimeAsync(0);
    await promise;

    // Should not have delayed
    expect(Date.now() - start).toBeLessThan(100);
  });

  it("enforces 2-second delay between consecutive downloads", async () => {
    const mockFetch = vi.mocked(fetch);
    mockFetch.mockResolvedValue({
      ok: true,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)),
    } as Response);

    // First download
    const p1 = downloadFile("https://example.com/a.txt");
    await vi.advanceTimersByTimeAsync(0);
    await p1;

    const afterFirst = getLastDownloadTime();
    expect(afterFirst).toBeGreaterThan(0);

    // Second download — should wait
    const p2 = downloadFile("https://example.com/b.txt");
    // Advance by 2 seconds to satisfy the throttle
    await vi.advanceTimersByTimeAsync(2000);
    await p2;

    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("returns a Buffer from the response", async () => {
    const mockFetch = vi.mocked(fetch);
    const content = new TextEncoder().encode("hello world");
    mockFetch.mockResolvedValue({
      ok: true,
      arrayBuffer: () => Promise.resolve(content.buffer),
    } as Response);

    const promise = downloadFile("https://example.com/file.txt");
    await vi.advanceTimersByTimeAsync(0);
    const buf = await promise;

    expect(Buffer.isBuffer(buf)).toBe(true);
    expect(buf.toString()).toBe("hello world");
  });

  it("throws on non-OK response", async () => {
    resetThrottle();
    const mockFetch = vi.mocked(fetch);
    mockFetch.mockResolvedValue({
      ok: false,
      status: 404,
      statusText: "Not Found",
    } as Response);

    await expect(downloadFile("https://example.com/missing.txt")).rejects.toThrow(
      "Download failed: 404",
    );
  });
});

// ---------------------------------------------------------------------------
// fetchAllPhilosophyBooks
// ---------------------------------------------------------------------------

describe("fetchAllPhilosophyBooks", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("paginates through multiple pages and yields each book", async () => {
    const bookA = makeFullBook({ id: 1, title: "Book A" });
    const bookB = makeFullBook({ id: 2, title: "Book B" });
    const bookC = makeFullBook({ id: 3, title: "Book C" });

    const page1: GutenbergSearchResult = {
      count: 3,
      next: "https://gutendex.com/books?page=2&topic=philosophy&languages=en",
      previous: null,
      results: [bookA, bookB],
    };
    const page2: GutenbergSearchResult = {
      count: 3,
      next: null,
      previous: "https://gutendex.com/books?topic=philosophy&languages=en",
      results: [bookC],
    };

    const mockFetch = vi.mocked(fetch);
    mockFetch
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(page1) } as Response)
      .mockResolvedValueOnce({ ok: true, json: () => Promise.resolve(page2) } as Response);

    const books: GutenbergBook[] = [];
    for await (const book of fetchAllPhilosophyBooks()) {
      books.push(book);
    }

    expect(books).toHaveLength(3);
    expect(books.map((b) => b.title)).toEqual(["Book A", "Book B", "Book C"]);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("handles an empty result set", async () => {
    const empty: GutenbergSearchResult = {
      count: 0,
      next: null,
      previous: null,
      results: [],
    };

    const mockFetch = vi.mocked(fetch);
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(empty),
    } as Response);

    const books: GutenbergBook[] = [];
    for await (const book of fetchAllPhilosophyBooks()) {
      books.push(book);
    }

    expect(books).toHaveLength(0);
  });
});
