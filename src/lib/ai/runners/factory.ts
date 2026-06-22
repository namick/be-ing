import type { AgentRunner, ProviderName } from "./types";
import { ClaudeRunner } from "./claude-runner";
import { CodexRunner } from "./codex-runner";
import { OpenRouterRunner } from "./openrouter-runner";

/**
 * Constructs the AgentRunner for a given provider.
 *
 * Provider defaults to the LLM_PROVIDER env var, then "claude". Model is
 * optional for Claude/Codex (each falls back to its own env/default) but
 * required for OpenRouter, which needs an explicit model slug.
 */
export function createAgentRunner(
  provider?: ProviderName | string,
  model?: string,
): AgentRunner {
  const resolved =
    provider || (process.env.LLM_PROVIDER as ProviderName) || "claude";

  switch (resolved) {
    case "claude":
      return new ClaudeRunner(model);
    case "codex":
      return new CodexRunner(model);
    case "openrouter": {
      const orModel = model ?? process.env.LLM_MODEL;
      if (!orModel) {
        throw new Error(
          "OpenRouter requires a model slug (e.g. \"anthropic/claude-opus-4\"). " +
            "Pass one to createAgentRunner or set LLM_MODEL.",
        );
      }
      return new OpenRouterRunner(orModel);
    }
    default:
      throw new Error(`Unknown LLM provider: ${resolved}`);
  }
}
