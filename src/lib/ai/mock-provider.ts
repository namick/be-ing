import type {
  AIProvider,
  SectionBoundary,
  SectionContent,
  TermIdentification,
  DefinitionDraft,
  AnnotationResult,
  VideoMatch,
} from "./types";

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
      bookDescription: null,
      type: "text" as const,
      occurrences: t.occurrences.map((occ, i) => ({
        sectionKey: occ.sectionKey,
        inContext: `${t.term} appears in this context.`,
        anchorId: i === 0 ? `def-${t.slug}` : `def-${t.slug}-${i + 1}`,
      })),
    }));

    // Build annotated sections: add [term](#def-slug) links for first occurrence
    const annotatedSections = targetSections.map((section) => {
      let content = section.content;
      for (const term of terms) {
        // Replace only the first occurrence of the term in this section
        content = content.replace(
          new RegExp(`\\b${escapeRegExp(term.term)}\\b`),
          `[${term.term}](#def-${term.slug})`,
        );
      }
      return {
        sectionKey: section.sectionKey,
        markdownContent: content,
      };
    });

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

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
