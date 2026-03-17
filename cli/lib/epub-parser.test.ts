import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { parseEpub, extractTextFromXhtml } from "./epub-parser";

describe("extractTextFromXhtml", () => {
  it("extracts text from simple paragraphs", () => {
    const html = `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<body>
  <p>First paragraph.</p>
  <p>Second paragraph.</p>
</body>
</html>`;
    const result = extractTextFromXhtml(html);
    expect(result).toContain("First paragraph.");
    expect(result).toContain("Second paragraph.");
    expect(result).toContain("\n\n");
  });

  it("strips HTML tags but preserves text", () => {
    const html = `<html><body>
  <p>This is <b>bold</b> and <i>italic</i> text.</p>
  <p>Another <a href="link">linked</a> paragraph.</p>
</body></html>`;
    const result = extractTextFromXhtml(html);
    expect(result).toContain("This is bold and italic text.");
    expect(result).toContain("Another linked paragraph.");
    expect(result).not.toContain("<b>");
    expect(result).not.toContain("<a");
  });

  it("handles headings as block elements", () => {
    const html = `<html><body>
  <h1>Chapter Title</h1>
  <p>Chapter content here.</p>
</body></html>`;
    const result = extractTextFromXhtml(html);
    expect(result).toContain("Chapter Title");
    expect(result).toContain("Chapter content here.");
  });

  it("removes script and style elements", () => {
    const html = `<html><body>
  <style>body { color: red; }</style>
  <script>alert("hi");</script>
  <p>Visible text.</p>
</body></html>`;
    const result = extractTextFromXhtml(html);
    expect(result).toContain("Visible text.");
    expect(result).not.toContain("color: red");
    expect(result).not.toContain("alert");
  });

  it("handles empty body", () => {
    const html = `<html><body></body></html>`;
    const result = extractTextFromXhtml(html);
    expect(result).toBe("");
  });
});

describe("parseEpub — OPF metadata extraction", () => {
  it("extracts title, author, and metadata from OPF", async () => {
    const zip = await buildMockEpub({
      title: "Test Book",
      author: "Jane Doe",
      language: "en",
      publisher: "Test Press",
      chapters: [{ title: "Chapter 1", content: "<p>Hello world. ".repeat(20) + "</p>" }],
    });

    const buffer = Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
    const book = await parseEpub(buffer);

    expect(book.title).toBe("Test Book");
    expect(book.author).toBe("Jane Doe");
    expect(book.metadata.language).toBe("en");
    expect(book.metadata.publisher).toBe("Test Press");
  });

  it("falls back to Unknown for missing metadata", async () => {
    const zip = await buildMockEpub({
      chapters: [{ title: "Ch 1", content: "<p>Some text content here. ".repeat(20) + "</p>" }],
    });

    // Overwrite OPF with minimal metadata
    zip.file(
      "OEBPS/content.opf",
      `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
  </metadata>
  <manifest>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
  </manifest>
  <spine toc="ncx">
    <itemref idref="ch1"/>
  </spine>
</package>`
    );

    const buffer = Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
    const book = await parseEpub(buffer);

    expect(book.title).toBe("Unknown Title");
    expect(book.author).toBe("Unknown Author");
  });
});

describe("parseEpub — chapter extraction", () => {
  it("extracts chapters matched to TOC entries", async () => {
    const zip = await buildMockEpub({
      title: "Multi Chapter",
      author: "Author",
      chapters: [
        {
          title: "Introduction",
          content:
            "<p>" + "This is the introduction with enough text to not be skipped. ".repeat(5) + "</p>",
        },
        {
          title: "The Journey Begins",
          content:
            "<p>" + "And so the journey begins with a long paragraph. ".repeat(5) + "</p>",
        },
        {
          title: "Conclusion",
          content:
            "<p>" + "In conclusion, we learned many things along the way. ".repeat(5) + "</p>",
        },
      ],
    });

    const buffer = Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
    const book = await parseEpub(buffer);

    expect(book.chapters.length).toBe(3);
    expect(book.chapters[0].title).toBe("Introduction");
    expect(book.chapters[1].title).toBe("The Journey Begins");
    expect(book.chapters[2].title).toBe("Conclusion");
    expect(book.chapters[0].order).toBe(0);
    expect(book.chapters[1].order).toBe(1);
    expect(book.chapters[2].order).toBe(2);
    expect(book.chapters[0].content).toContain("introduction");
    expect(book.chapters[1].content).toContain("journey begins");
  });

  it("skips very short spine items", async () => {
    const zip = await buildMockEpub({
      title: "With Title Page",
      author: "Author",
      chapters: [
        { title: "Title Page", content: "<p>Short</p>" },
        {
          title: "Real Chapter",
          content:
            "<p>" + "This is the real chapter with substantial content that should not be skipped. ".repeat(5) + "</p>",
        },
      ],
    });

    const buffer = Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
    const book = await parseEpub(buffer);

    // Title page should be skipped (too short)
    expect(book.chapters.length).toBe(1);
    expect(book.chapters[0].title).toBe("Real Chapter");
  });

  it("generates fallback chapter titles when no TOC", async () => {
    const zip = await buildMockEpub({
      title: "No TOC",
      author: "Author",
      chapters: [
        {
          title: "Ch1",
          content:
            "<p>" + "First chapter has enough content. ".repeat(10) + "</p>",
        },
        {
          title: "Ch2",
          content:
            "<p>" + "Second chapter also has enough content. ".repeat(10) + "</p>",
        },
      ],
      skipToc: true,
    });

    const buffer = Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
    const book = await parseEpub(buffer);

    expect(book.chapters.length).toBe(2);
    expect(book.chapters[0].title).toBe("Chapter 1");
    expect(book.chapters[1].title).toBe("Chapter 2");
  });
});

/**
 * Helper to build a minimal mock EPUB ZIP.
 */
async function buildMockEpub(opts: {
  title?: string;
  author?: string;
  language?: string;
  publisher?: string;
  chapters: { title: string; content: string }[];
  skipToc?: boolean;
}): Promise<JSZip> {
  const zip = new JSZip();
  const title = opts.title || "Unknown Title";
  const author = opts.author || "Unknown Author";

  // mimetype
  zip.file("mimetype", "application/epub+zip");

  // container.xml
  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  // Build manifest and spine entries
  const manifestItems = opts.chapters
    .map(
      (_, i) =>
        `    <item id="ch${i + 1}" href="ch${i + 1}.xhtml" media-type="application/xhtml+xml"/>`
    )
    .join("\n");

  const ncxManifest = opts.skipToc
    ? ""
    : `    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`;

  const spineItems = opts.chapters
    .map((_, i) => `    <itemref idref="ch${i + 1}"/>`)
    .join("\n");

  // content.opf
  zip.file(
    "OEBPS/content.opf",
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${title}</dc:title>
    <dc:creator>${author}</dc:creator>
${opts.language ? `    <dc:language>${opts.language}</dc:language>` : ""}
${opts.publisher ? `    <dc:publisher>${opts.publisher}</dc:publisher>` : ""}
  </metadata>
  <manifest>
${manifestItems}
${ncxManifest}
  </manifest>
  <spine toc="ncx">
${spineItems}
  </spine>
</package>`
  );

  // Chapter XHTML files
  for (let i = 0; i < opts.chapters.length; i++) {
    zip.file(
      `OEBPS/ch${i + 1}.xhtml`,
      `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>${opts.chapters[i].title}</title></head>
<body>
  ${opts.chapters[i].content}
</body>
</html>`
    );
  }

  // NCX TOC
  if (!opts.skipToc) {
    const navPoints = opts.chapters
      .map(
        (ch, i) =>
          `    <navPoint id="np${i + 1}" playOrder="${i + 1}">
      <navLabel><text>${ch.title}</text></navLabel>
      <content src="ch${i + 1}.xhtml"/>
    </navPoint>`
      )
      .join("\n");

    zip.file(
      "OEBPS/toc.ncx",
      `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="test-uid"/>
  </head>
  <docTitle><text>${title}</text></docTitle>
  <navMap>
${navPoints}
  </navMap>
</ncx>`
    );
  }

  return zip;
}
