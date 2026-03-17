import JSZip from "jszip";
import * as cheerio from "cheerio";
import type { ParsedBook, ParsedChapter } from "./types";

export type { ParsedBook, ParsedChapter };

interface ManifestItem {
  id: string;
  href: string;
  mediaType: string;
  properties?: string;
}

interface TocEntry {
  title: string;
  src: string; // href (possibly with fragment)
  order: number;
}

/**
 * Parse an EPUB file buffer into structured chapters.
 */
export async function parseEpub(buffer: Buffer): Promise<ParsedBook> {
  const zip = await JSZip.loadAsync(buffer);

  // 1. Find the OPF file path from container.xml
  const opfPath = await findOpfPath(zip);
  const opfDir = opfPath.includes("/")
    ? opfPath.substring(0, opfPath.lastIndexOf("/") + 1)
    : "";

  // 2. Parse the OPF file
  const opfContent = await readZipFile(zip, opfPath);
  if (!opfContent) {
    throw new Error(`Could not read OPF file at ${opfPath}`);
  }
  const opf$ = cheerio.load(opfContent, { xml: true });
  const metadata = extractMetadata(opf$);
  const manifest = extractManifest(opf$);
  const spineItemRefs = extractSpine(opf$);

  // 3. Parse TOC (NCX or nav document)
  const toc = await extractToc(zip, manifest, opfDir);

  // 4. Extract text from each spine item
  const spineTexts: { id: string; href: string; text: string }[] = [];
  for (const idref of spineItemRefs) {
    const item = manifest.get(idref);
    if (!item) continue;
    const fullPath = resolveHref(opfDir, item.href);
    const content = await readZipFile(zip, fullPath);
    if (!content) continue;
    const text = extractTextFromXhtml(content);
    spineTexts.push({ id: idref, href: item.href, text });
  }

  // 5. Match spine items to TOC entries and build chapters
  const chapters = buildChapters(spineTexts, toc);

  return {
    title: metadata.title,
    author: metadata.author,
    chapters,
    metadata: {
      language: metadata.language,
      publisher: metadata.publisher,
      date: metadata.date,
      rights: metadata.rights,
      description: metadata.description,
    },
  };
}

/**
 * Find the OPF file path from META-INF/container.xml.
 */
async function findOpfPath(zip: JSZip): Promise<string> {
  const containerXml = await readZipFile(zip, "META-INF/container.xml");
  if (!containerXml) {
    throw new Error("Missing META-INF/container.xml — not a valid EPUB");
  }
  const $ = cheerio.load(containerXml, { xml: true });
  const rootfile = $("rootfile").first();
  const fullPath = rootfile.attr("full-path");
  if (!fullPath) {
    throw new Error("Could not find OPF path in container.xml");
  }
  return fullPath;
}

/**
 * Extract metadata from OPF.
 */
function extractMetadata($: cheerio.CheerioAPI) {
  const getText = (selector: string): string | undefined => {
    const el = $(selector).first();
    return el.length ? el.text().trim() || undefined : undefined;
  };

  return {
    title: getText("metadata dc\\:title, metadata title") || "Unknown Title",
    author:
      getText("metadata dc\\:creator, metadata creator") || "Unknown Author",
    language: getText("metadata dc\\:language, metadata language"),
    publisher: getText("metadata dc\\:publisher, metadata publisher"),
    date: getText("metadata dc\\:date, metadata date"),
    rights: getText("metadata dc\\:rights, metadata rights"),
    description: getText("metadata dc\\:description, metadata description"),
  };
}

/**
 * Extract manifest items from OPF, keyed by id.
 */
function extractManifest($: cheerio.CheerioAPI): Map<string, ManifestItem> {
  const items = new Map<string, ManifestItem>();
  $("manifest item").each((_, el) => {
    const item = $(el);
    const id = item.attr("id");
    const href = item.attr("href");
    const mediaType = item.attr("media-type");
    if (id && href && mediaType) {
      items.set(id, {
        id,
        href,
        mediaType,
        properties: item.attr("properties") || undefined,
      });
    }
  });
  return items;
}

/**
 * Extract spine reading order from OPF (list of idref values).
 */
function extractSpine($: cheerio.CheerioAPI): string[] {
  const refs: string[] = [];
  $("spine itemref").each((_, el) => {
    const idref = $(el).attr("idref");
    if (idref) refs.push(idref);
  });
  return refs;
}

/**
 * Extract table of contents from NCX file or EPUB3 nav document.
 */
async function extractToc(
  zip: JSZip,
  manifest: Map<string, ManifestItem>,
  opfDir: string
): Promise<TocEntry[]> {
  // Try EPUB3 nav document first
  for (const [, item] of manifest) {
    if (item.properties && item.properties.includes("nav")) {
      const fullPath = resolveHref(opfDir, item.href);
      const content = await readZipFile(zip, fullPath);
      if (content) {
        const entries = parseNavDocument(content);
        if (entries.length > 0) return entries;
      }
    }
  }

  // Fall back to NCX
  for (const [, item] of manifest) {
    if (item.mediaType === "application/x-dtbncx+xml") {
      const fullPath = resolveHref(opfDir, item.href);
      const content = await readZipFile(zip, fullPath);
      if (content) {
        const entries = parseNcx(content);
        if (entries.length > 0) return entries;
      }
    }
  }

  return [];
}

/**
 * Parse an EPUB3 nav document (XHTML with <nav epub:type="toc">).
 */
function parseNavDocument(html: string): TocEntry[] {
  const $ = cheerio.load(html, { xml: true });
  const entries: TocEntry[] = [];
  let order = 0;

  // Find the TOC nav element
  const tocNav =
    $('nav[epub\\:type="toc"]').length > 0
      ? $('nav[epub\\:type="toc"]')
      : $('nav[type="toc"]').length > 0
        ? $('nav[type="toc"]')
        : $("nav").first();

  if (!tocNav.length) return [];

  // Get direct <li> elements (top-level TOC entries)
  tocNav.find("ol > li").each((_, el) => {
    const li = $(el);
    const a = li.children("a").first();
    if (a.length) {
      const title = a.text().trim();
      const src = a.attr("href");
      if (title && src) {
        entries.push({ title, src, order: order++ });
      }
    }
  });

  return entries;
}

/**
 * Parse an NCX file for navPoint entries.
 */
function parseNcx(xml: string): TocEntry[] {
  const $ = cheerio.load(xml, { xml: true });
  const entries: TocEntry[] = [];
  let order = 0;

  $("navPoint").each((_, el) => {
    const point = $(el);
    const title = point.children("navLabel").find("text").first().text().trim();
    const src = point.children("content").first().attr("src");
    if (title && src) {
      entries.push({ title, src, order: order++ });
    }
  });

  return entries;
}

/**
 * Extract plain text from an XHTML document, preserving paragraph breaks.
 */
export function extractTextFromXhtml(html: string): string {
  const $ = cheerio.load(html, { xml: true });

  // Remove script and style elements
  $("script, style").remove();

  const blocks: string[] = [];
  const blockTags = new Set([
    "p",
    "div",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "blockquote",
    "li",
    "tr",
    "pre",
    "section",
    "article",
  ]);

  // Walk through body (or root if no body)
  const body = $("body");
  const root = body.length ? body : $.root();

  // Use body for find operations if available, otherwise root
  const container = body.length ? body : $("*").first();
  container.find("*").each((_, el) => {
    const tag = el.type === "tag" ? el.tagName?.toLowerCase() : undefined;
    if (tag && blockTags.has(tag)) {
      // Get text including children for leaf block elements
      const fullText = $(el).text().trim();
      if (fullText) {
        blocks.push(fullText);
      }
    }
  });

  // If no block elements found, just get all text
  if (blocks.length === 0) {
    const allText = body.length ? body.text().trim() : $.root().text().trim();
    return allText;
  }

  // Deduplicate nested blocks (parent block text includes child text)
  const result = deduplicateBlocks(blocks);
  return result.join("\n\n");
}

/**
 * Remove duplicate text that appears because of nested block elements.
 * If one block's text is a substring of a preceding block, skip it.
 */
function deduplicateBlocks(blocks: string[]): string[] {
  const result: string[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const current = blocks[i];
    let isDuplicate = false;
    // Check if this block is contained within a nearby previous block
    for (let j = Math.max(0, i - 5); j < i; j++) {
      if (blocks[j].includes(current)) {
        isDuplicate = true;
        break;
      }
    }
    if (!isDuplicate) {
      result.push(current);
    }
  }
  return result;
}

/**
 * Build chapters by matching spine items to TOC entries.
 * A single TOC entry may span multiple XHTML files.
 */
function buildChapters(
  spineTexts: { id: string; href: string; text: string }[],
  toc: TocEntry[]
): ParsedChapter[] {
  if (toc.length === 0) {
    // No TOC — each substantial spine item becomes a chapter
    return buildChaptersWithoutToc(spineTexts);
  }

  // Normalize TOC src paths (strip fragment identifiers for file matching)
  const tocByFile = toc.map((entry) => ({
    ...entry,
    file: entry.src.split("#")[0],
  }));

  // Assign each spine item to a TOC entry
  const chapters: Map<number, { title: string; texts: string[] }> = new Map();
  let currentTocIndex = -1;

  for (const spine of spineTexts) {
    const spineFile = spine.href.split("#")[0];

    // Check if this spine item starts a new TOC entry
    const matchingTocIndex = tocByFile.findIndex(
      (t) =>
        t.file === spineFile ||
        spineFile.endsWith(t.file) ||
        t.file.endsWith(spineFile)
    );

    if (matchingTocIndex >= 0) {
      currentTocIndex = matchingTocIndex;
    }

    if (currentTocIndex < 0) {
      // Before any TOC entry — skip or add as "Front Matter"
      if (spine.text.length >= 100) {
        currentTocIndex = -2; // sentinel for front matter
        if (!chapters.has(-2)) {
          chapters.set(-2, { title: "Front Matter", texts: [] });
        }
        chapters.get(-2)!.texts.push(spine.text);
      }
      continue;
    }

    if (!chapters.has(currentTocIndex)) {
      const title =
        currentTocIndex >= 0
          ? tocByFile[currentTocIndex].title
          : "Front Matter";
      chapters.set(currentTocIndex, { title, texts: [] });
    }
    chapters.get(currentTocIndex)!.texts.push(spine.text);
  }

  // Build final chapter list
  const result: ParsedChapter[] = [];
  let order = 0;

  const sortedKeys = [...chapters.keys()].sort((a, b) => a - b);
  for (const key of sortedKeys) {
    const ch = chapters.get(key)!;
    const content = ch.texts.join("\n\n");
    // Skip very short chapters
    if (content.length < 100) continue;
    result.push({ title: ch.title, content, order: order++ });
  }

  return result;
}

/**
 * Build chapters when there is no TOC.
 * Each substantial spine item becomes its own chapter.
 */
function buildChaptersWithoutToc(
  spineTexts: { id: string; href: string; text: string }[]
): ParsedChapter[] {
  const chapters: ParsedChapter[] = [];
  let order = 0;

  for (const spine of spineTexts) {
    if (spine.text.length < 100) continue;
    chapters.push({
      title: `Chapter ${order + 1}`,
      content: spine.text,
      order: order++,
    });
  }

  return chapters;
}

/**
 * Resolve an href relative to the OPF directory.
 */
function resolveHref(opfDir: string, href: string): string {
  // Decode URI-encoded characters
  const decoded = decodeURIComponent(href);
  return opfDir + decoded;
}

/**
 * Read a file from the ZIP archive, returning its text content or null.
 */
async function readZipFile(
  zip: JSZip,
  path: string
): Promise<string | null> {
  const file = zip.file(path);
  if (!file) {
    // Try case-insensitive lookup
    const lowerPath = path.toLowerCase();
    for (const [name, entry] of Object.entries(zip.files)) {
      if (name.toLowerCase() === lowerPath && !entry.dir) {
        return entry.async("string");
      }
    }
    return null;
  }
  return file.async("string");
}
