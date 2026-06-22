import type { AIProvider } from "./types";
import { MockAIProvider } from "./mock-provider";
import { PipelineAIProvider } from "./pipeline-provider";
import { createAgentRunner } from "./runners/factory";

/**
 * Construct an AIProvider for the named provider.
 *
 * "claude" | "codex" | "openrouter" all share the provider-agnostic
 * PipelineAIProvider, wired to the matching AgentRunner (an optional model
 * slug is forwarded to the runner). "mock" returns the in-memory MockAIProvider
 * used by tests and is the default.
 */
export function createAIProvider(name: string = "mock", model?: string): AIProvider {
  switch (name) {
    case "claude":
    case "codex":
    case "openrouter":
      return new PipelineAIProvider(createAgentRunner(name, model));
    case "mock":
    default:
      return new MockAIProvider();
  }
}
