import { describe, it, expect } from "vitest";
import {
  parseGutenbergText,
  stripGutenbergBoilerplate,
} from "./text-parser";

const GUTENBERG_HEADER = `The Project Gutenberg eBook of Test Book

Title: A Great Novel
Author: John Smith

Release date: January 1, 2020

*** START OF THE PROJECT GUTENBERG EBOOK A GREAT NOVEL ***`;

const GUTENBERG_FOOTER = `*** END OF THE PROJECT GUTENBERG EBOOK A GREAT NOVEL ***

End of the Project Gutenberg EBook of A Great Novel, by John Smith`;

function wrapGutenberg(body: string): string {
  return `${GUTENBERG_HEADER}\n\n${body}\n\n${GUTENBERG_FOOTER}`;
}

describe("stripGutenbergBoilerplate", () => {
  it("strips header and footer markers", () => {
    const body = "This is the actual book text.";
    const text = wrapGutenberg(body);
    const result = stripGutenbergBoilerplate(text);
    expect(result).toBe(body);
  });

  it("handles text without Gutenberg markers", () => {
    const text = "Just plain text with no markers.";
    const result = stripGutenbergBoilerplate(text);
    expect(result).toBe(text);
  });

  it("strips only header if no footer marker", () => {
    const text = `${GUTENBERG_HEADER}\n\nBook content here.`;
    const result = stripGutenbergBoilerplate(text);
    expect(result).toBe("Book content here.");
  });

  it("strips only footer if no header marker", () => {
    const text = `Book content here.\n\n${GUTENBERG_FOOTER}`;
    const result = stripGutenbergBoilerplate(text);
    expect(result).toBe("Book content here.");
  });
});

describe("parseGutenbergText — title and author extraction", () => {
  it("extracts title and author from header", () => {
    const text = wrapGutenberg("Some content.");
    const book = parseGutenbergText(text);
    expect(book.title).toBe("A Great Novel");
    expect(book.author).toBe("John Smith");
  });

  it("returns Unknown when no title/author found", () => {
    const text = "*** START OF THE PROJECT GUTENBERG EBOOK ***\nContent";
    const book = parseGutenbergText(text);
    expect(book.title).toBe("Unknown Title");
    expect(book.author).toBe("Unknown Author");
  });
});

describe("parseGutenbergText — chapter detection with CHAPTER pattern", () => {
  it("detects CHAPTER I, CHAPTER II pattern", () => {
    const body = [
      "CHAPTER I",
      "",
      "This is the first chapter content that is long enough to be included.",
      "",
      "CHAPTER II",
      "",
      "This is the second chapter which also has enough text.",
    ].join("\n");
    const text = wrapGutenberg(body);
    const book = parseGutenbergText(text);

    expect(book.chapters.length).toBe(2);
    expect(book.chapters[0].title).toBe("CHAPTER I");
    expect(book.chapters[0].content).toContain("first chapter");
    expect(book.chapters[1].title).toBe("CHAPTER II");
    expect(book.chapters[1].content).toContain("second chapter");
  });

  it("detects Chapter 1, Chapter 2 pattern", () => {
    const body = [
      "Chapter 1",
      "",
      "First chapter text here with content.",
      "",
      "Chapter 2",
      "",
      "Second chapter text here with content.",
    ].join("\n");
    const text = wrapGutenberg(body);
    const book = parseGutenbergText(text);

    expect(book.chapters.length).toBe(2);
    expect(book.chapters[0].title).toBe("Chapter 1");
    expect(book.chapters[1].title).toBe("Chapter 2");
  });

  it("detects CHAPTER with Roman numerals like XIV", () => {
    const body = [
      "CHAPTER XIV",
      "",
      "Content of chapter fourteen right here.",
      "",
      "CHAPTER XV",
      "",
      "Content of chapter fifteen right here.",
    ].join("\n");
    const text = wrapGutenberg(body);
    const book = parseGutenbergText(text);

    expect(book.chapters.length).toBe(2);
    expect(book.chapters[0].title).toBe("CHAPTER XIV");
    expect(book.chapters[1].title).toBe("CHAPTER XV");
  });
});

describe("parseGutenbergText — BOOK pattern", () => {
  it("detects BOOK I, BOOK II pattern", () => {
    const body = [
      "BOOK I",
      "",
      "The first book begins with some text.",
      "",
      "BOOK II",
      "",
      "The second book continues the narrative.",
    ].join("\n");
    const text = wrapGutenberg(body);
    const book = parseGutenbergText(text);

    expect(book.chapters.length).toBe(2);
    expect(book.chapters[0].title).toBe("BOOK I");
    expect(book.chapters[1].title).toBe("BOOK II");
  });
});

describe("parseGutenbergText — PART pattern", () => {
  it("detects PART I, PART II pattern", () => {
    const body = [
      "PART I",
      "",
      "The first part of the story.",
      "",
      "PART II",
      "",
      "The second part of the story.",
    ].join("\n");
    const text = wrapGutenberg(body);
    const book = parseGutenbergText(text);

    expect(book.chapters.length).toBe(2);
    expect(book.chapters[0].title).toBe("PART I");
    expect(book.chapters[1].title).toBe("PART II");
  });
});

describe("parseGutenbergText — LETTER pattern", () => {
  it("detects LETTER I, LETTER II pattern", () => {
    const body = [
      "LETTER I",
      "",
      "My dearest friend, I write to you today.",
      "",
      "LETTER II",
      "",
      "It has been some time since my last letter.",
    ].join("\n");
    const text = wrapGutenberg(body);
    const book = parseGutenbergText(text);

    expect(book.chapters.length).toBe(2);
    expect(book.chapters[0].title).toBe("LETTER I");
    expect(book.chapters[1].title).toBe("LETTER II");
  });
});

describe("parseGutenbergText — no chapter markers", () => {
  it("returns a single chapter when no markers found", () => {
    const body =
      "This is just a plain text with no chapter markers at all. It should be returned as a single chapter.";
    const text = wrapGutenberg(body);
    const book = parseGutenbergText(text);

    expect(book.chapters.length).toBe(1);
    expect(book.chapters[0].title).toBe("Chapter 1");
    expect(book.chapters[0].content).toContain("plain text");
    expect(book.chapters[0].order).toBe(0);
  });

  it("returns empty chapters for empty body", () => {
    const text = `${GUTENBERG_HEADER}\n\n${GUTENBERG_FOOTER}`;
    const book = parseGutenbergText(text);
    expect(book.chapters.length).toBe(0);
  });
});

describe("parseGutenbergText — chapter ordering", () => {
  it("assigns sequential order numbers", () => {
    const body = [
      "CHAPTER I",
      "",
      "Content one.",
      "",
      "CHAPTER II",
      "",
      "Content two.",
      "",
      "CHAPTER III",
      "",
      "Content three.",
    ].join("\n");
    const text = wrapGutenberg(body);
    const book = parseGutenbergText(text);

    expect(book.chapters[0].order).toBe(0);
    expect(book.chapters[1].order).toBe(1);
    expect(book.chapters[2].order).toBe(2);
  });
});

describe("parseGutenbergText — Roman numeral detection", () => {
  it("handles complex Roman numerals (XLII, LXIV, etc.)", () => {
    const body = [
      "CHAPTER XLII",
      "",
      "Content of chapter forty-two.",
      "",
      "CHAPTER XLIII",
      "",
      "Content of chapter forty-three.",
    ].join("\n");
    const text = wrapGutenberg(body);
    const book = parseGutenbergText(text);

    expect(book.chapters.length).toBe(2);
    expect(book.chapters[0].title).toBe("CHAPTER XLII");
    expect(book.chapters[1].title).toBe("CHAPTER XLIII");
  });
});
