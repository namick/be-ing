/**
 * Extract a JSON array from a text response that may contain
 * surrounding prose, markdown fences, or other non-JSON content.
 */
export function extractJsonArray(text: string): unknown[] {
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) return [];
  try {
    return JSON.parse(match[0]);
  } catch {
    return [];
  }
}
