---
type: Plan
title: "ci-cache, plan"
description: The steps of the ci-cache goal, which are Benjamin's by-hand steps and then reading the runs after them.
from: goals/ci-cache
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. What was built is in ci-speed's
[PLAN](../ci-speed/PLAN.md), "Step 9, the shared cache"; the by-hand steps are there too, under "By hand,
Benjamin's", and are not copied here.

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 1 | The team `inventory` on the Worker (beep-effect#3611) | Benjamin | done |
| 2 | The three tokens (`ci-pr`, `ci-main`, `dankstation`) into 1Password; their references in `packages/infra/env/op.env.local`, the Worker's address in the root's `.env` as `TURBO_CACHE_API` | Benjamin | done |
| 3 | Deploy the GitHub stack, which makes the variables, the secrets and the `turbo-cache-write` environment | Benjamin | done |
| 4 | The workstation's `TURBO_*` lines in its untracked `.env` (optional for the acceptance) | Benjamin | done |
| 5 | Give the `laws` job (ci-speed step 12) the shared cache that `rest` has. It runs the root laws, which `rest` ran before, so without it a documents-only pull request replays nothing there. The step that sets `TURBO_*` is inline shell, and `ci.yml`'s count in the scripts ledger may only fall: it becomes a command (docs/standards/commands-only.md) that every job calls, which lowers the count | agent | done [notes](history/2026-12-03-laws-shared-cache.md) |
| 6 | Read the acceptance from real runs: the 403 `curl` (with his token, which he runs), a documents-only pull request's "N cached", main's push and the next pull request, `test:slow` replayed; then the closing note | agent | done [notes](history/2026-12-03-acceptance-readings.md) |
| 7 | A package's `check`, `test` and `build` replay when its own closure is unchanged: today each waits for `//#encoded:write`, one root task that hashes every code file, so any code change anywhere gives them all a new hash and only `lint`, the proofs and `test:slow` replay (step 6's notes, runs 47064500912 and 47064778550). The way out is Benjamin's to choose | Benjamin, then agent | doing |

## Current blocker

Step 7 waits for Benjamin's choice; its ways out, with what each costs and replays, are at the end of
[step 6's notes](history/2026-12-03-acceptance-readings.md). Step 6 read every line it could: main's push writes,
pull requests replay `lint`, the proofs and `test:slow` from it, and a read token is refused a write. Two stay
unread: a documents-only run that met a main whose push run had written its laws (none did; few mains write), and a
code change that replays a package's `check`, `test` and `build`, which step 7 makes possible.
