import type { AIProvider } from "./types";
import { MockAIProvider } from "./mock-provider";
import { ClaudeAIProvider } from "./claude-provider";

export function createAIProvider(name: string = "mock"): AIProvider {
  switch (name) {
    case "claude":
      return new ClaudeAIProvider();
    case "mock":
    default:
      return new MockAIProvider();
  }
}
