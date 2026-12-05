---
type: Plan
title: Turbo's remote cache for every agent, worktree and machine, plan
description: The principals in beep-effect, the command and the runner here, then the tokens, the four enrollments and the replay read from real runs.
---

# Plan

The [specification](SPEC.md) lists the acceptance checks.

| # | Step | Status |
| --- | --- | --- |
| 1 | beep-effect: `beep-worker`, `dankserver` and `tbk-worker` as write principals of the team `inventory`, merged through its gate, which deploys the cache Worker | in progress |
| 2 | The enrollment's schema, the plan's schema and the rule that decides a run's cache, with its matrix of tests | not started |
| 3 | The service that reads the machine's file, the pins, the runtime's versions and the token; `runCheck` takes its plan in place of `cacheTokenEnv`, names the local folder, and prints the one line when the remote cache is skipped | not started |
| 4 | `cache enroll`, `cache status` and `cache probe` on the repository's CLI, with the generated command page | not started |
| 5 | The three tokens from Alchemy state into 1Password (`dankserver` and `tbk-worker` in their own vaults, `beep-worker` in `BEEP_SECRETS`); the four machines enrolled; `cache probe` on each | not started |
| 6 | The replay on tbk-worker between two worktrees, and a worktree's task "cached" in its pull request's CI | not started |
| 7 | DankStation's primary `.env` loses its three cache lines; `.env.example`, the agent guide and a page on enrolling a machine | not started |

## Account changes

None yet. Each token minted, each 1Password item made and each machine enrolled is written here with its date.
