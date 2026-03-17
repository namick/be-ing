# Claude Agent SDK: System Prompt Configuration

## Overview

The `@anthropic-ai/claude-agent-sdk` (v0.1.0+) uses a **minimal system prompt** by default — containing only essential tool instructions (how to call Read, Bash, Edit, etc.) but **not** the full Claude Code persona, coding guidelines, or response style.

This is a breaking change from the old `@anthropic-ai/claude-code` package (v0.0.x), which applied the full Claude Code system prompt by default.

The distinction is between:

- **"Executor" logic** (tool instructions) — always present in the minimal default
- **"Persona" logic** (Claude Code's coding personality, guidelines, response style) — only present when you opt in with the `claude_code` preset

## System Prompt Type Definition

From the SDK types (v0.2.76):

```typescript
systemPrompt?: string | {
    type: 'preset';
    preset: 'claude_code';
    append?: string;
}
```

## Three Configuration Modes

### Mode 1: Minimal Default (no systemPrompt option)

Best for non-coding agents. Uses only minimal tool instructions — no Claude Code persona.

```typescript
for await (const message of query({
  prompt: "Analyze this data",
  options: { allowedTools: ["Read", "Bash"] }
})) { ... }
```

### Mode 2: Fully Custom String Prompt

Completely replaces the default with your own instructions. Best for specialized non-coding agents.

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

### Mode 3: Claude Code Preset (opt-in to full coding prompt)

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

## Subagent System Prompts

Each subagent gets its own independent prompt and does **not** inherit the parent's system prompt:

```typescript
options: {
  agents: {
    "research-agent": {
      description: "Expert researcher",
      prompt: "You are a research specialist. Synthesize findings from multiple sources.",
      tools: ["Read", "Bash", "WebSearch"],
      model: "sonnet"
    },
    "financial-analyst": {
      description: "Expert in financial data analysis",
      prompt: "You are a financial analyst. Analyze spreadsheets, calculate ratios, and provide forecasts.",
      tools: ["Read", "Bash", "Glob"]
    }
  }
}
```

There is also an experimental field `criticalSystemReminder_EXPERIMENTAL` on agent definitions.

## Settings Sources

By default, `CLAUDE.md` files and user settings are **not loaded** unless you opt in:

```typescript
options: {
  settingSources: ["project"]  // Loads CLAUDE.md from project root
  // "user" loads ~/.claude/CLAUDE.md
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

| Option | Type | Effect |
|--------|------|--------|
| `systemPrompt` | `string \| { type: 'preset', preset: 'claude_code', append?: string }` | Controls the main system prompt |
| `settingSources` | `('user' \| 'project' \| 'local')[]` | Controls loading of CLAUDE.md and settings files |
| `tools` | `string[] \| { type: 'preset', preset: 'claude_code' }` | Controls available built-in tools (independent of system prompt) |
| `allowedTools` | `string[]` | Auto-allow specific tools without prompting |
| `permissionMode` | `'default' \| 'acceptEdits' \| 'bypassPermissions' \| 'plan' \| 'dontAsk'` | Controls tool execution permissions |
| `model` | `string` | Claude model to use |

## Version History

- **v0.0.x (`@anthropic-ai/claude-code`):** Full Claude Code system prompt was the default. All filesystem settings loaded automatically.
- **v0.1.0 (Oct 2025, rebrand to `@anthropic-ai/claude-agent-sdk`):** Breaking change — system prompt no longer defaults to Claude Code's. Settings sources no longer loaded by default.
- **Oct 31, 2025:** Python SDK bug fix (PR #290) to properly enforce the minimal default system prompt.
- **Jan 2026:** Documentation clarified after GitHub issue #17580 — changed terminology from "empty system prompt" to "minimal system prompt."
- **Current (v0.2.76, Mar 2026):** `claude_code` is the only available preset. Supports custom string prompts, preset with append, and per-subagent prompts.

## Official Non-Coding Examples

Anthropic's [claude-agent-sdk-demos](https://github.com/anthropics/claude-agent-sdk-demos) repo includes non-coding agents:

- **Email Agent** — IMAP email assistant
- **Research Agent** — Multi-agent web research with parallel subagents
- **Resume Generator** — Web search → .docx generation
- **Excel Demo** — Spreadsheet manipulation

## References

- [Modifying system prompts (official docs)](https://platform.claude.com/docs/en/agent-sdk/modifying-system-prompts)
- [Agent SDK overview](https://platform.claude.com/docs/en/agent-sdk/overview)
- [Migration guide (v0.0.x → v0.1.0)](https://platform.claude.com/docs/en/agent-sdk/migration-guide)
- [Subagents docs](https://platform.claude.com/docs/en/agent-sdk/subagents)
- [TypeScript SDK V2 preview](https://platform.claude.com/docs/en/agent-sdk/typescript-v2-preview)
- [GitHub issue #17580 — system prompt clarification](https://github.com/anthropics/claude-code/issues/17580)
- [claude-agent-sdk-demos (GitHub)](https://github.com/anthropics/claude-agent-sdk-demos)
- SDK type definitions: `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts`
