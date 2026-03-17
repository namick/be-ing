/**
 * Mock AI provider functions for the processing pipeline.
 * These run inside Convex actions (Node.js environment).
 * Mirrors the logic in src/lib/ai/mock-provider.ts as plain functions.
 */

export type SectionSplit = {
  sectionKey: string;
  title: string;
  description: string;
  markdownContent: string;
};

export type TermIdentification = {
  term: string;
  slug: string;
  sectionKey: string;
  surroundingContext: string;
};

export type DefinitionDraft = {
  term: string;
  slug: string;
  description: string;
  bookDescription?: string | null;
  type: "text" | "image";
  occurrences: Array<{
    sectionKey: string;
    inContext: string;
    anchorId: string;
  }>;
};

export type VideoMatch = {
  sectionKey: string;
  videoId: string;
  confidence: number;
  reasoning: string;
};

/**
 * Split raw text into sections by double newlines.
 * Each paragraph becomes a section with a key derived from its first words.
 */
export function splitIntoSections(rawText: string): SectionSplit[] {
  const paragraphs = rawText.split(/\n\n+/).filter((p) => p.trim());
  return paragraphs.map((p, i) => {
    const firstWords = p
      .trim()
      .split(/\s+/)
      .slice(0, 3)
      .join("-")
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "");
    return {
      sectionKey: firstWords || `section-${i}`,
      title: `Section ${i + 1}`,
      description: p.trim().slice(0, 100) + (p.length > 100 ? "..." : ""),
      markdownContent: p.trim(),
    };
  });
}

/**
 * Identify terms by finding capitalized words (4+ chars) in section content.
 */
export function identifyTerms(sections: SectionSplit[]): TermIdentification[] {
  const terms: TermIdentification[] = [];
  const seen = new Set<string>();
  for (const section of sections) {
    const words =
      section.markdownContent.match(/\b[A-Z][a-z]{3,}\b/g) || [];
    for (const word of words) {
      const slug = word.toLowerCase();
      if (!seen.has(slug)) {
        seen.add(slug);
        terms.push({
          term: word,
          slug,
          sectionKey: section.sectionKey,
          surroundingContext: section.markdownContent.slice(0, 200),
        });
      }
    }
  }
  return terms;
}

/**
 * Generate definition drafts from identified terms.
 */
export function generateDefinitions(
  terms: TermIdentification[],
): DefinitionDraft[] {
  return terms.map((t) => ({
    term: t.term,
    slug: t.slug,
    description: `Definition of ${t.term}.`,
    bookDescription: null,
    type: "text" as const,
    occurrences: [
      {
        sectionKey: t.sectionKey,
        inContext: `${t.term} appears in this context.`,
        anchorId: `def-${t.slug}`,
      },
    ],
  }));
}

/**
 * Suggest video matches by cycling through the video library.
 */
export function suggestVideoMatches(
  sections: SectionSplit[],
  videoLibrary: Array<{
    id: string;
    title: string;
    tags: string[];
    description?: string;
  }>,
): VideoMatch[] {
  if (videoLibrary.length === 0) return [];
  return sections.map((s, i) => ({
    sectionKey: s.sectionKey,
    videoId: videoLibrary[i % videoLibrary.length].id,
    confidence: 0.8,
    reasoning: "Mock match based on index position.",
  }));
}
