---
type: Guide
title: The account pool
description: Select an eligible account for a new launch and distinguish it from server recovery of a running thread.
---

# The account pool

Benjamin pays for four Claude plans, two ChatGPT plans and four Anthropic Console organizations, each of which is
granted $200 of API credit a month. Every one is an instance of its own in T3 Code on DankStation, beep-worker,
tbk-worker, dankserver and tom-pc-1-wsl, so no machine is signed in and out of an account again. The
[account-pool exploration](../explorations/account-pool/README.md) holds the decisions, and the
[goal](../goals/account-pool/SPEC.md) what is proven.

## The instances

| Pool | Instances | Runs | Launch mapping | Outside T3 Code |
| --- | --- | --- | --- | --- |
| Claude plans | `claude_gmail`, `claude_pm`, `claude_oip`, `claude_krieg` | Claude Code on the shared `~/.claude`, with that plan's one-year token | Fable medium, then Opus high | `claude-gmail`, `claude-pm`, `claude-oip`, `claude-krieg` |
| Console credits | `credits_gmail`, `credits_pm`, `credits_oip`, `credits_krieg` | Grok Build through Anthropic's Messages API (`grokc <account> agent stdio`) | Require verified effort forwarding | `grokc <account>` |
| ChatGPT plans | `codex_gmail`, `codex_gmail_2` | T3 Code's managed ChatGPT connection | Astra medium | none |
| OpenAI credits | `openai_credits_gmail`, `openai_credits_gmail_2` | Grok Build through the OpenAI API, $500 a month a plan | Require verified Astra support | `grokx <account>` |

The four Claude plans share one config folder, so a thread keeps its session when it moves between them, and each
has the same skills, plugins and history. Every instance on every machine gets the same MCP servers from T3 Code's
own list: alphaxiv, firecrawl and t3-code.

The Console credits do not work in the Claude harness: Claude Code on a Console key answers "Credit balance is too
low" (tried on 2026-12-09). They are reached through Grok Build only. A credit pool stops at zero: no organization
has a payment method or auto-reload, and none is to be added.

## Which to pick

For a new thread read `~/.local/state/beep/palantiri/account-headroom.json` and check the actual local
models and options with `orchestrator_capabilities`. Run `bun run beep orchestrator launch-plan` to see the
local plan. Pass `--efficiency` when any requested outcome includes performance or efficiency. Fixing a broken
CI assertion uses the general order. Reducing CI back-pressure, choosing relevant checks, speeding up CI,
profiling, benchmarking or improving throughput, memory, bundles, queries or cost uses the efficiency order.
A task combining both uses the efficiency order.

| General | Efficiency | Provider and model | T3 option |
| --- | --- | --- | --- |
| 1 | 2 | ChatGPT via Codex, `gpt-6.3-astra` | `reasoningEffort=medium` |
| 2 | 1 | `antigravity`, `gemini-pro-orchestrator-neon` | none |
| 3 | 3 | Claude plan, `claude-fable-5-2` | `effort=medium` |
| 4 | 4 | Claude plan, `claude-opus-5-6` | `effort=high` |

Honor provider and model pins together. Supply a binding model with `--binding`, including a Sol pin, and report conflicts
before launching. Use the most remaining headroom in each tier and count aliases of a plan once. Skip
absent, incompatible or exhausted routes. Verify a stale limit with a short check on that route before excluding
it. Ordinary errors and bad answers stay with their original route.

Only after all eligible plans and Antigravity, repeat the order on permitted credits with proven model and effort
support. Console uses `grokc`. A 6.2-only credit adapter cannot supply Astra. If every compatible route is
spent, wait for the earliest reset and check again. If none is compatible report the reason.
Use the selected instance, model and options together in T3 or pass `--option key=value` to `t3 thread start`.
For domain work choose first, then use the [domain dispatch instructions](agents.md#sub-agents).

The [local checks and fleet handoff](../goals/agent-routing/history/2026-12-15-local.md) describe what the
command can verify. Scheduled documentation and private replay jobs require an isolated subscription adapter.
They cannot use credits, a normal T3 thread or an unrestricted agent.

## When an account is spent

T3 Code's server continues the thread by itself. A run that fails with a usage limit is continued on the next
instance that is not spent:

1. the other accounts of the same pool;
2. then the next pool, in the order Claude plans, Console credits, ChatGPT plans, OpenAI credits, going round: a
   ChatGPT thread tries the other ChatGPT plan, then the OpenAI credits, then the Claude plans, then the Console
   credits;
3. when every account is spent, the thread is armed to resume at the earliest reset.

A notice on the thread says which account it left and which it continues on. Between two Claude plans the session
resumes. Onto the credits, or across vendors, the thread gets a summary of its history.

The order is `usageLimitFailover` in each machine's `~/.t3/userdata/settings.json`, written from the manifest.

## Changing it

The manifest is a private file on DankStation, `~/.config/beep/account-pool.yaml`. The `machine-tools` folder in
`dankstation-ops` contains its schema and an example. Run these commands from any directory on DankStation.

- `machine-tools accounts pool plan` prints what a machine would get, secrets redacted.
- `machine-tools accounts pool enroll [--host <name>]` applies it. A second run changes nothing.
- `machine-tools accounts pool status` reads each machine back.
- `machine-tools accounts pool token <plan>` stores a plan's one-year token in 1Password after Benjamin signs in.

Signing in is Benjamin's: a plan's token once a year, and each ChatGPT plan once a machine in T3 Code's Settings,
Providers.
