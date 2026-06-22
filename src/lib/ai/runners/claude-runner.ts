import { query } from "@anthropic-ai/claude-agent-sdk";
import type { AgentRunner, RunnerResult, RunOptions } from "./types";

const CLAUDE_CODE_PATH = process.env.CLAUDE_CODE_PATH || "claude";
const QUERY_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_QUERY_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 2000;

// error_max_turns fires when the model returns an empty turn (e.g. after a
// rate-limit event) that exhausts maxTurns:1 — a clean retry resolves it.
function isTransientQueryError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.message.includes(": error_max_turns");
}

/**
 * Runs a single prompt through the Claude Agent SDK.
 *
 * The retry/timeout/logging behavior here is lifted verbatim from the legacy
 * `runQuery` in claude-provider.ts so Claude behavior stays byte-for-byte
 * identical: a MAX_QUERY_RETRIES exponential-backoff loop on transient
 * error_max_turns errors, a QUERY_TIMEOUT_MS Promise.race timeout, and the
 * per-message progress logging.
 */
export class ClaudeRunner implements AgentRunner {
  readonly provider = "claude" as const;
  readonly model: string;

  constructor(model?: string) {
    this.model =
      model || process.env.LLM_MODEL || process.env.CLAUDE_MODEL || "opus";
  }

  async run(prompt: string, options?: RunOptions): Promise<RunnerResult> {
    const tag = options?.label ? `[${options.label}]` : "";

    for (let attempt = 0; attempt <= MAX_QUERY_RETRIES; attempt++) {
      if (attempt > 0) {
        const delayMs = RETRY_BASE_DELAY_MS * Math.pow(2, attempt - 1);
        console.log(`  ${tag} Transient error — retrying in ${delayMs / 1000}s (attempt ${attempt + 1}/${MAX_QUERY_RETRIES + 1})...`);
        await new Promise((r) => setTimeout(r, delayMs));
      }

      const start = Date.now();
      const elapsed = () => ((Date.now() - start) / 1000).toFixed(1);

      console.log(`  ${tag} Starting query (prompt: ${prompt.length} chars)...`);

      const queryOptions: Record<string, unknown> = {
        model: this.model,
        maxTurns: options?.maxTurns ?? 1,
        tools: [],
        thinking: { type: "disabled" },
        effort: options?.effort || "low",
        settingSources: [],
        pathToClaudeCodeExecutable: CLAUDE_CODE_PATH,
      };

      if (options?.systemPrompt !== undefined) {
        queryOptions.systemPrompt = options.systemPrompt;
      }

      if (options?.resume) {
        queryOptions.resume = options.resume;
      }

      if (options?.persistSession === false) {
        queryOptions.persistSession = false;
      }

      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => {
          reject(new Error(`${tag} Query timed out after ${QUERY_TIMEOUT_MS / 1000}s`));
        }, QUERY_TIMEOUT_MS);
      });

      const queryPromise = (async (): Promise<RunnerResult> => {
        let sessionId = "";

        for await (const msg of query({
          prompt,
          options: queryOptions,
        })) {
          if ("session_id" in msg && msg.session_id) {
            sessionId = msg.session_id as string;
          }

          if (msg.type === "result") {
            if (msg.subtype === "success" && msg.result) {
              console.log(`  ${tag} Completed in ${elapsed()}s (result: ${msg.result.length} chars)`);

              const u = msg.usage as Record<string, number>;
              const inputTokens = u.input_tokens ?? 0;
              const outputTokens = u.output_tokens ?? 0;
              const modelUsage = (msg as { modelUsage?: Record<string, unknown> }).modelUsage ?? {};

              return {
                finalText: msg.result.trim(),
                usage: {
                  inputTokens,
                  outputTokens,
                  cacheReadTokens: u.cache_read_input_tokens,
                  cacheWriteTokens: u.cache_creation_input_tokens,
                  totalTokens: inputTokens + outputTokens,
                },
                turns: msg.num_turns,
                costUsd: msg.total_cost_usd,
                durationMs: msg.duration_ms,
                model: Object.keys(modelUsage)[0] ?? this.model,
                raw: msg,
                sessionId: sessionId || msg.session_id,
              };
            }
            throw new Error(`${tag} Query failed after ${elapsed()}s: ${msg.subtype}`);
          } else if (msg.type === "assistant") {
            const contentLen = typeof msg.message?.content === "string"
              ? msg.message.content.length
              : Array.isArray(msg.message?.content)
                ? msg.message.content.reduce((n: number, b: unknown) => n + ((b as { text?: string }).text?.length || 0), 0)
                : 0;
            console.log(`  ${tag} [${elapsed()}s] assistant (${contentLen} chars)`);
          } else if (msg.type === "system") {
            console.log(`  ${tag} [${elapsed()}s] system: ${(msg as { type: string; subtype?: string }).subtype || ""}`);
          } else {
            console.log(`  ${tag} [${elapsed()}s] ${msg.type}`);
          }
        }
        throw new Error(`${tag} No result from Claude query after ${elapsed()}s`);
      })();

      try {
        return await Promise.race([queryPromise, timeoutPromise]);
      } catch (error) {
        if (attempt < MAX_QUERY_RETRIES && isTransientQueryError(error)) {
          console.log(`  ${tag} Transient error detected: ${error instanceof Error ? error.message : String(error)}`);
          continue;
        }
        throw error;
      }
    }

    // Unreachable — loop always returns or throws
    throw new Error(`${tag} Exhausted retries`);
  }
}
