---
name: account-pool
description: Pick which of Benjamin's accounts a thread, a delegated child or a headless lane runs on (four Claude plans, four Console credit pools, two ChatGPT plans, each its own T3 Code instance on every machine), and know what happens when one is spent. Use before delegating or starting a lane, when a run fails with a usage limit, when asked which account has usage left, or when a machine lacks an instance.
---

# Account pool

Benjamin pays for every account here, and each is used inside its own allowance. Read
[docs/account-pool.md](../../../docs/account-pool.md) for the table of instances and the policy; this is the short
form.

## Pick an account

1. Read `~/.local/state/beep/palantiri/account-headroom.json` or run `machine-tools accounts status --json`
   from any directory on DankStation. Never ask Benjamin which account has usage.
2. In T3 Code, name the instance: `delegate_task` with `target.providerInstanceId`, or
   `t3 thread start --provider <instance> --model <model>`. `orchestrator_capabilities` lists the instances a
   machine has.
3. Outside T3 Code, use the account's command: `claude-gmail`, `claude-pm`, `claude-oip`, `claude-krieg` (plain
   `claude`, on that plan), or `grokc <gmail|pm|oip|krieg>` (Grok Build on that Console credit pool).

For a new launch run `bun run beep orchestrator launch-plan`. General work, including a CI assertion repair,
starts on `gpt-6.3-astra` with `reasoningEffort=medium`, then `gemini-pro-orchestrator-neon` on
`antigravity`. Add `--efficiency` to swap those two when an outcome includes efficiency, even in mixed work.
CI speed, back-pressure, check selection or relevance, profiling, benchmarks, throughput, memory, bundle,
query and cost optimization qualify. Then try `claude-fable-5-2` with `effort=medium` and
`claude-opus-5-6` with `effort=high`.

Honor pins and binding rules. Report conflicts before launch. Prefer most remaining headroom within a tier,
count aliases once, verify stale limits and skip exhausted or incompatible routes. After plans and Antigravity,
repeat on permitted credits only where both model and effort are verified. Console uses grokc. Wait for the
earliest reset only if all compatible routes are spent. Report no compatible route otherwise. Never reroute
for a bad answer or ordinary error. The isolated scheduled loops accept subscriptions only.

## When an account is spent

T3 Code continues a running thread on a peer, then cycles through Claude plans, Console, ChatGPT plans
and OpenAI credits from the current pool. Read the notice and recover any missing context after a summary
handoff. The server waits for the earliest reset when all are spent. Neon is outside that recovery list.

Never sign an account in or out, copy a sign-in file between machines, or route a subscription through a proxy.

## A machine lacks an instance

From any directory on DankStation, run `machine-tools accounts pool status` to check each machine.
Run `machine-tools accounts pool enroll --host <name>` to reapply the manifest to one machine.
It changes only what differs from the manifest. A ChatGPT instance that says it is not connected, or a
Claude plan whose token is missing, needs Benjamin: hand it up under **Needs Benjamin**, naming the machine and the
instance.
