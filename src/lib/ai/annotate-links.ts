import type { DefinitionDraft } from "./types";

/**
 * Deterministic, code-side link insertion for the annotation pipeline.
 *
 * Replaces the former AI "annotate" call (step 3): the definitions data from
 * steps 1-2 already records, per term, which sections it occurs in and which
 * anchor ID each occurrence carries — so the [term](#anchor-id) links can be
 * inserted with plain string matching instead of asking the model to re-emit
 * the full section text.
 */

/** A character range in the section text claimed by a link. */
type ClaimedLink = {
  start: number;
  end: number;
  anchorId: string;
};

/**
 * Insert [matched text](#anchorId) markdown links into each section.
 *
 * Rules:
 * - A term is only linked in sections where it has a recorded occurrence
 *   (a link without a matching occurrence would fail verify-links).
 * - Matching is case-insensitive and whole-word (Unicode-aware boundaries).
 * - Longer terms win: compound phrases ("ontological poverty") claim their
 *   character ranges before their parts ("ontological") are considered.
 * - Within a section, textual matches consume the term's occurrence anchors
 *   in array order (def-slug, def-slug-2, ...). If there are more matches
 *   than recorded occurrences, the extra matches reuse the last anchor so
 *   every appearance stays linked.
 * - Link text preserves the original casing from the section content.
 */
export function annotateLinks(
  sections: Array<{ sectionKey: string; content: string }>,
  definitions: DefinitionDraft[],
): Array<{ sectionKey: string; markdownContent: string }> {
  return sections.map((section) => ({
    sectionKey: section.sectionKey,
    markdownContent: annotateSection(section.sectionKey, section.content, definitions),
  }));
}

/** Insert links into a single section's content. */
function annotateSection(
  sectionKey: string,
  content: string,
  definitions: DefinitionDraft[],
): string {
  // Collect the terms applicable to this section, each with its anchor
  // sequence (occurrence array order = textual order of appearance).
  const termAnchors = definitions
    .map((def) => ({
      term: def.term,
      anchorIds: def.occurrences
        .filter((occ) => occ.sectionKey === sectionKey)
        .map((occ) => occ.anchorId),
    }))
    .filter((t) => t.term.length > 0 && t.anchorIds.length > 0);

  if (termAnchors.length === 0) return content;

  // Longest terms first so compound phrases claim their ranges before
  // their constituent words. Array.prototype.sort is stable, so equal-length
  // terms keep their definitions-array order.
  termAnchors.sort((a, b) => b.term.length - a.term.length);

  const claimed: ClaimedLink[] = [];

  for (const { term, anchorIds } of termAnchors) {
    // Whole-word, case-insensitive match with Unicode-aware boundaries:
    // the character before and after the term must not be a letter or digit,
    // so punctuation, quotes, and string edges all count as boundaries.
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}])${escapeRegExp(term)}(?![\\p{L}\\p{N}])`,
      "giu",
    );

    let matchIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(content)) !== null) {
      const start = match.index;
      const end = start + match[0].length;

      // Skip matches inside a range already claimed by a longer term —
      // skipped matches do NOT consume an anchor.
      if (claimed.some((c) => start < c.end && end > c.start)) continue;

      // Matches consume anchors in order; extras reuse the last anchor so
      // every appearance is linked (readers never scroll back).
      const anchorId = anchorIds[Math.min(matchIndex, anchorIds.length - 1)];
      claimed.push({ start, end, anchorId });
      matchIndex++;
    }
  }

  if (claimed.length === 0) return content;

  // Rebuild the string from sorted ranges so insertions never shift the
  // offsets of links that come after them.
  claimed.sort((a, b) => a.start - b.start);

  let result = "";
  let cursor = 0;
  for (const { start, end, anchorId } of claimed) {
    result += content.slice(cursor, start);
    result += `[${content.slice(start, end)}](#${anchorId})`;
    cursor = end;
  }
  result += content.slice(cursor);

  return result;
}

/** Escape regex metacharacters so term text matches literally. */
function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
