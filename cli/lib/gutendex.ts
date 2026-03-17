const BASE_URL = "https://gutendex.com/books";

export interface GutenbergBook {
  id: number;
  title: string;
  authors: Array<{
    name: string;
    birth_year: number | null;
    death_year: number | null;
  }>;
  subjects: string[];
  bookshelves: string[];
  languages: string[];
  formats: Record<string, string>; // MIME type -> URL
  download_count: number;
  media_type: string;
  copyright: boolean;
}

export interface GutenbergSearchResult {
  count: number;
  next: string | null;
  previous: string | null;
  results: GutenbergBook[];
}

export interface SearchOptions {
  query?: string;
  topic?: string;
  languages?: string[];
  page?: number;
}

/** Build the query string URL for a search request. Exported for testing. */
export function buildSearchUrl(options: SearchOptions = {}): string {
  const { query, topic = "philosophy", languages = ["en"], page } = options;

  const params = new URLSearchParams();
  if (query) params.set("search", query);
  if (topic) params.set("topic", topic);
  if (languages.length > 0) params.set("languages", languages.join(","));
  if (page && page > 1) params.set("page", String(page));

  return `${BASE_URL}?${params.toString()}`;
}

/** Search for books on Gutendex. Defaults to English philosophy books. */
export async function searchBooks(
  options: SearchOptions = {},
): Promise<GutenbergSearchResult> {
  const url = buildSearchUrl(options);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Gutendex search failed: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<GutenbergSearchResult>;
}

/** Fetch a single book by its Project Gutenberg ID. */
export async function getBook(id: number): Promise<GutenbergBook> {
  const response = await fetch(`${BASE_URL}/${id}`);
  if (!response.ok) {
    throw new Error(`Gutendex getBook(${id}) failed: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<GutenbergBook>;
}

/**
 * Format preference order for downloads.
 * Each entry is a substring that must appear in the MIME type key.
 */
const FORMAT_PRIORITY = [
  "application/epub",
  "text/plain; charset=utf-8",
  "text/plain",
  "text/html",
];

/** Extract the best download URL from a book's formats map. */
export function getDownloadUrl(
  book: Pick<GutenbergBook, "formats">,
  preferredFormat?: string,
): { url: string; format: string } | null {
  const { formats } = book;

  // If a preferred format is specified, try it first
  if (preferredFormat) {
    for (const [mime, url] of Object.entries(formats)) {
      if (mime.includes(preferredFormat)) {
        return { url, format: mime };
      }
    }
  }

  // Fall through the priority list
  for (const candidate of FORMAT_PRIORITY) {
    for (const [mime, url] of Object.entries(formats)) {
      if (mime.includes(candidate)) {
        return { url, format: mime };
      }
    }
  }

  return null;
}

/**
 * Timestamp of the last download request, used for throttling.
 * Exported (via getter/setter helpers) so tests can inspect and reset it.
 */
let lastDownloadTime = 0;

const THROTTLE_MS = 2000;

/** Reset the throttle timer. Useful in tests. */
export function resetThrottle(): void {
  lastDownloadTime = 0;
}

/** Get the last download timestamp. Useful in tests. */
export function getLastDownloadTime(): number {
  return lastDownloadTime;
}

/** Wait until at least THROTTLE_MS have passed since the last download. */
async function waitForThrottle(): Promise<void> {
  const now = Date.now();
  const elapsed = now - lastDownloadTime;
  if (lastDownloadTime > 0 && elapsed < THROTTLE_MS) {
    await new Promise((resolve) => setTimeout(resolve, THROTTLE_MS - elapsed));
  }
  lastDownloadTime = Date.now();
}

/** Download a file and return its contents as a Buffer. Respects a 2-second throttle. */
export async function downloadFile(url: string): Promise<Buffer> {
  await waitForThrottle();

  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok) {
    throw new Error(`Download failed: ${response.status} ${response.statusText}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Async generator that paginates through ALL philosophy books on Gutendex,
 * yielding one book at a time.
 */
export async function* fetchAllPhilosophyBooks(): AsyncGenerator<GutenbergBook> {
  let url: string | null = buildSearchUrl();

  while (url) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Gutendex pagination failed: ${response.status} ${response.statusText}`);
    }

    const data = (await response.json()) as GutenbergSearchResult;

    for (const book of data.results) {
      yield book;
    }

    url = data.next;
  }
}
