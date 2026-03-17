export type Section = {
  id: string;
  text: string;
};

export function parseSections(raw: string): Section[] {
  const marker = /<!--\s*section:\s*(\S+)\s*-->/g;
  const sections: Section[] = [];
  let match: RegExpExecArray | null;
  const matches: { id: string; index: number; fullLength: number }[] = [];

  while ((match = marker.exec(raw)) !== null) {
    matches.push({
      id: match[1],
      index: match.index,
      fullLength: match[0].length,
    });
  }

  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index + matches[i].fullLength;
    const end = i + 1 < matches.length ? matches[i + 1].index : raw.length;
    const text = raw.slice(start, end).trim();
    if (text.length > 0) {
      sections.push({ id: matches[i].id, text });
    }
  }

  return sections;
}

export function extractDefinitionLinks(markdown: string): string[] {
  const pattern = /\[[^\]]*\]\(#(def-[^)]+)\)/g;
  const ids = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(markdown)) !== null) {
    ids.add(match[1]);
  }

  return Array.from(ids);
}
