---
type: Goal
title: An account pool on five machines
description: Each Claude plan, Console credit pool and ChatGPT plan is its own T3 Code instance on five machines, enrolled from one manifest, and the fork's server moves a thread whose account is spent to the next one.
status: active
from: explorations/account-pool
---

# An account pool on five machines

## Objective

Work goes on for days without Benjamin signing in, switching an account or approving anything. He approved the
[brief](../../explorations/account-pool/decisions/2026-12-09-the-account-pool-brief-matches.md) on 2026-12-09 and leaves on 2026-12-10 near noon. Every account he
pays for is an instance of its own in T3 Code on DankStation, beep-worker, tbk-worker, dankserver and tom-pc-1-wsl
([machines](../../explorations/account-pool/decisions/2026-12-09-every-machine-but-grok-bot.md)), and a thread whose account has used its allowance continues on the
next account in [his order](../../explorations/account-pool/decisions/2026-12-09-a-spent-account-falls-to-its-vendor-then-credits-then-the-other-vendor.md).

## Non-goals

- grok-bot.
- A proxy holding a subscription sign-in, or a sign-in file copied between machines.
- Usage read for a `setup-token` instance from response headers, `beep accounts` rows for each instance and the
  Console balances, and retiring `/auth-environments`: later, when he is back.
- Any payment method or auto-reload on a Console organization.

## Constraints

- No account address, token, environment id or host address in this repository, beep-effect or the fork. The
  manifest with addresses and `op://` references is a private file on DankStation.
- A secret goes from 1Password to a machine on standard input, never in an argument or a log, and is
  [written once into T3 Code's store](../../explorations/account-pool/decisions/2026-12-09-secrets-are-written-once-into-t3-codes-store.md).
- The [command lives in beep-effect](../../explorations/account-pool/decisions/2026-12-09-the-command-lives-in-beep-effect.md); the
  [switch lives in the fork's server](../../explorations/account-pool/decisions/2026-12-09-the-switch-lives-in-the-t3-code-forks-server.md). Each merges through its
  own repository's gate.
- DankStation is under a compute limit: targeted checks only.
- A machine's `settings.json` is backed up beside itself before it is changed.

## Acceptance

- [ ] `bun run beep accounts pool plan` in beep-effect prints, secrets redacted, the twelve instances, the MCP servers
      and the pool order for a machine, from the private manifest.
- [ ] The four Claude plans' one-year tokens are in 1Password, each stored by `accounts pool token <plan>` after
      Benjamin's sign-in ([decision](../../explorations/account-pool/decisions/2026-12-09-one-setup-token-a-plan-on-every-machine.md)).
- [ ] On each of the five machines `accounts pool status` reports twelve instances present, the four `claude-<plan>`
      commands signed in to a subscription, and `grokc` answering one word on one credit pool
      ([commands](../../explorations/account-pool/decisions/2026-12-09-each-claude-plan-and-credit-pool-is-also-a-command.md),
      [credits](../../explorations/account-pool/decisions/2026-12-09-credits-run-through-grokc-never-the-claude-harness.md)).
- [ ] Each machine's T3 Code lists alphaxiv and firecrawl in its MCP servers
      ([decision](../../explorations/account-pool/decisions/2026-12-09-shared-mcp-servers-go-in-t3-codes-list.md)).
- [ ] Both ChatGPT plans are connected on each machine, by Benjamin in T3 Code's page
      ([decision](../../explorations/account-pool/decisions/2026-12-09-chatgpt-plans-are-t3-codes-managed-connections.md)).
- [ ] The fork build with `usageLimitFailover` runs on all five machines (each server's version read back).
- [ ] On DankStation a thread started on one account is seen to continue on the next after a `usage_limit`
      failure, with the notice on its timeline; how the failure was produced is written in the plan.
- [ ] A thread on a Console credit instance answers in T3 Code on DankStation (`grokc <account> agent stdio` under
      the Local ACP command driver), or the plan records that it does not and the credits leave the automatic order.
- [ ] Benjamin has claimed the API credits of both ChatGPT plans, and a thread on an OpenAI credit instance answers
      in T3 Code on DankStation, or the plan records that Grok Build does not answer on the OpenAI API and the two
      instances stay out of the order
      ([decision](../../explorations/account-pool/decisions/2026-12-09-openai-api-credits-are-a-fourth-pool-tonight.md)).
- [ ] With every account marked spent, a thread is armed to resume at the earliest reset
      ([decision](../../explorations/account-pool/decisions/2026-12-09-a-spent-pool-waits-for-the-earliest-reset.md)).
- [ ] This repository has the skill `account-pool` and the page `docs/account-pool.md`, and `docs/agents.md` links
      them.
