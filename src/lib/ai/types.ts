export type SectionSplit = {
  sectionKey: string;
  title: string;
  description: string;
  markdownContent: string;
};

export type TermIdentification = {
  term: string;
  slug: string;
  occurrences: Array<{
    sectionKey: string;
    surroundingContext: string;
  }>;
  nonStandardUsage?: boolean;
  /** @deprecated Use occurrences instead. Kept for backward compatibility with old data. */
  sectionKey?: string;
  /** @deprecated Use occurrences instead. Kept for backward compatibility with old data. */
  surroundingContext?: string;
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

export interface AIProvider {
  splitIntoSections(rawText: string): Promise<SectionSplit[]>;
  identifyTerms(sections: SectionSplit[]): Promise<TermIdentification[]>;
  generateDefinitions(
    terms: TermIdentification[],
    sections: SectionSplit[],
    authorName: string,
    bookId?: string,
  ): Promise<DefinitionDraft[]>;
  suggestVideoMatches(
    sections: SectionSplit[],
    videoLibrary: Array<{
      id: string;
      title: string;
      tags: string[];
      description?: string;
    }>,
  ): Promise<VideoMatch[]>;
}
