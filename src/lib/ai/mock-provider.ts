import type {
  AIProvider,
  SectionSplit,
  TermIdentification,
  DefinitionDraft,
  VideoMatch,
} from "./types";

/**
 * A deterministic mock provider for testing the processing pipeline.
 * Splits text on double newlines, identifies capitalized words as terms, etc.
 */
export class MockAIProvider implements AIProvider {
  async splitIntoSections(rawText: string): Promise<SectionSplit[]> {
    // Split on double newlines, generate section keys from first few words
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
        description:
          p.trim().slice(0, 100) + (p.length > 100 ? "..." : ""),
        markdownContent: p.trim(),
      };
    });
  }

  async identifyTerms(
    sections: SectionSplit[],
  ): Promise<TermIdentification[]> {
    // Find words that start with uppercase (naive term identification)
    const terms: TermIdentification[] = [];
    const termMap = new Map<string, TermIdentification>();
    for (const section of sections) {
      const words =
        section.markdownContent.match(/\b[A-Z][a-z]{3,}\b/g) || [];
      for (const word of words) {
        const slug = word.toLowerCase();
        const existing = termMap.get(slug);
        if (existing) {
          existing.occurrences.push({
            sectionKey: section.sectionKey,
            surroundingContext: section.markdownContent.slice(0, 200),
          });
        } else {
          const term: TermIdentification = {
            term: word,
            slug,
            occurrences: [{
              sectionKey: section.sectionKey,
              surroundingContext: section.markdownContent.slice(0, 200),
            }],
          };
          termMap.set(slug, term);
          terms.push(term);
        }
      }
    }
    return terms;
  }

  async generateDefinitions(
    terms: TermIdentification[],
    sections: SectionSplit[],
    authorName: string,
    bookId?: string,
  ): Promise<DefinitionDraft[]> {
    void sections;
    void authorName;
    void bookId;
    return terms.map((t) => ({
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
  }

  async suggestVideoMatches(
    sections: SectionSplit[],
    videoLibrary: Array<{
      id: string;
      title: string;
      tags: string[];
      description?: string;
    }>,
  ): Promise<VideoMatch[]> {
    if (videoLibrary.length === 0) return [];
    return sections.map((s, i) => ({
      sectionKey: s.sectionKey,
      videoId: videoLibrary[i % videoLibrary.length].id,
      confidence: 0.8,
      reasoning: "Mock match based on index position.",
    }));
  }
}
