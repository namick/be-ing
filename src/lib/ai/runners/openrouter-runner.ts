import OpenAI from "openai";
import type { AgentRunner, RunnerResult, RunOptions } from "./types";

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

/**
 * Runs a single prompt through any OpenRouter model via the OpenAI-compatible
 * chat-completions API. Model is required and uses OpenRouter slugs such as
 * "anthropic/claude-opus-4" or "openai/gpt-5".
 */
export class OpenRouterRunner implements AgentRunner {
  readonly provider = "openrouter" as const;
  readonly model: string;
  private client: OpenAI;

  constructor(model: string) {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new Error(
        "OPENROUTER_API_KEY is not set — required for the OpenRouter runner.",
      );
    }
    this.model = model;
    this.client = new OpenAI({ baseURL: OPENROUTER_BASE_URL, apiKey });
  }

  async run(prompt: string, options?: RunOptions): Promise<RunnerResult> {
    const start = Date.now();

    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      ...(options?.systemPrompt
        ? [{ role: "system" as const, content: options.systemPrompt }]
        : []),
      { role: "user" as const, content: prompt },
    ];

    // `usage: { include: true }` is an OpenRouter extension not present in the
    // OpenAI types — cast so the params object compiles.
    const params = {
      model: this.model,
      messages,
      usage: { include: true },
    } as OpenAI.Chat.ChatCompletionCreateParamsNonStreaming & {
      usage: { include: boolean };
    };

    const res = await this.client.chat.completions.create(params);
    const durationMs = Date.now() - start;

    const finalText = res.choices[0]?.message?.content?.trim() ?? "";

    // Cast for the OpenRouter-specific usage extras (cost, cached/reasoning
    // token details) that aren't in the OpenAI types.
    const usage = (res.usage ?? {}) as {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
      cost?: number;
      prompt_tokens_details?: { cached_tokens?: number };
      completion_tokens_details?: { reasoning_tokens?: number };
    };

    const inputTokens = usage.prompt_tokens ?? 0;
    const outputTokens = usage.completion_tokens ?? 0;

    return {
      finalText,
      usage: {
        inputTokens,
        outputTokens,
        cacheReadTokens: usage.prompt_tokens_details?.cached_tokens,
        reasoningTokens: usage.completion_tokens_details?.reasoning_tokens,
        totalTokens: usage.total_tokens ?? inputTokens + outputTokens,
      },
      turns: 1,
      costUsd: usage.cost, // OpenRouter credits ≈ USD
      durationMs,
      model: res.model ?? this.model,
      raw: res,
    };
  }
}
