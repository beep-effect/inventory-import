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
| 5 | Give the `laws` job (ci-speed step 12) the shared cache that `rest` has. It runs the root laws, which `rest` ran before, so without it a documents-only pull request replays nothing there. The step that sets `TURBO_*` is inline shell, and `ci.yml`'s count in the scripts ledger may only fall: it becomes a command (docs/standards/commands-only.md) that every job calls, which lowers the count | agent | done |
| 6 | Read the acceptance from real runs: the 403 `curl` (with his token, which he runs), a documents-only pull request's "N cached", main's push and the next pull request, `test:slow` replayed; then the closing note | agent | todo |

## Current blocker

Steps 2 and 3 are Benjamin's. Until they are done every run takes "No shared cache for this run" in "The shared
cache" step (run 46331966395) and shows "0 cached".

## Step 5, the `laws` job takes the shared cache

Built 2026-12-03.

- `ci.yml`, job `laws`: the write environment on a push to main (once `TURBO_CACHE_API` is set, as the other four
  jobs have it) and "The shared cache" step before its first turbo step, word for word as `rest` has it. A push to
  main still runs every law with `--force`, so it writes what it made. The laws with a ledger stay uncached
  (`cache: false` in `turbo.json`, checked with `turbo run --dry=json`), so `LEDGER_BASE` never reaches a replay.
- The step was already a command: `goals/commands-only` ported the inline shell to `bun run beep ci shared-cache`
  before this step, and deleted the scripts ledger empty (docs/standards/commands-only.md, "No ledger"), so there
  was no count left to lower. The command's row now names its five jobs, and `docs/commands.md` was written again.
- `packages/tooling/tool/cli/test/SharedCacheWorkflow.test.ts` reads `ci.yml` as YAML: every job that runs turbo
  either takes the cache (`rest`, `laws`, `web`, `slow`, `model`: the environment, the step with its four settings
  word for word, before any turbo step) or is named with its reason (`reason`: its one task is never cached and a
  push to main does not force it, so a write there could keep a workstation's result). No other job names the
  environment or calls the step.
- The with-cache path is proved by a test, not on CI: `Ci.test.ts` runs `ci shared-cache` with all four settings
  (turbo's four variables written, the token redacted where there is no file) and with each of `API`, `TEAM` and
  `TOKEN` empty ("No shared cache for this run: turbo keeps its local cache", nothing written).
- The no-cache path is seen on this step's pull request: its `laws` job says "No shared cache for this run".
- **Not verified:** the hosted path with the cache. It needs steps 2 and 3 (Benjamin's); step 6 reads it.
