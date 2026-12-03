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
| 2 | The three tokens (`ci-pr`, `ci-main`, `dankstation`) into 1Password; their references in `packages/infra/env/op.env.local`, the Worker's address in the root's `.env` as `TURBO_CACHE_API` | Benjamin | todo |
| 3 | Deploy the GitHub stack, which makes the variables, the secrets and the `turbo-cache-write` environment | Benjamin | todo |
| 4 | The workstation's `TURBO_*` lines in its untracked `.env` (optional for the acceptance) | Benjamin | todo |
| 5 | Give the `laws` job (ci-speed step 12) the shared cache that `rest` has. It runs the root laws, which `rest` ran before, so without it a documents-only pull request replays nothing there. The step that sets `TURBO_*` is inline shell, and `ci.yml`'s count in the scripts ledger may only fall: it becomes a command (docs/standards/commands-only.md) that every job calls, which lowers the count | agent | done [notes](history/2026-12-03-laws-shared-cache.md) |
| 6 | Read the acceptance from real runs: the 403 `curl` (with his token, which he runs), a documents-only pull request's "N cached", main's push and the next pull request, `test:slow` replayed; then the closing note | agent | todo |

## Current blocker

Steps 2 and 3 are Benjamin's. Until they are done every run takes "No shared cache for this run" in "The shared
cache" step (run 46331966395) and shows "0 cached".
