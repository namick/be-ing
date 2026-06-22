import os from "node:os";
import { Codex } from "@openai/codex-sdk";
import type { ModelReasoningEffort } from "@openai/codex-sdk";
import type { AgentRunner, RunnerResult, RunOptions } from "./types";

/** Maps the normalized effort levels onto Codex's reasoning-effort scale. */
function mapEffort(effort?: "low" | "medium" | "high"): ModelReasoningEffort {
  switch (effort) {
    case "medium":
      return "medium";
    case "high":
      return "high";
    case "low":
    default:
      return "low";
  }
}

/**
 * Runs a single prompt through the Codex SDK using the cached ChatGPT/Codex
 * subscription auth on disk.
 *
 * No apiKey and no env are passed to `new Codex()` — passing either would stop
 * it from using the on-disk subscription credentials (and from inheriting
 * process.env). The thread is locked into pure text generation: read-only
 * sandbox, no approvals, no network, no web search, working out of a temp dir.
 */
export class CodexRunner implements AgentRunner {
  readonly provider = "codex" as const;
  readonly model: string;

  constructor(model?: string) {
    // Empty string lets Codex use its own default model.
    this.model = model || process.env.LLM_MODEL || "";
  }

  async run(prompt: string, options?: RunOptions): Promise<RunnerResult> {
    // No apiKey / no env so Codex uses the cached subscription auth on disk.
    const codex = new Codex();

    // Codex has no native systemPrompt field — prepend it as a labeled preamble.
    const input = options?.systemPrompt
      ? `[System instructions]\n${options.systemPrompt}\n\n[Task]\n${prompt}`
      : prompt;

    const thread = codex.startThread({
      sandboxMode: "read-only",
      approvalPolicy: "never",
      skipGitRepoCheck: true,
      workingDirectory: os.tmpdir(),
      networkAccessEnabled: false,
      webSearchEnabled: false,
      modelReasoningEffort: mapEffort(options?.effort),
      ...(this.model ? { model: this.model } : {}),
    });

    const start = Date.now();

    try {
      const turn = await thread.run(input);
      const durationMs = Date.now() - start;

      // Prefer finalResponse; fall back to the last agent_message item.
      let finalText = turn.finalResponse?.trim();
      if (!finalText) {
        const lastAgentMessage = [...turn.items]
          .reverse()
          .find((item) => item.type === "agent_message");
        finalText =
          lastAgentMessage && "text" in lastAgentMessage
            ? lastAgentMessage.text.trim()
            : "";
      }

      const u = turn.usage;
      const inputTokens = u?.input_tokens ?? 0;
      const outputTokens = u?.output_tokens ?? 0;

      return {
        finalText,
        usage: {
          inputTokens,
          outputTokens,
          cacheReadTokens: u?.cached_input_tokens,
          reasoningTokens: u?.reasoning_output_tokens,
          totalTokens: inputTokens + outputTokens,
        },
        turns: 1,
        costUsd: undefined, // subscription auth — no per-call cost reported
        durationMs,
        model: this.model || "codex-default",
        raw: turn,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Codex run failed: ${message}`);
    }
  }
}
