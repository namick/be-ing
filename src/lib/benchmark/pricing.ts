/**
 * Model pricing table for benchmark cost estimation.
 *
 * Used to estimate USD cost when a provider does not report cost directly
 * (e.g. Codex on a subscription, or any model whose runner returns no costUsd).
 * When a provider DOES report cost, that reported figure is preferred and this
 * table is only a sanity-check estimate.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * IMPORTANT: These are PLACEHOLDER, current-era values (USD per 1,000,000 tokens)
 * and WILL drift. Update them whenever provider pricing changes. Keep one entry
 * per model under BOTH the bare name (e.g. "opus") and any OpenRouter slug
 * (e.g. "anthropic/claude-opus-4") so lookups succeed regardless of how the
 * model was specified on the command line.
 * ─────────────────────────────────────────────────────────────────────────────
 */
export const MODEL_PRICING: Record<
  string,
  { inputPerMtok: number; outputPerMtok: number }
> = {
  // ── Anthropic Claude ──────────────────────────────────────────────────────
  // Bare names accepted by the Claude runner (maps to current model family).
  opus: { inputPerMtok: 15, outputPerMtok: 75 },
  sonnet: { inputPerMtok: 3, outputPerMtok: 15 },
  haiku: { inputPerMtok: 0.8, outputPerMtok: 4 },
  // Full model IDs (claude-runner returns the actual model id in usage).
  "claude-fable-5": { inputPerMtok: 10, outputPerMtok: 50 },
  "claude-opus-4-8": { inputPerMtok: 15, outputPerMtok: 75 },
  "claude-opus-4-7": { inputPerMtok: 15, outputPerMtok: 75 },
  "claude-sonnet-4-6": { inputPerMtok: 3, outputPerMtok: 15 },
  "claude-haiku-4-5": { inputPerMtok: 0.8, outputPerMtok: 4 },
  "claude-haiku-4-5-20251001": { inputPerMtok: 0.8, outputPerMtok: 4 },
  // OpenRouter slugs for the same models.
  "anthropic/claude-fable-5": { inputPerMtok: 10, outputPerMtok: 50 },
  "anthropic/claude-opus-4": { inputPerMtok: 15, outputPerMtok: 75 },
  "anthropic/claude-opus-4-8": { inputPerMtok: 15, outputPerMtok: 75 },
  "anthropic/claude-sonnet-4": { inputPerMtok: 3, outputPerMtok: 15 },
  "anthropic/claude-sonnet-4-6": { inputPerMtok: 3, outputPerMtok: 15 },
  "anthropic/claude-3.5-haiku": { inputPerMtok: 0.8, outputPerMtok: 4 },
  "anthropic/claude-haiku-4-5": { inputPerMtok: 0.8, outputPerMtok: 4 },

  // ── OpenAI ────────────────────────────────────────────────────────────────
  // Codex subscription runner (no per-call cost reported — used for EST $ col).
  "gpt-5.5": { inputPerMtok: 5, outputPerMtok: 30 },
  "gpt-5.5-pro": { inputPerMtok: 30, outputPerMtok: 180 },
  "gpt-5.4": { inputPerMtok: 2.5, outputPerMtok: 15 },
  "gpt-5.4-mini": { inputPerMtok: 0.5, outputPerMtok: 3 },
  "gpt-5.4-nano": { inputPerMtok: 0.1, outputPerMtok: 0.5 },
  "gpt-5.3-codex": { inputPerMtok: 1.5, outputPerMtok: 6 },
  "codex-mini-latest": { inputPerMtok: 1.5, outputPerMtok: 6 },
  "o3": { inputPerMtok: 10, outputPerMtok: 40 },
  "o4-mini": { inputPerMtok: 1.1, outputPerMtok: 4.4 },
  // OpenRouter slugs.
  "gpt-5": { inputPerMtok: 5, outputPerMtok: 25 },
  "gpt-5-mini": { inputPerMtok: 0.5, outputPerMtok: 2 },
  "openai/gpt-5": { inputPerMtok: 5, outputPerMtok: 25 },
  "openai/gpt-5-mini": { inputPerMtok: 0.5, outputPerMtok: 2 },
  "openai/gpt-5.5": { inputPerMtok: 5, outputPerMtok: 30 },
  "openai/gpt-5.4": { inputPerMtok: 2.5, outputPerMtok: 15 },
  "openai/gpt-4o": { inputPerMtok: 2.5, outputPerMtok: 10 },
  "openai/gpt-4.1": { inputPerMtok: 2, outputPerMtok: 8 },
  "openai/gpt-4.1-mini": { inputPerMtok: 0.4, outputPerMtok: 1.6 },
  "openai/o3": { inputPerMtok: 10, outputPerMtok: 40 },
  "openai/o4-mini": { inputPerMtok: 1.1, outputPerMtok: 4.4 },

  // ── Google Gemini ─────────────────────────────────────────────────────────
  "gemini-2.5-pro": { inputPerMtok: 1.25, outputPerMtok: 10 },
  "gemini-2.5-flash": { inputPerMtok: 0.3, outputPerMtok: 2.5 },
  "google/gemini-2.5-pro": { inputPerMtok: 1.25, outputPerMtok: 10 },
  "google/gemini-2.5-flash": { inputPerMtok: 0.3, outputPerMtok: 2.5 },
};

/**
 * Estimate the USD cost of a run from its token usage and model name.
 *
 * Lookup strategy, in order:
 *   1. exact key match
 *   2. case-insensitive key match
 *   3. substring match on the last path segment of the model slug
 *      (e.g. "anthropic/claude-opus-4" → "claude-opus-4", then any key whose
 *       last segment shares that token, or a key contained in the segment).
 *
 * Returns undefined when the model is not in the table — callers should then
 * fall back to the provider-reported cost (if any) or show "—".
 */
export function estCostUsd(
  usage: { inputTokens: number; outputTokens: number },
  model: string,
): number | undefined {
  const pricing = lookupPricing(model);
  if (!pricing) return undefined;
  return (
    (usage.inputTokens / 1e6) * pricing.inputPerMtok +
    (usage.outputTokens / 1e6) * pricing.outputPerMtok
  );
}

function lookupPricing(
  model: string,
): { inputPerMtok: number; outputPerMtok: number } | undefined {
  // 1. exact
  if (MODEL_PRICING[model]) return MODEL_PRICING[model];

  // 2. case-insensitive
  const lower = model.toLowerCase();
  for (const [key, value] of Object.entries(MODEL_PRICING)) {
    if (key.toLowerCase() === lower) return value;
  }

  // 3. substring match on the slug's last segment
  const lastSegment = lower.split("/").pop() ?? lower;
  for (const [key, value] of Object.entries(MODEL_PRICING)) {
    const keyLast = key.toLowerCase().split("/").pop() ?? key.toLowerCase();
    if (
      lastSegment.includes(keyLast) ||
      keyLast.includes(lastSegment)
    ) {
      return value;
    }
  }

  return undefined;
}
