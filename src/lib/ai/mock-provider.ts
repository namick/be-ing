import type {
  AIProvider,
  SectionBoundary,
  SectionContent,
  TermIdentification,
  DefinitionDraft,
  AnnotationResult,
  VideoMatch,
} from "./types";
import { annotateLinks } from "./annotate-links";

/**
 * A deterministic mock provider for testing the processing pipeline.
 * Splits text on double newlines, identifies capitalized words as terms, etc.
 */
export class MockAIProvider implements AIProvider {
  async splitIntoSections(
    rawText: string,
    bookContext: { title: string; author: string; structureType?: string },
  ): Promise<SectionBoundary[]> {
    void bookContext;
    // Split on double newlines, generate section keys from first few words
    const paragraphs = rawText.split(/\n\n+/).filter((p) => p.trim());
    return paragraphs.map((p, i) => {
      const trimmed = p.trim();
      const words = trimmed.split(/\s+/);
      const firstWords = words
        .slice(0, 3)
        .join("-")
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, "");
      const startMarker =
        words.length <= 10 ? trimmed : words.slice(0, 10).join(" ");
      return {
        sectionKey: firstWords || `section-${i}`,
        title: `Section ${i + 1}`,
        description:
          trimmed.slice(0, 100) + (trimmed.length > 100 ? "..." : ""),
        startMarker,
      };
    });
  }

  async annotateAndDefine(
    sections: SectionContent[],
    targetSectionKeys: string[],
    authorName: string,
    bookId?: string,
    existingDefinitions?: Array<{
      slug: string;
      term: string;
      description: string;
    }>,
  ): Promise<AnnotationResult> {
    void authorName;
    void bookId;
    void existingDefinitions;

    const targetSet = new Set(targetSectionKeys);
    const targetSections = sections.filter((s) => targetSet.has(s.sectionKey));

    // Identify terms from target sections only
    const terms: TermIdentification[] = [];
    const termMap = new Map<string, TermIdentification>();

    for (const section of targetSections) {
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
          const term: TermIdentification = {
            term: word,
            slug,
            occurrences: [
              {
                sectionKey: section.sectionKey,
                surroundingContext: section.content.slice(0, 200),
              },
            ],
          };
          termMap.set(slug, term);
          terms.push(term);
        }
      }
    }

    // Generate definitions
    const definitions: DefinitionDraft[] = terms.map((t) => ({
      term: t.term,
      slug: t.slug,
      description: `Definition of ${t.term}.`,
      type: "text" as const,
      occurrences: t.occurrences.map((occ, i) => ({
        sectionKey: occ.sectionKey,
        inContext: `${t.term} appears in this context.`,
        anchorId: i === 0 ? `def-${t.slug}` : `def-${t.slug}-${i + 1}`,
      })),
    }));

    // Insert [term](#anchor) links through the real code path
    const annotatedSections = annotateLinks(targetSections, definitions);

    return { terms, definitions, annotatedSections };
  }

  async annotateAndDefineBatched(
    sections: SectionContent[],
    authorName: string,
    slugCounts: Map<string, number> = new Map(),
  ): Promise<AnnotationResult> {
    void authorName;

    // Batched mode processes every section in the batch (no context sections).
    // Identify terms (capitalized words) in section order.
    const terms: TermIdentification[] = [];
    const termMap = new Map<string, TermIdentification>();
    for (const section of sections) {
      const words = section.content.match(/\b[A-Z][a-z]{3,}\b/g) || [];
      for (const word of words) {
        const slug = word.toLowerCase();
        const occurrence = {
          sectionKey: section.sectionKey,
          surroundingContext: section.content.slice(0, 200),
        };
        const existing = termMap.get(slug);
        if (existing) {
          existing.occurrences.push(occurrence);
        } else {
          const term: TermIdentification = { term: word, slug, occurrences: [occurrence] };
          termMap.set(slug, term);
          terms.push(term);
        }
      }
    }

    // Assign anchor IDs from the shared counter so a term that recurs in a
    // later batch keeps climbing (def-slug, def-slug-2, ...).
    const definitions: DefinitionDraft[] = terms.map((t) => ({
      term: t.term,
      slug: t.slug,
      description: `Definition of ${t.term}.`,
      type: "text" as const,
      occurrences: t.occurrences.map((occ) => {
        const count = (slugCounts.get(t.slug) || 0) + 1;
        slugCounts.set(t.slug, count);
        return {
          sectionKey: occ.sectionKey,
          inContext: `${t.term} appears in this context.`,
          anchorId: count === 1 ? `def-${t.slug}` : `def-${t.slug}-${count}`,
        };
      }),
    }));

    const annotatedSections = annotateLinks(sections, definitions);

    return { terms, definitions, annotatedSections };
  }

  async suggestVideoMatches(
    sections: Array<{
      sectionKey: string;
      title: string;
      description: string;
    }>,
    videoStyles: Array<{
      style: string;
      category: string;
      description?: string;
    }>,
  ): Promise<VideoMatch[]> {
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
}
