import type { SectionSplit, DefinitionDraft } from "../../src/lib/ai/types";

export type VerificationResult = {
  /** Links in markdown that have no matching definition occurrence (anchor ID not found) */
  missingDefinitions: Array<{
    sectionKey: string;
    anchorId: string;
    linkText: string;
  }>;
  /** Definition occurrences whose anchor ID doesn't appear in any section's markdown */
  unusedOccurrences: Array<{
    term: string;
    slug: string;
    sectionKey: string;
    anchorId: string;
  }>;
  /** True if both arrays are empty */
  isValid: boolean;
};

/**
 * Regex to find definition links in markdown: [text](#def-...)
 * Captures the link text and the anchor ID (the part after #).
 * Only matches anchors starting with "def-" to avoid false positives
 * on regular markdown links.
 */
const DEF_LINK_REGEX = /\[([^\]]+)\]\(#(def-[a-z0-9-]+)\)/g;

/**
 * Verifies that every `[term](#def-slug)` link in the processed markdown
 * has a corresponding definition occurrence, and vice versa.
 */
export function verifyLinks(
  sections: Pick<SectionSplit, "sectionKey" | "markdownContent">[],
  definitions: Pick<DefinitionDraft, "term" | "slug" | "occurrences">[],
): VerificationResult {
  // Collect all definition links found in the markdown
  const linksInMarkdown = new Set<string>(); // "sectionKey::anchorId"
  const linkDetails: Array<{
    sectionKey: string;
    anchorId: string;
    linkText: string;
  }> = [];

  for (const section of sections) {
    let match: RegExpExecArray | null;
    const regex = new RegExp(DEF_LINK_REGEX.source, DEF_LINK_REGEX.flags);
    while ((match = regex.exec(section.markdownContent)) !== null) {
      const linkText = match[1];
      const anchorId = match[2];
      const key = `${section.sectionKey}::${anchorId}`;
      if (!linksInMarkdown.has(key)) {
        linksInMarkdown.add(key);
        linkDetails.push({
          sectionKey: section.sectionKey,
          anchorId,
          linkText,
        });
      }
    }
  }

  // Collect all definition occurrences
  const occurrenceKeys = new Set<string>(); // "sectionKey::anchorId"
  const occurrenceDetails: Array<{
    term: string;
    slug: string;
    sectionKey: string;
    anchorId: string;
  }> = [];

  for (const def of definitions) {
    for (const occ of def.occurrences) {
      const key = `${occ.sectionKey}::${occ.anchorId}`;
      if (!occurrenceKeys.has(key)) {
        occurrenceKeys.add(key);
        occurrenceDetails.push({
          term: def.term,
          slug: def.slug,
          sectionKey: occ.sectionKey,
          anchorId: occ.anchorId,
        });
      }
    }
  }

  // Links in markdown with no matching definition occurrence
  const missingDefinitions = linkDetails.filter(
    (link) => !occurrenceKeys.has(`${link.sectionKey}::${link.anchorId}`),
  );

  // Definition occurrences not linked in any section's markdown
  const unusedOccurrences = occurrenceDetails.filter(
    (occ) => !linksInMarkdown.has(`${occ.sectionKey}::${occ.anchorId}`),
  );

  return {
    missingDefinitions,
    unusedOccurrences,
    isValid: missingDefinitions.length === 0 && unusedOccurrences.length === 0,
  };
}
