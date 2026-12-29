---
type: History
title: "The verdict of ci-plan"
description: "Over at least 20 answered runs of each event since the plan last changed, with main green, both required names were answered within 704 seconds at p95 against a limit of 900."
---

# The verdict of ci-plan

`bun run beep ci census --since 2026-12-29T11:59:32Z`, taken at 15:01:10 UTC on 29 December. The window starts when
#2518 landed, the last change of the plan's table. It holds 75 completed runs, first attempts only. None of the 20
pushes to `main` failed.

From a run being made to a required name's answer, in seconds:

| Event | Required name | Answered | p50 | p95 | Limit |
| --- | --- | ---: | ---: | ---: | ---: |
| pull_request | Check, test and build | 29 | 367 | 704 | 900 |
| pull_request | Proofs and search of the model | 29 | 308 | 508 | 900 |
| merge_group | Check, test and build | 25 | 334 | 664 | 900 |
| merge_group | Proofs and search of the model | 25 | 256 | 520 | 900 |
| push | Check, test and build | 20 | 309 | 602 | 900 |
| push | Proofs and search of the model | 20 | 128 | 296 | 900 |

Two of the merge groups were cancelled. Their required names still answered, so the census counts them. Without them
there are 23.

The [reading from 27 December](2026-12-29-the-required-names-over-recorded-runs.md) says the same over more runs: 498,
555 and 602 seconds at p95 for the slower name.

Every number is under the limit, so the question of overflow runners is not asked.

## Against the week before

| Event | Slower name's p95, 28 November to 5 December | Now |
| --- | ---: | ---: |
| pull_request | 2,201 | 704 |
| merge_group | 2,244 | 664 |
| push | 5,353 | 602 |

The two are not the same measurement. `main` failed 10% of its pushes in that week, far more runs waited for a runner at
once, and the runners were of another kind until 18 December.

## What it does not show

The window is three hours of one day. It says nothing of a burst as large as those of early December, when most of the
time was the wait for a runner.
