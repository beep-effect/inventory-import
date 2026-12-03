---
type: History
title: "Step 5, the laws job takes the shared cache"
description: What ci-cache's step 5 built and checked (PR #702), moved word for word out of PLAN.md.
from: goals/ci-cache
---

# Step 5, the `laws` job takes the shared cache

Moved out of [PLAN.md](../PLAN.md) word for word: since #712 a plan's prose changes only in a documents-only pull
request, and its notes live here. PR #702, merged as c0552b01. The last line is new: the run that showed the
no-cache path.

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
- Seen on #702's own run, 47054500655, job `The root laws` at 5d2e99bf: "No shared cache for this run: turbo keeps
  its local cache", then 74 of 74 tasks, 0 cached.
