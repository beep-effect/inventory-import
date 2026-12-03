---
type: History
title: "Step 15: the slow tests on two workers"
description: Why the slow job gives its tests two workers, and the hosted runs that timed it before it stayed.
from: goals/ci-speed
---

# Step 15, the slow tests on two workers

The slow job ran `test:slow` and `test:live` two tasks at a time with one Vitest worker each. Its one long task,
`@inventory/app#test:slow`, then ran its 44 files one after another: their times add up to 602 s of the task's 676 s
(run 47050687871), while turbo's other slot sat empty once `@beep/repo-cli#test:slow` ended at 101 s. The job now
gives each task two workers (`VITEST_MAX_WORKERS: 2` in `ci.yml`), the four cores of the runner for two tasks. Nothing
it runs changes: the same files, the same limits, the same `PROPERTY_RUNS`. The workstation already runs these files
side by side (no `VITEST_MAX_WORKERS`), so none of them leans on running alone.

Timed on the pull request's own runs before it stays, as `docs/standards/engineering.md` asks of a job given more
workers. The two longest files bound the task from below: `Stack.slow.test.ts` (165 s) and `WriteLimits.slow.test.ts`
(152 s).

## Before CI: two pinned cores on the workstation

Two pinned cores stand in for the runner's four (`docs/standards/engineering.md`, "The check on CI"). With
`CI=true VITEST_MAX_WORKERS=2 taskset -c 0-1`, `vitest run --project slow` in `apps/inventory` passed all 44 files and
207 tests in 556.54 s.

## Seen on CI

The change merged as #705 (3371df5e, 2026-12-03 07:15 UTC). Read with `gh run view --json jobs` and the
`turbo-runs-slow` artifact from #705's own run and the green pull-request runs after it that reached the slow job:

| Run | Slow job | `@inventory/app#test:slow` |
| --- | ---: | ---: |
| 47055637987 (#705) | 533 s | 392 s |
| 47057232567 | 561 s | 422 s |
| 47058057690 | 586 s | 441 s |
| 47058185944 | 661 s | 508 s |
| 47059276873 | 582 s | 437 s |

Before, over the 40 green pull-request runs of "Seen on CI, 2026-12-03" in PLAN, the slow job took 729 to 1,197 s
(median 964), and `@inventory/app#test:slow` 625 to 872 s on the runs sampled. Each of the five passed every slow test,
the live one and the data grid. No slow test failed on its limit, `Stack.slow.test.ts`'s 75 s bound included. The
four other green runs in the same window (47057109275, 47057799443, 47058068574, 47058494358) left the slow job's
work out ("What the change is" said `run=false`).

The two workers stay. The slow job is still the longest part of the check, but it now comes within a minute or two
of `rest` (47057232567: 561 s against 460 s; 47059276873: 582 s against 560 s). On #705's run and 47058185944 the
fold set the run's length (904 and 1,007 s): step 16.
