# Multi-Provider LLM Support + Benchmarking

The AI pipeline can run on **Claude** (subscription), **Codex** (subscription), or **OpenRouter** (API key), and there's an admin UI to benchmark each pipeline stage across providers — comparing exact tokens, turns, latency, cost, the submitted prompt, and the raw reply, plus subjective grading.

> **Everything here runs locally only.** The Claude Agent SDK and Codex SDK spawn a local CLI subprocess and read on-disk subscription auth (`~/.claude`, `~/.codex/auth.json`). They **cannot** run in Convex actions or the deployed Vercel app. The benchmark UI is a local dev tool — it works while `pnpm dev` is running. (OpenRouter alone is a plain HTTPS call and could run server-side, but all three share the same local path for consistency.)

## Architecture

Two layers (`src/lib/ai/`):

1. **`runners/` — the `AgentRunner` abstraction.** "Send one system+user prompt to one model, get back normalized telemetry." All provider differences live here.
   - `runners/types.ts` — `AgentRunner`, `RunnerResult` (`{ finalText, usage, turns, costUsd?, durationMs, model, raw, sessionId? }`), `RunOptions`.
   - `runners/claude-runner.ts` — wraps `query()` from `@anthropic-ai/claude-agent-sdk` (the old `runQuery` body, now also capturing `usage`/`num_turns`/`total_cost_usd`).
   - `runners/codex-runner.ts` — wraps `@openai/codex-sdk`, locked to pure text gen (`sandboxMode: "read-only"`, `approvalPolicy: "never"`, `networkAccessEnabled: false`, tmp `workingDirectory`).
   - `runners/openrouter-runner.ts` — `openai` pkg pointed at `https://openrouter.ai/api/v1`.
   - `runners/factory.ts` — `createAgentRunner(provider?, model?)`.
2. **Everything above is provider-agnostic.** `pipeline-provider.ts` (`PipelineAIProvider`) holds all the high-level methods (`splitIntoSections`, `annotateAndDefineBatched`, …) with their JSON parsing + link annotation unchanged; it just calls `runner.run().finalText`. `claude-provider.ts` is now a thin shim (`ClaudeAIProvider extends PipelineAIProvider` with a Claude runner). `provider-factory.ts` builds a `PipelineAIProvider` from any runner.

## Provider matrix

| Provider | Auth | Model format | Reports USD cost? | Prereq |
|----------|------|--------------|-------------------|--------|
| `claude` | Subscription (local `claude` CLI) | bare: `opus`, `sonnet`, `haiku` | Yes (`total_cost_usd`) | Claude CLI logged in |
| `codex` | Subscription (`~/.codex/auth.json`) | bare: `gpt-5-codex`, `o4-mini`, … (omit to use Codex default) | No (subscription) → estimated from pricing table | `codex login` once |
| `openrouter` | API key (paid) | slug: `anthropic/claude-opus-4`, `openai/gpt-5`, `google/gemini-2.5-pro` | Yes (`usage.cost`) | `OPENROUTER_API_KEY` |

Codex reports no per-call USD under subscription auth, so cost for it is **estimated** from `src/lib/benchmark/pricing.ts`. Never set `CODEX_API_KEY` (switches Codex to metered billing).

## Running the real pipeline on another provider

Set env (or pass flags). Defaults to Claude.

```bash
# whole pipeline via env
LLM_PROVIDER=openrouter LLM_MODEL=anthropic/claude-opus-4 pnpm process-chapter <chapterId>

# per-run flags (process-chapter, generate-definitions)
pnpm process-chapter <chapterId> --provider codex --model gpt-5-codex
pnpm generate-definitions --provider openrouter --model openai/gpt-5
```

Env vars (see `.env.local.example`): `LLM_PROVIDER`, `LLM_MODEL`, `OPENROUTER_API_KEY`.

## Benchmarking

### Admin UI — `/admin/benchmarks`
Three tabs:
- **Run** — *Comparison* mode (one task + one input across N providers) or *Suite* mode (a whole fixture suite). Pick a task, an input (a curated fixture, or a real book→chapter), check off providers + models, Run. Results appear live (Convex reactivity) with side-by-side metrics, expandable exact prompt + reply, and a 1–5 grade control.
- **Fixtures** — pick a fixture → every model's output for that input across dates, for head-to-head subjective grading ("same word, different models").
- **Leaderboard** — aggregates completed runs by `provider:model`: avg grade, avg tokens, avg est. cost, avg latency, quality-per-dollar.

### CLI — `pnpm benchmark`
```bash
pnpm benchmark --prompt generate-global-definition --fixture def-contingent-v1 \
  --providers claude:opus,openrouter:openai/gpt-5,codex:gpt-5-codex

pnpm benchmark --prompt split-into-sections --chapter <chapterId> --providers claude:opus
pnpm benchmark --suite definitions --providers claude:opus,claude:sonnet
```
`--providers` is a comma list of `provider:model` (split on the first colon, so OpenRouter `/` slugs survive; model optional for claude/codex).

### Tasks & fixtures
- `src/lib/benchmark/tasks.ts` — `TASKS` maps each benchmarkable prompt id to its valid input kinds, the **exact** production system prompt, and `maxTurns`. Only prompts present here are benchmarkable.
- `src/lib/benchmark/fixtures.ts` — the curated suite, version-controlled with **stable ids** (results key on `fixtureId`, so never rename an id — add a `-v2` instead). Re-run a suite when a new model ships and it joins the fixture history automatically.
- `src/lib/benchmark/pricing.ts` — `MODEL_PRICING` ($/1M tokens) → `estCostUsd()`. **Update prices over time**; unknown models yield no estimate.

## Data model (Convex)
- `benchmarkGroups` — one comparison (same input, N providers).
- `benchmarkRuns` — lean per-run metrics row (drives the reactive grid). Indexes `by_group`, `by_fixture`, `by_prompt`.
- `benchmarkRunTexts` — the **single** home for the big prompt/reply text (one row per run), kept out of the metrics row so the grid query stays lean. Worst case (~200 KB split prompt) is well under Convex's 1 MB doc limit, so there is no `_storage` fallback.

Backend: `convex/benchmarks.ts`. Writes from local Node (`createGroup`/`startRun`/`completeRun`/`failRun`/`setGroupStatus`) follow the unauthenticated `convex/cli.ts` convention; `setGrade` is admin-gated; reads are open (matching `convex/review.ts`). The trigger `src/app/api/benchmark/run/route.ts` (Node runtime) admin-gates via Clerk, creates the group up front, returns the id, and runs providers in the background via `after()`.

## Running locally against production

The models always run locally, so "run locally but write to prod" is just a matter of which Convex deployment the client targets. **Convex functions run *in* the deployment, not on your laptop — so `npx convex deploy` first; the prod app uses whatever was last deployed.** Then:

- **CLIs** (`import-book`, `process-chapter`, `generate-definitions`, `benchmark`): pass `--prod` to target `PROD_CONVEX_URL` instead of dev. A loud banner + `type 'prod'` confirmation guards it (`--yes`/`-y` skips the prompt for non-interactive runs). Requires `PROD_CONVEX_URL` in `.env.local`. Shared logic: `cli/lib/convex-target.ts`.
  ```bash
  pnpm import-book --id 1234 --prod
  pnpm process-chapter <chapterId> --prod
  pnpm benchmark --suite definitions --providers claude:opus --prod
  ```
- **Web UI / dev server**: `pnpm dev:prod` runs `next dev` with the Convex URL overridden to prod (derives the matching `.site` URL), behind the same confirmation. If prod uses different Clerk keys than dev, set them first — the script only swaps Convex.

Pre-launch caveats: no dev safety net (writes hit prod live — take a `npx convex export` snapshot before big runs); the benchmark/import mutations are ungated by the local-CLI convention (fine now, must be locked down before launch).

## Adding a new model or provider
- **New OpenRouter model:** just use its slug in the UI/CLI; add a `MODEL_PRICING` entry for cost estimates.
- **New provider:** add a `runners/<name>-runner.ts` implementing `AgentRunner`, wire it into `runners/factory.ts`, and (if it differs) handle its auth/config there. Nothing above the runner layer changes.
