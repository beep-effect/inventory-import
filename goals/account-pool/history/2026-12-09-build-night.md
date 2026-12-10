---
type: History
title: The account pool's build night
description: Where each step of the account pool plan stood on the evening of 2026-12-09, and what waits on whom.
---

# The account pool's build night

What each step of the [plan](../PLAN.md) has to say beyond its status word, as of the evening of 2026-12-09.

## Step 1, the fork

The switch rule ([beep-effect/t3code#8](https://github.com/beep-effect/t3code/pull/8)) merged into the fork's `main`,
reconciled with upstream (`2da27862bd`), and published as `v0.1.15-fork.20261210.2`. DankStation runs
`v0.1.15-fork.20261210.21` (built on top of `2da27862bd`), and `beep-worker`, `dankserver`, `tbk-worker`,
`tom-pc-1-wsl`, and `grok-bot` all run `v0.1.15-fork.20261210.2`.

## Step 2, beep-effect

The enroll command is [beep-effect/beep-effect#3763](https://github.com/beep-effect/beep-effect/pull/3763). Reviewer
findings, Fallow complexity, coverage, and `op item create --template /dev/stdin` fixes were pushed; hosted CI is
running on the branch while the command runs from its worktree.

## Step 3, this repository

The skill, `docs/account-pool.md`, and the packet merged in pull request 1537.

## Steps 5–9, tokens, enrollment, failover proofs, and ChatGPT sign-ins

- **Step 5:** All four one-year Claude setup tokens (`gmail`, `pm`, `oip`, `krieg`) were captured with
  `accounts pool token <plan>` and stored in 1Password `BEEP_SECRETS`.
- **Steps 6 and 8:** `accounts pool enroll` succeeded across all five core machines (DankStation, `beep-worker`,
  `dankserver`, `tbk-worker`, `tom-pc-1-wsl`). `accounts pool status` confirmed all 11 claimed instances present
  (`openai_credits_gmail` remains skipped until ~2026-12-16), all four `claude-<plan>` commands signed in, `grokc-pm`
  answering `ok`, and both `alphaxiv` and `firecrawl` MCP servers enabled with stored secrets on every host.
  `grok-bot` was also updated to `v0.1.15-fork.20261210.2` over an SSH tunnel and enrolled via a separate private
  manifest so its sleep state does not fail default five-machine status checks.
- **Step 7:** Verified live on DankStation using a temporary local HTTP 429 mock server (`x-should-retry: false`,
  `reset after 2h 0m 0s` on `failover_proof_a`, `reset after 1h 0m 0s` on `failover_proof_b`): forced `usage_limit`
  switched `failover_proof_a` to `credits_pm` with the `Switched account` notice and an `ok` reply, and an all-spent
  pool posted `Account pool spent` and armed `limitRecovery` on the earlier reset (`failover_proof_b`, +1h).
  `settings.json` was restored byte-for-byte afterward and both proof threads were archived.
- **Step 9:** Benjamin connected both `ChatGPT (gmail)` (`codex_gmail`) and `ChatGPT (gmail-2)` (`codex_gmail_2`) in
  T3 Code Settings → Providers across all six machines (the five core machines plus `grok-bot`);
  `orchestrator_capabilities` confirmed zero auth constraints on all twelve connections.

## Step 5a, the OpenAI API credits

Benjamin claimed the `gmail-2` plan's credits and its key is in 1Password. The `gmail` plan's credits can be
claimed once that plan is seven days old, about 2026-12-16; its entry is in the manifest, marked as not claimed.

## Step 5b, Grok Build on the OpenAI API

`grokx gmail-2` answered in a T3 Code thread. The wrapper and the instance are in the manifest of the enroll
command's branch; they reach `main` with step 2.

## Two things found on the way

- A thread on a credits instance started with approvals on, because Grok Build takes no always-approve default for
  an agent session. The wrappers now add `--always-approve` to an agent start, and the enroll command writes them.
- Each credits account has its own command, `grokc-<account>` or `grokx-<account>`, as each Claude plan has
  `claude-<plan>`.
