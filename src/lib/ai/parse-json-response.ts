/**
 * Extract a JSON array from a text response that may contain
 * surrounding prose, markdown fences, or other non-JSON content.
 *
 * 1. If the text contains a ```json ... ``` code block, extract from there.
 * 2. Otherwise, scan all `[` positions and return the valid JSON array that
 *    spans the most source characters (picking the outermost/largest array
 *    over nested inner arrays or prose `[word]` references).
 */
export function extractJsonArray(text: string): unknown[] {
  // Prefer explicitly code-fenced JSON (```json ... ```)
  const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
  if (fenceMatch) {
    try {
      const parsed = JSON.parse(fenceMatch[1].trim());
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }

  // Fall back: return the valid JSON array with the largest text span
  let best: unknown[] = [];
  let bestSpan = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '[') continue;
    const end = findMatchingBracket(text, i);
    if (end === -1) continue;
    const span = end - i + 1;
    if (span <= bestSpan) continue;
    try {
      const parsed = JSON.parse(text.slice(i, end + 1));
      if (Array.isArray(parsed)) {
        best = parsed;
        bestSpan = span;
      }
    } catch {}
  }
  return best;
}

/**
 * Extract a JSON object from a text response that may contain
 * surrounding prose, markdown fences, or other non-JSON content.
 *
 * 1. If the text contains a ```json ... ``` code block, extract from there.
 * 2. Otherwise, scan all `{` positions and return the valid JSON object that
 *    spans the most source characters (picking the outermost/largest object).
 */
export function extractJsonObject(text: string): Record<string, unknown> {
  // Prefer explicitly code-fenced JSON (```json ... ```)
  const fenceMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
  if (fenceMatch) {
    try {
      const parsed = JSON.parse(fenceMatch[1].trim());
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {}
  }

  // Fall back: return the valid JSON object with the largest text span
  let best: Record<string, unknown> = {};
  let bestSpan = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '{') continue;
    const end = findMatchingBrace(text, i);
    if (end === -1) continue;
    const span = end - i + 1;
    if (span <= bestSpan) continue;
    try {
      const parsed = JSON.parse(text.slice(i, end + 1));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        best = parsed as Record<string, unknown>;
        bestSpan = span;
      }
    } catch {}
  }
  return best;
}

/**
 * Find the index of the closing `]` matching the `[` at `start`,
 * correctly handling nested brackets and JSON strings.
 */
function findMatchingBracket(text: string, start: number): number {
  if (text[start] !== '[') return -1;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (escaped) { escaped = false; continue; }
    if (c === '\\' && inString) { escaped = true; continue; }
    if (c === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (c === '[') depth++;
    else if (c === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Find the index of the closing `}` matching the `{` at `start`,
 * correctly handling nested braces and JSON strings.
 */
function findMatchingBrace(text: string, start: number): number {
  if (text[start] !== '{') return -1;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (escaped) { escaped = false; continue; }
    if (c === '\\' && inString) { escaped = true; continue; }
    if (c === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}
