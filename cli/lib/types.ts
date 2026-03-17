export interface ParsedChapter {
  title: string; // From TOC, or "Chapter N" fallback
  content: string; // Plain text content
  order: number;
}

export interface ParsedBook {
  title: string; // From OPF metadata
  author: string; // From OPF metadata
  chapters: ParsedChapter[];
  metadata: {
    language?: string;
    publisher?: string;
    date?: string;
    rights?: string;
    description?: string;
  };
}
