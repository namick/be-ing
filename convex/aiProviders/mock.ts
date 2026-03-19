/**
 * Mock AI provider functions for the processing pipeline.
 * These run inside Convex actions (Node.js environment).
 * Mirrors the logic in src/lib/ai/mock-provider.ts as plain functions.
 */

export type SectionBoundary = {
  sectionKey: string;
  title: string;
  description: string;
  startMarker: string;
};

export type SectionContent = {
  sectionKey: string;
  title: string;
  description: string;
  content: string;
  order: number;
};

export type AnnotationResult = {
  terms: Array<{
    term: string;
    slug: string;
    occurrences: Array<{ sectionKey: string; surroundingContext: string }>;
    nonStandardUsage?: boolean;
  }>;
  definitions: Array<{
    term: string;
    slug: string;
    description: string;
    bookDescription?: string | null;
    type: "text" | "image";
    occurrences: Array<{ sectionKey: string; inContext: string; anchorId: string }>;
  }>;
  annotatedSections: Array<{
    sectionKey: string;
    markdownContent: string;
  }>;
};

export type VideoMatch = {
  sectionKey: string;
  videoStyle: string; // e.g. "metaphysics/ground-of-being"
  confidence: number;
  reasoning: string;
};

/**
 * Split raw text into section boundaries by double newlines.
 */
export function splitIntoSections(rawText: string): SectionBoundary[] {
  const paragraphs = rawText.split(/\n\n+/).filter((p) => p.trim());
  return paragraphs.map((p, i) => {
    const trimmed = p.trim();
    const firstWords = trimmed
      .split(/\s+/)
      .slice(0, 3)
      .join("-")
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "");
    return {
      sectionKey: firstWords || `section-${i}`,
      title: `Section ${i + 1}`,
      description: trimmed.slice(0, 100) + (trimmed.length > 100 ? "..." : ""),
      startMarker: trimmed.split(/\s+/).slice(0, 10).join(" "),
    };
  });
}

/**
 * Split raw text at boundary markers to produce section content.
 */
export function splitTextAtBoundaries(rawText: string, boundaries: SectionBoundary[]): SectionContent[] {
  if (boundaries.length === 0) return [];
  const positions: number[] = [];
  let searchFrom = 0;
  for (const b of boundaries) {
    const pos = rawText.indexOf(b.startMarker, searchFrom);
    if (pos === -1) throw new Error(`startMarker not found: "${b.startMarker}"`);
    positions.push(pos);
    searchFrom = pos + 1;
  }
  return boundaries.map((b, i) => {
    const start = positions[i];
    const end = i < boundaries.length - 1 ? positions[i + 1] : rawText.length;
    return {
      sectionKey: b.sectionKey,
      title: b.title,
      description: b.description,
      content: rawText.slice(start, end).trim(),
      order: i,
    };
  });
}

/**
 * Annotate sections: find terms, generate definitions, add links.
 */
export function annotateAndDefine(
  sections: SectionContent[],
  targetSectionKeys: string[],
): AnnotationResult {
  const targetSet = new Set(targetSectionKeys);
  const terms: AnnotationResult["terms"] = [];
  const termMap = new Map<string, AnnotationResult["terms"][0]>();

  for (const section of sections) {
    if (!targetSet.has(section.sectionKey)) continue;
    const words = section.content.match(/\b[A-Z][a-z]{3,}\b/g) || [];
    for (const word of words) {
      const slug = word.toLowerCase();
      const existing = termMap.get(slug);
      if (existing) {
        existing.occurrences.push({
          sectionKey: section.sectionKey,
          surroundingContext: section.content.slice(0, 200),
        });
      } else {
        const term = {
          term: word,
          slug,
          occurrences: [{ sectionKey: section.sectionKey, surroundingContext: section.content.slice(0, 200) }],
        };
        termMap.set(slug, term);
        terms.push(term);
      }
    }
  }

  const definitions = terms.map((t) => ({
    term: t.term,
    slug: t.slug,
    description: `Definition of ${t.term}.`,
    bookDescription: null,
    type: "text" as const,
    occurrences: t.occurrences.map((occ, i) => ({
      sectionKey: occ.sectionKey,
      inContext: `${t.term} appears in this context.`,
      anchorId: i === 0 ? `def-${t.slug}` : `def-${t.slug}-${i + 1}`,
    })),
  }));

  const annotatedSections = sections
    .filter((s) => targetSet.has(s.sectionKey))
    .map((s) => {
      let text = s.content;
      for (const def of definitions) {
        for (const occ of def.occurrences) {
          if (occ.sectionKey === s.sectionKey) {
            const regex = new RegExp(`\\b${def.term}\\b`);
            text = text.replace(regex, `[${def.term}](#${occ.anchorId})`);
          }
        }
      }
      return { sectionKey: s.sectionKey, markdownContent: text };
    });

  return { terms, definitions, annotatedSections };
}

/**
 * Suggest video matches by cycling through available styles.
 */
export function suggestVideoMatches(
  sections: Array<{ sectionKey: string; title: string; description: string }>,
  videoStyles: Array<{ style: string; category: string; description?: string }>,
): VideoMatch[] {
  if (videoStyles.length === 0) return [];
  return sections.map((s, i) => {
    const vs = videoStyles[i % videoStyles.length];
    return {
      sectionKey: s.sectionKey,
      videoStyle: `${vs.category}/${vs.style}`,
      confidence: 0.8,
      reasoning: "Mock match based on index position.",
    };
  });
}
