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
  nonStandardUsage?: boolean;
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
