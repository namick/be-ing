// Low-level, provider-agnostic agent runner abstraction.
//
// An AgentRunner takes a single system+user prompt, runs it through one model
// (Claude via the Agent SDK, Codex via the Codex SDK, or any OpenRouter model),
// and returns normalized telemetry. All provider differences live behind this
// interface; everything above it (JSON parsing, link annotation, the pipeline,
// the benchmark harness) is provider-independent.

export type ProviderName = "claude" | "codex" | "openrouter";

/** Token usage normalized across providers. Optional fields are absent when a
 *  provider/model does not report them. */
export type NormalizedUsage = {
  inputTokens: number;
  outputTokens: number;
  /** Tokens read from the provider's prompt cache, if reported. */
  cacheReadTokens?: number;
  /** Tokens written to the provider's prompt cache, if reported. */
  cacheWriteTokens?: number;
  /** Reasoning/thinking tokens, if the model reports them separately. */
  reasoningTokens?: number;
  totalTokens: number;
};

export type RunnerResult = {
  /** The model's final text response (already trimmed). */
  finalText: string;
  usage: NormalizedUsage;
  /** Number of agent turns the provider reported (1 for single-shot prompts). */
  turns: number;
  /** Provider-reported cost in USD, when available (OpenRouter, Claude SDK).
   *  Undefined for subscription providers (Codex) — callers estimate from a
   *  pricing table instead. */
  costUsd?: number;
  durationMs: number;
  /** The model actually used (echoed from the provider response when possible). */
  model: string;
  /** Provider-native response/events, retained for the benchmark "raw" view. */
  raw: unknown;
  /** Claude session id, for the legacy session-resume path only. */
  sessionId?: string;
};

export type RunOptions = {
  /** System prompt. Claude passes it natively; Codex prepends it (no native
   *  field); OpenRouter sends it as the system message. */
  systemPrompt?: string;
  effort?: "low" | "medium" | "high";
  /** Max agent turns (Claude). Defaults to 1. Other providers are single-shot. */
  maxTurns?: number;
  /** Short tag for log lines. */
  label?: string;
  /** Per-call timeout in ms. */
  timeoutMs?: number;
  /** Claude: resume a prior session id (legacy annotateAndDefine path). */
  resume?: string;
  /** Claude: when false, do not persist the session. */
  persistSession?: boolean;
};

export interface AgentRunner {
  readonly provider: ProviderName;
  readonly model: string;
  run(prompt: string, options?: RunOptions): Promise<RunnerResult>;
}
