import type { SectionBoundary, SectionContent } from "../../src/lib/ai/types";

/**
 * Collapse all whitespace runs (spaces, tabs, newlines) into a single space.
 */
function normalizeWhitespace(s: string): string {
  return s.replace(/\s+/g, " ");
}

/**
 * Strip everything that's not alphanumeric, then lowercase.
 * This is the most aggressive normalization — handles whitespace,
 * punctuation, quote variants, dashes, zero-width chars, etc.
 */
function alphanumOnly(s: string): string {
  return s.replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
}

/**
 * Find `marker` in `text` starting from `searchFrom`, with fuzzy matching.
 * Returns the position in the ORIGINAL text where the match starts, or -1.
 *
 * Strategy:
 * 1. Exact match (fastest)
 * 2. Alphanumeric-only match (strips all punctuation, whitespace, quotes, etc.)
 *    Maps position back to original text via a position index.
 */
function indexOfNormalized(text: string, marker: string, searchFrom: number): number {
  // 1. Exact match (fast path)
  const exact = text.indexOf(marker, searchFrom);
  if (exact !== -1) return exact;

  // 2. Alphanumeric-only matching
  const slice = text.slice(searchFrom);
  const alphaMarker = alphanumOnly(marker);
  if (alphaMarker.length === 0) return -1;

  // Build stripped text + position map: strippedPositions[i] = original index of stripped char i
  const strippedChars: string[] = [];
  const strippedPositions: number[] = [];
  for (let i = 0; i < slice.length; i++) {
    const ch = slice[i];
    if (/[a-zA-Z0-9]/.test(ch)) {
      strippedChars.push(ch.toLowerCase());
      strippedPositions.push(i);
    }
  }

  const strippedText = strippedChars.join("");
  const matchIdx = strippedText.indexOf(alphaMarker);
  if (matchIdx === -1) return -1;

  return searchFrom + strippedPositions[matchIdx];
}

/**
 * Splits raw chapter text into sections based on boundary markers.
 *
 * The AI returns lightweight boundary markers (first ~10-20 words of each section),
 * and this function splits the actual text at those boundaries.
 *
 * Matching is whitespace-normalized: the marker "foo bar baz" will match
 * "foo\n      bar   baz" in the source text. This handles EPUB formatting
 * where text has embedded newlines and indentation.
 *
 * Algorithm:
 * 1. For each boundary, find its startMarker in the raw text (whitespace-normalized)
 * 2. Search for each marker after the previous boundary's position (sequential matching)
 * 3. Each boundary marks where the previous section ends and the new one begins
 * 4. The last section extends to the end of the text
 * 5. All section content is trimmed of leading/trailing whitespace
 */
export function splitTextAtBoundaries(
  rawText: string,
  boundaries: SectionBoundary[]
): SectionContent[] {
  if (boundaries.length === 0) {
    return [];
  }

  // Find the position of each startMarker in the text, searching sequentially
  const markerPositions: number[] = [];
  let searchFrom = 0;

  for (const boundary of boundaries) {
    let pos = indexOfNormalized(rawText, boundary.startMarker, searchFrom);

    // Fallback: if full marker fails, try progressively shorter prefixes.
    // The AI sometimes copies markers with small inaccuracies at the end
    // (e.g., missing punctuation). The first ~8 words are usually enough.
    if (pos === -1) {
      const words = boundary.startMarker.split(/\s+/);
      for (let len = Math.min(words.length - 1, 12); len >= 6 && pos === -1; len--) {
        const prefix = words.slice(0, len).join(" ");
        pos = indexOfNormalized(rawText, prefix, searchFrom);
      }
    }

    if (pos === -1) {
      throw new Error(
        `startMarker not found for section "${boundary.sectionKey}": "${boundary.startMarker}"`
      );
    }
    markerPositions.push(pos);
    // Next search starts after this marker's beginning to handle duplicates
    searchFrom = pos + 1;
  }

  // Validate markers appear in ascending order
  for (let i = 1; i < markerPositions.length; i++) {
    if (markerPositions[i] <= markerPositions[i - 1]) {
      throw new Error(
        `startMarkers are in wrong order: "${boundaries[i].sectionKey}" ` +
          `(position ${markerPositions[i]}) appears before or at ` +
          `"${boundaries[i - 1].sectionKey}" (position ${markerPositions[i - 1]})`
      );
    }
  }

  // Slice the text into sections
  const sections: SectionContent[] = [];

  for (let i = 0; i < boundaries.length; i++) {
    const start = markerPositions[i];
    const end = i < boundaries.length - 1 ? markerPositions[i + 1] : rawText.length;
    const content = rawText.slice(start, end).trim();

    sections.push({
      sectionKey: boundaries[i].sectionKey,
      title: boundaries[i].title,
      description: boundaries[i].description,
      content,
      order: i,
    });
  }

  return sections;
}

// Export for testing
export { indexOfNormalized };
