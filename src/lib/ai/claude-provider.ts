import { PipelineAIProvider } from "./pipeline-provider";
import { createAgentRunner } from "./runners/factory";

// Re-export so existing imports of these from claude-provider keep working now
// that the shared implementation lives in pipeline-provider.
export { shortAuthorName, ANNOTATION_SYSTEM_PROMPT } from "./pipeline-provider";

/**
 * Claude-backed AI provider. A thin shim over {@link PipelineAIProvider}: the
 * pipeline logic (splitting, annotation, definitions, video matching) is
 * provider-agnostic and lives in PipelineAIProvider; this class just wires in
 * the Claude AgentRunner so Claude behavior stays byte-for-byte identical.
 *
 * The retry/timeout/logging that used to live in this module's `runQuery` now
 * lives verbatim in the Claude runner (src/lib/ai/runners/claude-runner.ts).
 */
export class ClaudeAIProvider extends PipelineAIProvider {
  constructor() {
    super(createAgentRunner("claude"));
  }
}
