---
type: Guide
title: The account pool
description: The twelve T3 Code instances every machine has, one for each Claude plan, Console credit pool and ChatGPT plan, which to pick, and what the server does when one is spent.
---

# The account pool

Benjamin pays for four Claude plans, two ChatGPT plans and four Anthropic Console organizations, each of which is
granted $200 of API credit a month. Every one is an instance of its own in T3 Code on DankStation, beep-worker,
tbk-worker, dankserver and tom-pc-1-wsl, so no machine is signed in and out of an account again. The
[account-pool exploration](../explorations/account-pool/README.md) holds the decisions, and the
[goal](../goals/account-pool/SPEC.md) what is proven.

## The instances

| Pool | Instances | Runs | Default model | Outside T3 Code |
| --- | --- | --- | --- | --- |
| Claude plans | `claude_gmail`, `claude_pm`, `claude_oip`, `claude_krieg` | Claude Code on the shared `~/.claude`, with that plan's one-year token | `claude-opus-5-5` | `claude-gmail`, `claude-pm`, `claude-oip`, `claude-krieg` |
| Console credits | `credits_gmail`, `credits_pm`, `credits_oip`, `credits_krieg` | Grok Build through Anthropic's Messages API (`grokc <account> agent stdio`) | `claude-opus-5-5` | `grokc <account>` |
| ChatGPT plans | `codex_gmail`, `codex_gmail_2` | T3 Code's managed ChatGPT connection | `gpt-6.2-sol` | none |
| OpenAI credits | `openai_credits_gmail`, `openai_credits_gmail_2` | Grok Build through the OpenAI API, $500 a month a plan | `gpt-6.2-sol` | `grokx <account>` |

The four Claude plans share one config folder, so a thread keeps its session when it moves between them, and each
has the same skills, plugins and history. Every instance on every machine gets the same MCP servers from T3 Code's
own list: alphaxiv, firecrawl and t3-code.

The Console credits do not work in the Claude harness: Claude Code on a Console key answers "Credit balance is too
low" (tried on 2026-12-09). They are reached through Grok Build only. A credit pool stops at zero: no organization
has a payment method or auto-reload, and none is to be added.

## Which to pick

Read the headroom first (`~/.local/state/beep/palantiri/account-headroom.json`, or `bun run beep accounts status
--json` in beep-effect), then name the instance: `delegate_task` with `target.providerInstanceId`, or `t3 thread
start --provider <instance> --model <model>`. A Claude plan with usage left comes first, then a ChatGPT plan, then
the credits.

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

The manifest is a private file on DankStation, `~/.config/beep/account-pool.yaml`; its schema and an example are in
beep-effect. In beep-effect:

- `bun run beep accounts pool plan` prints what a machine would get, secrets redacted.
- `bun run beep accounts pool enroll [--host <name>]` applies it; a second run changes nothing.
- `bun run beep accounts pool status` reads each machine back.
- `bun run beep accounts pool token <plan>` stores a plan's one-year token in 1Password after Benjamin signs in.

Signing in is Benjamin's: a plan's token once a year, and each ChatGPT plan once a machine in T3 Code's Settings,
Providers.
