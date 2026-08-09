/**
 * Repairs definition-link anchors that point at nothing.
 *
 * Chapters processed before the annotation step moved into code (see
 * src/lib/ai/annotate-links.ts) had the model re-emit the whole section text
 * with `[term](#anchor-id)` links inserted. The model got the anchor IDs wrong
 * in two ways:
 *
 *   1. Dropped prefix — `[substance](#substance)` instead of `(#def-substance)`.
 *   2. Invented numbering — `(#def-trinity-4)` where only `def-trinity` and
 *      `def-trinity-2` were ever recorded as occurrences.
 *
 * The reader resolves a link by looking the anchor up in a chapter-wide content
 * map built from `definitionOccurrences`, so an anchor with no occurrence behind
 * it is a dead link: hovering the term does nothing at all.
 *
 * This module maps every dead anchor back onto a real occurrence of the same
 * term, without touching links that already resolve.
 */

/** A section's rendered markdown, keyed by its chapter-unique section key. */
export type RepairableSection = {
  sectionKey: string;
  markdownContent: string;
};

/** One recorded definition occurrence — the set of anchors that actually exist. */
export type KnownOccurrence = {
  sectionKey: string;
  anchorId: string;
};

/** A single anchor rewrite (or removal, when `to` is null). */
export type AnchorRepair = {
  sectionKey: string;
  linkText: string;
  from: string;
  /** The anchor the link now points at, or null when the link was unwrapped. */
  to: string | null;
  reason: "missing-prefix" | "same-section" | "nearest-section" | "unlinked";
};

export type RepairResult = {
  sections: RepairableSection[];
  repairs: AnchorRepair[];
  /** Section keys whose markdown actually changed. */
  changedSectionKeys: string[];
};

/** Matches a markdown link with a fragment target: `[text](#anchor)`. */
const FRAGMENT_LINK = /\[([^\]]*)\]\(#([^)\s]+)\)/g;

/**
 * Strip an anchor down to the term slug it belongs to.
 *
 * Anchors are `def-<slug>` for a term's first occurrence and `def-<slug>-<n>`
 * (n >= 2) for later ones, so removing the prefix and any trailing `-<n>` gets
 * back to the slug shared by every occurrence of that term. A `-1` suffix is
 * never generated, so it is left alone.
 */
function baseSlug(anchorId: string): string {
  const withoutPrefix = anchorId.startsWith("def-")
    ? anchorId.slice("def-".length)
    : anchorId;
  return withoutPrefix.replace(/-([2-9]|\d{2,})$/, "");
}

/** Occurrence index within a term, used to prefer the earliest usable anchor. */
function occurrenceNumber(anchorId: string): number {
  const match = /-(\d+)$/.exec(anchorId);
  return match ? Number(match[1]) : 1;
}

/**
 * Rewrite dead definition anchors in a chapter's sections.
 *
 * Resolution order for a dead anchor, all scoped to the chapter:
 *   1. `def-` + anchor exists  → the model dropped the prefix; restore it.
 *   2. The term has an occurrence in this very section → point there (earliest
 *      such occurrence), so the "in context" gloss matches the passage.
 *   3. The term has an occurrence elsewhere in the chapter → point at the
 *      closest section, preferring one that comes earlier so the reader has
 *      already met the phrasing.
 *   4. Nothing to point at → unwrap the link, leaving plain text rather than
 *      a word that styles as interactive and then does nothing.
 *
 * Anchors that already resolve — to an occurrence or to a section key, which
 * the reader also serves from the content map — are left byte-identical.
 */
export function repairAnchors(
  sections: RepairableSection[],
  occurrences: KnownOccurrence[],
): RepairResult {
  const sectionOrder = new Map(sections.map((s, i) => [s.sectionKey, i]));

  // Every anchor the reader can already resolve: recorded occurrences plus the
  // section keys themselves (the content map is keyed by both).
  const resolvable = new Set<string>(occurrences.map((o) => o.anchorId));
  for (const section of sections) resolvable.add(section.sectionKey);

  // Candidate anchors grouped by the term slug they belong to.
  const byTerm = new Map<string, KnownOccurrence[]>();
  for (const occ of occurrences) {
    const slug = baseSlug(occ.anchorId);
    const group = byTerm.get(slug) ?? [];
    group.push(occ);
    byTerm.set(slug, group);
  }

  const repairs: AnchorRepair[] = [];
  const changedSectionKeys: string[] = [];

  const repairedSections = sections.map((section) => {
    let changed = false;

    const markdownContent = section.markdownContent.replace(
      new RegExp(FRAGMENT_LINK.source, FRAGMENT_LINK.flags),
      (whole, linkText: string, anchorId: string) => {
        if (resolvable.has(anchorId)) return whole;

        const resolved = resolveAnchor(
          anchorId,
          section.sectionKey,
          resolvable,
          byTerm,
          sectionOrder,
        );

        repairs.push({
          sectionKey: section.sectionKey,
          linkText,
          from: anchorId,
          to: resolved.to,
          reason: resolved.reason,
        });
        changed = true;

        return resolved.to === null ? linkText : `[${linkText}](#${resolved.to})`;
      },
    );

    if (changed) changedSectionKeys.push(section.sectionKey);
    return { sectionKey: section.sectionKey, markdownContent };
  });

  return { sections: repairedSections, repairs, changedSectionKeys };
}

/** Pick the replacement anchor for one dead link. See {@link repairAnchors}. */
function resolveAnchor(
  anchorId: string,
  sectionKey: string,
  resolvable: Set<string>,
  byTerm: Map<string, KnownOccurrence[]>,
  sectionOrder: Map<string, number>,
): { to: string | null; reason: AnchorRepair["reason"] } {
  // 1. The model dropped the `def-` prefix.
  const prefixed = `def-${anchorId}`;
  if (resolvable.has(prefixed)) {
    return { to: prefixed, reason: "missing-prefix" };
  }

  const candidates = byTerm.get(baseSlug(anchorId)) ?? [];
  if (candidates.length === 0) return { to: null, reason: "unlinked" };

  // 2. An occurrence of the same term inside this section.
  const local = candidates
    .filter((c) => c.sectionKey === sectionKey)
    .sort((a, b) => occurrenceNumber(a.anchorId) - occurrenceNumber(b.anchorId));
  if (local.length > 0) {
    return { to: local[0].anchorId, reason: "same-section" };
  }

  // 3. The closest occurrence elsewhere, earlier sections winning ties.
  const here = sectionOrder.get(sectionKey) ?? 0;
  const nearest = [...candidates].sort((a, b) => {
    const da = Math.abs((sectionOrder.get(a.sectionKey) ?? 0) - here);
    const db = Math.abs((sectionOrder.get(b.sectionKey) ?? 0) - here);
    if (da !== db) return da - db;
    const oa = sectionOrder.get(a.sectionKey) ?? 0;
    const ob = sectionOrder.get(b.sectionKey) ?? 0;
    if (oa !== ob) return oa - ob;
    return occurrenceNumber(a.anchorId) - occurrenceNumber(b.anchorId);
  })[0];

  return { to: nearest.anchorId, reason: "nearest-section" };
}
