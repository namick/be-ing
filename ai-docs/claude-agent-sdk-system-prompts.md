# Claude Agent SDK: System Prompt & Configuration

## Architecture

The `@anthropic-ai/claude-agent-sdk` spawns the **Claude Code CLI as a subprocess**. When you call `query()`, the SDK creates an independent process running the CLI executable. The two processes communicate via **JSON-lines over stdin/stdout** — each message is a complete JSON object on a single line.

Your code never calls the Anthropic API directly — all API communication routes through the CLI subprocess. This is why the SDK supports Bedrock (`CLAUDE_CODE_USE_BEDROCK=1`), Vertex AI (`CLAUDE_CODE_USE_VERTEX=1`), and Azure Foundry (`CLAUDE_CODE_USE_FOUNDRY=1`) via environment variables.

Two options in the API confirm this architecture:
- `pathToClaudeCodeExecutable` — path to the CLI binary
- `spawnClaudeCodeProcess` — custom function to spawn the CLI in VMs, containers, or remote environments

## System Prompt Overview

The SDK uses a **minimal system prompt** by default — containing only essential tool instructions (how to call Read, Bash, Edit, etc.) but **not** the full Claude Code persona, coding guidelines, or response style.

This is a breaking change from the old `@anthropic-ai/claude-code` package (v0.0.x), which applied the full Claude Code system prompt by default.

The distinction is between:

- **"Executor" logic** (tool instructions) — always present in the minimal default
- **"Persona" logic** (Claude Code's coding personality, guidelines, response style) — only present when you opt in with the `claude_code` preset

## System Prompt Type Definition

```typescript
systemPrompt?: string | {
    type: 'preset';
    preset: 'claude_code';
    append?: string;
}
```

## Four Configuration Methods

### Method 1: Minimal Default (no systemPrompt option)

Best for non-coding agents. Uses only minimal tool instructions — no Claude Code persona.

```typescript
for await (const message of query({
  prompt: "Analyze this data",
  options: { allowedTools: ["Read", "Bash"] }
})) { ... }
```

### Method 2: Fully Custom String Prompt

Completely replaces the default with your own instructions. Best for specialized non-coding agents.

**Important:** A custom string prompt replaces _everything_ — you lose built-in tool instructions, safety instructions, and environment context. You must include these yourself if needed.

```typescript
for await (const message of query({
  prompt: "Review the contract in contracts/vendor-agreement.pdf",
  options: {
    systemPrompt: "You are a legal contract analyst. Focus on identifying liability clauses and flagging non-standard terms. Always cite specific contract sections.",
    allowedTools: ["Read", "Bash", "Glob", "Grep"],
    permissionMode: "acceptEdits"
  }
})) { ... }
```

### Method 3: Claude Code Preset (opt-in to full coding prompt)

Explicitly opt in to the full Claude Code system prompt. Use this when you want the full coding assistant behavior.

```typescript
for await (const message of query({
  prompt: "Fix the bug in auth.py",
  options: {
    systemPrompt: { type: "preset", preset: "claude_code" }
  }
})) { ... }
```

You can also **append** custom instructions to the preset:

```typescript
for await (const message of query({
  prompt: "Fix the bug and explain your reasoning",
  options: {
    systemPrompt: {
      type: "preset",
      preset: "claude_code",
      append: "Always explain your reasoning step by step."
    }
  }
})) { ... }
```

### Method 4: Output Styles (persistent file-based configurations)

Output styles are saved markdown files that modify Claude's system prompt. They persist across sessions and can be shared via git.

- **User-level:** `~/.claude/output-styles/`
- **Project-level:** `.claude/output-styles/`

Output styles are loaded when `settingSources` includes `'user'` or `'project'`. Activate via `/output-style [style-name]` in the CLI.

### Comparison of Methods

| Feature | Minimal Default | Custom String | Preset + Append | Output Styles |
|---------|----------------|---------------|-----------------|---------------|
| **Built-in tool instructions** | Preserved | Lost | Preserved | Preserved |
| **Built-in safety** | Maintained | Must be added | Maintained | Maintained |
| **Environment context** | Automatic | Must be provided | Automatic | Automatic |
| **Persistence** | N/A | Session only | Session only | Across sessions |
| **Customization** | None | Complete control | Additions only | Replace default |

## Subagent System Prompts

Each subagent gets its own independent prompt and does **not** inherit the parent's system prompt.

Full `AgentDefinition` type:

```typescript
type AgentDefinition = {
  description: string;          // When to use this agent (required)
  prompt: string;               // The agent's system prompt (required)
  tools?: string[];             // Allowed tools (inherits all from parent if omitted)
  disallowedTools?: string[];   // Tools to explicitly block
  model?: "sonnet" | "opus" | "haiku" | "inherit";
  mcpServers?: AgentMcpServerSpec[];  // MCP servers for this subagent
  skills?: string[];            // Skill names to preload
  maxTurns?: number;            // Per-subagent turn limit
  criticalSystemReminder_EXPERIMENTAL?: string;  // Critical reminder added to system prompt
};
```

Example:

```typescript
options: {
  agents: {
    "research-agent": {
      description: "Expert researcher",
      prompt: "You are a research specialist. Synthesize findings from multiple sources.",
      tools: ["Read", "Bash", "WebSearch"],
      model: "sonnet",
      maxTurns: 20
    },
    "financial-analyst": {
      description: "Expert in financial data analysis",
      prompt: "You are a financial analyst. Analyze spreadsheets, calculate ratios, and provide forecasts.",
      tools: ["Read", "Bash", "Glob"],
      disallowedTools: ["Write"]
    }
  }
}
```

## Settings Sources

By default, filesystem settings are **not loaded** unless you opt in. This controls more than just CLAUDE.md — it also governs skills, slash commands, output styles, and local settings.

```typescript
options: {
  settingSources: ["project"]
  // "project" loads from project root:
  //   - CLAUDE.md / .claude/CLAUDE.md
  //   - .claude/skills/SKILL.md (skills)
  //   - .claude/commands/*.md (slash commands)
  //   - .claude/output-styles/ (output styles)
  // "user" loads from ~/.claude/:
  //   - ~/.claude/CLAUDE.md
  //   - ~/.claude/output-styles/
  // "local" loads local settings
}
```

Without `settingSources`, even with the `claude_code` preset, CLAUDE.md content won't be loaded.

## What the Full Claude Code System Prompt Contains

The `claude_code` preset assembles 110+ dynamic strings including:

- Core behavioral guidelines and response style
- Tool descriptions and usage patterns
- Git/file management best practices
- Security instructions (OWASP, injection prevention)
- Environment detection (OS, shell, git status)
- CLAUDE.md content (if settingSources configured)
- Output formatting rules

For non-coding agents, most of this is irrelevant or counterproductive.

## Key Options That Affect Behavior

| Option | Type | Default | Effect |
|--------|------|---------|--------|
| `systemPrompt` | `string \| { type: 'preset', preset: 'claude_code', append?: string }` | Minimal prompt | Controls the main system prompt |
| `settingSources` | `('user' \| 'project' \| 'local')[]` | `[]` (none) | Controls loading of CLAUDE.md, skills, commands, output styles |
| `tools` | `string[] \| { type: 'preset', preset: 'claude_code' }` | `undefined` | Controls available built-in tools (independent of system prompt) |
| `allowedTools` | `string[]` | `[]` | Auto-allow specific tools without prompting |
| `disallowedTools` | `string[]` | `[]` | Tools to always deny (overrides allowedTools and permissionMode) |
| `canUseTool` | callback function | `undefined` | Dynamic per-tool permission logic |
| `permissionMode` | `'default' \| 'acceptEdits' \| 'bypassPermissions' \| 'plan' \| 'dontAsk' \| 'auto'` | `'default'` | Controls tool execution permissions |
| `model` | `string` | CLI default | Claude model to use |
| `fallbackModel` | `string` | `undefined` | Model to use if primary fails |
| `thinking` | `{ type: 'adaptive' } \| { type: 'enabled', budgetTokens: N } \| { type: 'disabled' }` | `{ type: 'adaptive' }` | Controls thinking/reasoning depth |
| `effort` | `'low' \| 'medium' \| 'high' \| 'max'` | `'high'` | Controls response effort (works with adaptive thinking) |
| `maxTurns` | `number` | `undefined` | Maximum agentic turns before stopping |
| `maxBudgetUsd` | `number` | `undefined` | Maximum budget in USD for the query |
| `outputFormat` | `{ type: 'json_schema', schema: JSONSchema }` | `undefined` | Structured output schema |
| `betas` | `string[]` | `[]` | Enable beta features |
| `pathToClaudeCodeExecutable` | `string` | Built-in | Path to Claude Code CLI binary |
| `spawnClaudeCodeProcess` | function | `undefined` | Custom spawn for VMs/containers/remote |

## Prompt Input

The `prompt` parameter accepts two forms:

```typescript
// Simple string prompt
query({ prompt: "Fix the bug in auth.py", options: { ... } })

// Streaming input for multi-turn conversations
query({
  prompt: asyncIterableOfSDKUserMessages,
  options: { ... }
})
```

Use `AsyncIterable<SDKUserMessage>` with `streamInput()` on the Query object for multi-turn conversations. The V2 interface preview (`send()` and `stream()` patterns) simplifies this further.

## Context Window

As of March 13, 2026, the **1M context window is GA** for Opus 4.6 and Sonnet 4.6 — no beta header required. Requests over 200K tokens just work at standard pricing ($5/$25 per million tokens for Opus 4.6). The SDK inherits this automatically through the CLI subprocess.

Server-side **compaction** is also available (beta: `compact-2026-01-12`) for effectively infinite conversations — the API automatically summarizes earlier context when approaching the window limit.

## Version History

- **v0.0.x (`@anthropic-ai/claude-code`):** Full Claude Code system prompt was the default. All filesystem settings loaded automatically.
- **v0.1.0 (Oct 2025, rebrand to `@anthropic-ai/claude-agent-sdk`):** Breaking change — system prompt no longer defaults to Claude Code's. Settings sources no longer loaded by default.
- **Oct 31, 2025:** Python SDK bug fix (PR #290) to properly enforce the minimal default system prompt.
- **Jan 2026:** Documentation clarified after GitHub issue #17580 — changed terminology from "empty system prompt" to "minimal system prompt."
- **Mar 13, 2026:** 1M context window GA for Opus 4.6 and Sonnet 4.6. No beta header required.
- **Current (Mar 2026):** `claude_code` is the only available preset. V2 interface preview available with `send()` and `stream()` patterns.

## Official Non-Coding Examples

Anthropic's [claude-agent-sdk-demos](https://github.com/anthropics/claude-agent-sdk-demos) repo includes non-coding agents:

- **Email Agent** — IMAP email assistant
- **Research Agent** — Multi-agent web research with parallel subagents
- **Resume Generator** — Web search → .docx generation
- **Excel Demo** — Spreadsheet manipulation

## References

- [Modifying system prompts (official docs)](https://platform.claude.com/docs/en/agent-sdk/modifying-system-prompts)
- [Agent SDK overview](https://platform.claude.com/docs/en/agent-sdk/overview)
- [TypeScript SDK reference](https://platform.claude.com/docs/en/agent-sdk/typescript)
- [Migration guide (v0.0.x → v0.1.0)](https://platform.claude.com/docs/en/agent-sdk/migration-guide)
- [Subagents docs](https://platform.claude.com/docs/en/agent-sdk/subagents)
- [TypeScript SDK V2 preview](https://platform.claude.com/docs/en/agent-sdk/typescript-v2-preview)
- [GitHub issue #17580 — system prompt clarification](https://github.com/anthropics/claude-code/issues/17580)
- [claude-agent-sdk-demos (GitHub)](https://github.com/anthropics/claude-agent-sdk-demos)
- [1M context GA announcement](https://claude.com/blog/1m-context-ga)
- [Inside the Claude Agent SDK: stdin/stdout architecture](https://buildwithaws.substack.com/p/inside-the-claude-agent-sdk-from)
- SDK type definitions: `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`
