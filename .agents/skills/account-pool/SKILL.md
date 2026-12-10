---
name: account-pool
description: Pick which of Benjamin's accounts a thread, a delegated child or a headless lane runs on (four Claude plans, four Console credit pools, two ChatGPT plans, each its own T3 Code instance on every machine), and know what happens when one is spent. Use before delegating or starting a lane, when a run fails with a usage limit, when asked which account has usage left, or when a machine lacks an instance.
---

# Account pool

Benjamin pays for every account here, and each is used inside its own allowance. Read
[docs/account-pool.md](../../../docs/account-pool.md) for the table of instances and the policy; this is the short
form.

## Pick an account

1. Read `~/.local/state/beep/palantiri/account-headroom.json` (or `bun run beep accounts status --json` in
   beep-effect). Never ask Benjamin which account has usage.
2. In T3 Code, name the instance: `delegate_task` with `target.providerInstanceId`, or
   `t3 thread start --provider <instance> --model <model>`. `orchestrator_capabilities` lists the instances a
   machine has.
3. Outside T3 Code, use the account's command: `claude-gmail`, `claude-pm`, `claude-oip`, `claude-krieg` (plain
   `claude`, on that plan), or `grokc <gmail|pm|oip|krieg>` (Grok Build on that Console credit pool).

Order of preference: a Claude plan with usage left, then a ChatGPT plan, then the Console credits. The credits are
for when the plans are spent or the work must be on a Claude model and no plan has usage.

## When an account is spent

Do nothing. T3 Code's server continues the thread on the next account: the other accounts of the same vendor, then
the Console credits, then the other vendor. A notice on the thread says which account it left and which it is on.
A move onto the credits or across vendors hands the thread a summary of its history, not its session: read the
notice and re-read what you need. When every account is spent the thread resumes by itself at the earliest reset.

Never sign an account in or out, copy a sign-in file between machines, or route a subscription through a proxy.

## Which model

Claude plans and Console credits: `claude-opus-5-5`. ChatGPT plans: `gpt-6.2-sol`, effort `medium`. Another model
is Benjamin's choice.

## A machine lacks an instance

In beep-effect: `bun run beep accounts pool status` shows each machine, `accounts pool enroll --host <name>` applies
the manifest again and changes nothing that is already right. A ChatGPT instance that says it is not connected, or a
Claude plan whose token is missing, needs Benjamin: hand it up under **Needs Benjamin**, naming the machine and the
instance.
