import type { ParsedBook, ParsedChapter } from "./types";

export type { ParsedBook, ParsedChapter };

const GUTENBERG_START = /\*{3}\s*START OF THE PROJECT GUTENBERG EBOOK[^\n]*/i;
const GUTENBERG_END = /\*{3}\s*END OF THE PROJECT GUTENBERG EBOOK[^\n]*/i;

/**
 * Chapter heading patterns, tested in order.
 * Each pattern matches a line that starts a new chapter.
 */
const CHAPTER_PATTERNS = [
  // "CHAPTER I" or "CHAPTER 1" or "CHAPTER I." or "CHAPTER I: Title"
  /^CHAPTER\s+([IVXLCDM]+|\d+)\.?(\s*[.:\-—].*)?$/im,
  /^Chapter\s+([IVXLCDM]+|\d+)\.?(\s*[.:\-—].*)?$/m,
  // "BOOK I" etc.
  /^BOOK\s+([IVXLCDM]+|\d+)\.?(\s*[.:\-—].*)?$/im,
  /^Book\s+([IVXLCDM]+|\d+)\.?(\s*[.:\-—].*)?$/m,
  // "PART I" etc.
  /^PART\s+([IVXLCDM]+|\d+)\.?(\s*[.:\-—].*)?$/im,
  /^Part\s+([IVXLCDM]+|\d+)\.?(\s*[.:\-—].*)?$/m,
  // "LETTER I" etc.
  /^LETTER\s+([IVXLCDM]+|\d+)\.?(\s*[.:\-—].*)?$/im,
  /^Letter\s+([IVXLCDM]+|\d+)\.?(\s*[.:\-—].*)?$/m,
  // "DIALOGUE I" etc.
  /^DIALOGUE\s+([IVXLCDM]+|\d+)\.?(\s*[.:\-—].*)?$/im,
  /^Dialogue\s+([IVXLCDM]+|\d+)\.?(\s*[.:\-—].*)?$/m,
  // "QUESTION 1" etc. (e.g. Summa Theologica)
  /^QUESTION\s+([IVXLCDM]+|\d+)\.?(\s*[.:\-—].*)?$/im,
  /^Question\s+([IVXLCDM]+|\d+)\.?(\s*[.:\-—].*)?$/m,
  // "TREATISE ON ..." etc.
  /^TREATISE\s+(.{3,80})$/im,
  /^Treatise\s+(.{3,80})$/m,
];

/**
 * Pattern for ALL CAPS short lines followed by a blank line (potential chapter headers).
 */
const ALL_CAPS_HEADING = /^[A-Z][A-Z\s.,:;\-—'!?]{2,78}$/m;

/**
 * Parse a Project Gutenberg plain text file into structured chapters.
 */
export function parseGutenbergText(text: string): ParsedBook {
  const { header, body } = splitGutenbergParts(text);
  const { title, author } = extractTitleAuthor(header);
  const strippedBody = body.trim();

  if (!strippedBody) {
    return {
      title,
      author,
      chapters: [],
      metadata: {},
    };
  }

  const chapters = detectChapters(strippedBody);

  return {
    title,
    author,
    chapters,
    metadata: {},
  };
}

/**
 * Strip Gutenberg boilerplate (header and footer), returning just the book text.
 */
export function stripGutenbergBoilerplate(text: string): string {
  return splitGutenbergParts(text).body.trim();
}

/**
 * Split text into Gutenberg header and body.
 */
function splitGutenbergParts(text: string): { header: string; body: string } {
  let body = text;
  let header = "";

  // Strip header
  const startMatch = body.match(GUTENBERG_START);
  if (startMatch && startMatch.index !== undefined) {
    const endOfLine = body.indexOf("\n", startMatch.index);
    header = body.substring(0, startMatch.index + startMatch[0].length);
    body = endOfLine >= 0 ? body.substring(endOfLine + 1) : "";
  }

  // Strip footer
  const endMatch = body.match(GUTENBERG_END);
  if (endMatch && endMatch.index !== undefined) {
    body = body.substring(0, endMatch.index);
  }

  return { header, body };
}

/**
 * Extract title and author from the Gutenberg header area.
 * Looks for patterns like "Title: ..." and "Author: ..." in the header,
 * or falls back to the first substantial line.
 */
function extractTitleAuthor(header: string): {
  title: string;
  author: string;
} {
  let title = "Unknown Title";
  let author = "Unknown Author";

  // Look for explicit Title: and Author: lines
  const titleMatch = header.match(/^Title:\s*(.+)$/im);
  if (titleMatch) {
    title = titleMatch[1].trim();
  }

  const authorMatch = header.match(/^Author:\s*(.+)$/im);
  if (authorMatch) {
    author = authorMatch[1].trim();
  }

  return { title, author };
}

/**
 * Detect chapter boundaries and split text into chapters.
 */
function detectChapters(text: string): ParsedChapter[] {
  // Try each chapter pattern
  for (const pattern of CHAPTER_PATTERNS) {
    const chapters = splitByPattern(text, pattern);
    if (chapters.length > 1) return chapters;
  }

  // Try ALL CAPS headings followed by a blank line
  const capsChapters = splitByAllCapsHeadings(text);
  if (capsChapters.length > 1) return capsChapters;

  // No chapters detected — return everything as a single chapter
  return [
    {
      title: "Chapter 1",
      content: text.trim(),
      order: 0,
    },
  ];
}

/**
 * Split text by a regex pattern that matches chapter headings.
 */
function splitByPattern(text: string, pattern: RegExp): ParsedChapter[] {
  // Make the pattern global to find all matches
  const globalPattern = new RegExp(pattern.source, pattern.flags + "g");
  const matches: { index: number; title: string }[] = [];

  let match;
  while ((match = globalPattern.exec(text)) !== null) {
    matches.push({ index: match.index, title: match[0].trim() });
  }

  if (matches.length < 2) return [];

  const chapters: ParsedChapter[] = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index + matches[i].title.length;
    const end = i < matches.length - 1 ? matches[i + 1].index : text.length;
    const content = text.substring(start, end).trim();

    // Check for a subtitle on the next line(s)
    let title = matches[i].title;
    const nextLineMatch = content.match(/^([^\n]{1,100})\n/);
    if (
      nextLineMatch &&
      nextLineMatch[1].trim() &&
      !nextLineMatch[1].trim().match(/^[a-z]/)
    ) {
      // If the next line looks like a subtitle (short, possibly title case), include it
      const nextLine = nextLineMatch[1].trim();
      if (nextLine.length < 80) {
        title = `${title} — ${nextLine}`;
      }
    }

    chapters.push({
      title,
      content,
      order: i,
    });
  }

  return chapters;
}

/**
 * Split by ALL CAPS headings that are followed by a blank line.
 */
function splitByAllCapsHeadings(text: string): ParsedChapter[] {
  const lines = text.split("\n");
  const headingIndices: { lineIndex: number; title: string }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Check: all caps, reasonable length, followed by a blank line
    if (
      ALL_CAPS_HEADING.test(line) &&
      line.length >= 3 &&
      line.length < 80 &&
      i + 1 < lines.length &&
      lines[i + 1].trim() === ""
    ) {
      // Skip common non-chapter headings
      if (isBoilerplateHeading(line)) continue;
      headingIndices.push({ lineIndex: i, title: line });
    }
  }

  if (headingIndices.length < 2) return [];

  const chapters: ParsedChapter[] = [];
  for (let i = 0; i < headingIndices.length; i++) {
    const startLine = headingIndices[i].lineIndex + 1;
    const endLine =
      i < headingIndices.length - 1
        ? headingIndices[i + 1].lineIndex
        : lines.length;
    const content = lines.slice(startLine, endLine).join("\n").trim();
    chapters.push({
      title: headingIndices[i].title,
      content,
      order: i,
    });
  }

  return chapters;
}

/**
 * Check if an ALL CAPS heading is likely boilerplate rather than a chapter.
 */
function isBoilerplateHeading(line: string): boolean {
  const boilerplate = [
    "CONTENTS",
    "TABLE OF CONTENTS",
    "PREFACE",
    "FOREWORD",
    "INTRODUCTION",
    "APPENDIX",
    "INDEX",
    "GLOSSARY",
    "BIBLIOGRAPHY",
    "NOTES",
    "FOOTNOTES",
    "ACKNOWLEDGMENTS",
    "ACKNOWLEDGEMENTS",
    "COPYRIGHT",
    "DEDICATION",
    "EPILOGUE",
    "PROLOGUE",
  ];
  return boilerplate.includes(line.trim().toUpperCase());
}
