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

/** Matches the anchor portion of a definition link: `](#def-...)`. */
const ANCHOR_IN_MARKDOWN = /\]\(#(def-[a-z0-9-]+)\)/g;

/**
 * Drop definition occurrences that received no link in the annotated markdown.
 *
 * The batched annotator can record an occurrence for a bare term that only ever
 * appears inside a compound phrase (e.g. "ontological" recorded standalone where
 * only "ontological poverty" occurs in the text). annotateLinks correctly links
 * nothing for it — the compound claims the range — so the occurrence's anchor
 * never appears in the markdown. Persisting it would leave an orphan occurrence
 * that verifyLinks flags as unused, so we filter these out before the Convex
 * write. A definition left with zero linked occurrences is dropped entirely.
 *
 * Every remaining occurrence's anchor is guaranteed to appear in the markdown,
 * and every link in the markdown comes from a surviving occurrence, so the
 * returned set passes verifyLinks by construction.
 */
export function dropUnlinkedOccurrences(
  annotatedSections: Array<{ sectionKey: string; markdownContent: string }>,
  definitions: DefinitionDraft[],
): {
  definitions: DefinitionDraft[];
  droppedOccurrences: number;
  droppedDefinitions: number;
} {
  // Collect every anchor that actually appears in the annotated text.
  const linkedAnchors = new Set<string>();
  for (const section of annotatedSections) {
    const re = new RegExp(ANCHOR_IN_MARKDOWN.source, ANCHOR_IN_MARKDOWN.flags);
    let match: RegExpExecArray | null;
    while ((match = re.exec(section.markdownContent)) !== null) {
      linkedAnchors.add(match[1]);
    }
  }

  let droppedOccurrences = 0;
  let droppedDefinitions = 0;
  const kept: DefinitionDraft[] = [];

  for (const def of definitions) {
    const linkedOccurrences = def.occurrences.filter((occ) =>
      linkedAnchors.has(occ.anchorId),
    );
    droppedOccurrences += def.occurrences.length - linkedOccurrences.length;
    if (linkedOccurrences.length === 0) {
      droppedDefinitions++;
      continue;
    }
    kept.push({ ...def, occurrences: linkedOccurrences });
  }

  return { definitions: kept, droppedOccurrences, droppedDefinitions };
}
