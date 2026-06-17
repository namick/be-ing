// What the AI returns for the split step (lightweight boundary data)
export type SectionBoundary = {
  sectionKey: string;        // URL-friendly identifier
  title: string;             // Display title for the section
  description: string;       // 1-2 sentence summary for context pane
  startMarker: string;       // First ~10-20 words of the section (for text matching)
};

// A section with its text content (after code splits the chapter)
export type SectionContent = {
  sectionKey: string;
  title: string;
  description: string;
  content: string;           // The raw text slice from the chapter
  order: number;
};

export type TermIdentification = {
  term: string;
  slug: string;
  occurrences: Array<{
    sectionKey: string;
    surroundingContext: string;
  }>;
  nonStandardUsage?: boolean;
};

export type DefinitionDraft = {
  term: string;
  slug: string;
  description: string;
  type: "text" | "image";
  occurrences: Array<{
    sectionKey: string;
    inContext: string;
    anchorId: string;
  }>;
};

// Result of the annotate step for a group of sections
export type AnnotationResult = {
  terms: TermIdentification[];
  definitions: DefinitionDraft[];
  annotatedSections: Array<{
    sectionKey: string;
    markdownContent: string;  // Text with [term](#def-slug) links added
  }>;
};

export type VideoMatch = {
  sectionKey: string;
  videoStyle: string; // e.g. "metaphysics/ground-of-being"
  confidence: number;
  reasoning: string;
};

export interface AIProvider {
  splitIntoSections(rawText: string, bookContext: {
    title: string;
    author: string;
    structureType?: string;
  }): Promise<SectionBoundary[]>;

  annotateAndDefine(
    sections: SectionContent[],       // The group of sections (sliding window)
    targetSectionKeys: string[],      // Which sections in the window to actually process
    authorName: string,
    bookId?: string,
    existingDefinitions?: Array<{     // Pre-looked-up global definitions
      slug: string;
      term: string;
      description: string;
    }>,
  ): Promise<AnnotationResult>;

  annotateAndDefineBatched(
    sections: SectionContent[],       // The batch — every section is processed
    authorName: string,
    slugCounts?: Map<string, number>, // Shared anchor counter across a chapter's batches
  ): Promise<AnnotationResult>;

  suggestVideoMatches(
    sections: Array<{ sectionKey: string; title: string; description: string }>,
    videoStyles: Array<{ style: string; category: string; description?: string }>,
  ): Promise<VideoMatch[]>;
}
