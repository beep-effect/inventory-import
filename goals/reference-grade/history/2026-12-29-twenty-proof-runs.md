---
type: History
title: "Twenty full proof runs passed, started back to back"
description: "The 20 runs of December 29, their commits and seeds, and the model and proof changes that reached main after them."
---

# Twenty full proof runs passed, started back to back

The [SPEC](../SPEC.md#acceptance) asks for seven full proof runs, started back to back, that all pass. On December 29
twenty did. This page fills SLOT 1 of the [December 24 page](2026-12-24-step-15-review-inputs.md#slots-to-fill-before-the-review-starts),
under [the rule that replaced the nights](2026-12-29-proof-runs-are-counted-not-nights.md).

## The runs

I read each one with `gh run view`. All are `proofs-nightly.yml`, dispatched on `main`, with the conclusion `success`
on attempt 1 and 28 jobs. No other run of the workflow lies between them. Each took the next number for its walks,
1 to 20, so no two walked the same seed. The number is the seed, read in the log of each run's walks job.

| Seed | Run | Commit | Created (UTC) |
| ---: | --- | --- | --- |
| 1 | [52520865911](https://github.com/beep-effect/inventory-import/actions/runs/52520865911) | `f043fb528a` | 12:29:58 |
| 2 | [52520869758](https://github.com/beep-effect/inventory-import/actions/runs/52520869758) | `f043fb528a` | 12:30:00 |
| 3 | [52522665801](https://github.com/beep-effect/inventory-import/actions/runs/52522665801) | `8f227c21cc` | 12:40:39 |
| 4 | [52522670891](https://github.com/beep-effect/inventory-import/actions/runs/52522670891) | `8f227c21cc` | 12:40:41 |
| 5 | [52525660727](https://github.com/beep-effect/inventory-import/actions/runs/52525660727) | `d439be0144` | 12:58:45 |
| 6 | [52525664379](https://github.com/beep-effect/inventory-import/actions/runs/52525664379) | `d439be0144` | 12:58:46 |
| 7 | [52526739676](https://github.com/beep-effect/inventory-import/actions/runs/52526739676) | `5e8f4171d5` | 13:05:00 |
| 8 | [52527469044](https://github.com/beep-effect/inventory-import/actions/runs/52527469044) | `5e8f4171d5` | 13:09:13 |
| 9 | [52528849049](https://github.com/beep-effect/inventory-import/actions/runs/52528849049) | `a8f2dddacb` | 13:17:10 |
| 10 | [52528897022](https://github.com/beep-effect/inventory-import/actions/runs/52528897022) | `a8f2dddacb` | 13:17:26 |
| 11 | [52529882829](https://github.com/beep-effect/inventory-import/actions/runs/52529882829) | `a8f2dddacb` | 13:23:11 |
| 12 | [52531186567](https://github.com/beep-effect/inventory-import/actions/runs/52531186567) | `c9dbd80898` | 13:30:45 |
| 13 | [52532052580](https://github.com/beep-effect/inventory-import/actions/runs/52532052580) | `fcba7dd47e` | 13:35:42 |
| 14 | [52532393453](https://github.com/beep-effect/inventory-import/actions/runs/52532393453) | `01b0cdfb1d` | 13:37:40 |
| 15 | [52533832828](https://github.com/beep-effect/inventory-import/actions/runs/52533832828) | `01b0cdfb1d` | 13:45:57 |
| 16 | [52534922593](https://github.com/beep-effect/inventory-import/actions/runs/52534922593) | `01b0cdfb1d` | 13:52:16 |
| 17 | [52534928945](https://github.com/beep-effect/inventory-import/actions/runs/52534928945) | `01b0cdfb1d` | 13:52:19 |
| 18 | [52536215096](https://github.com/beep-effect/inventory-import/actions/runs/52536215096) | `536f4d85af` | 13:59:46 |
| 19 | [52536663163](https://github.com/beep-effect/inventory-import/actions/runs/52536663163) | `5edfebe6f0` | 14:02:07 |
| 20 | [52537899437](https://github.com/beep-effect/inventory-import/actions/runs/52537899437) | `76b526e620` | 14:08:59 |

The workflow runs one night at a time, so a run created while another was going waited for it. The longest pause between
two runs was about nine minutes. The last ended at 14:15:57.

I read the job list of three of them (52520865911, 52533832828 and 52537899437). Every job of the full night
succeeded. The four skipped jobs belong to the workflow's other choices.

The day's [scheduled run](https://github.com/beep-effect/inventory-import/actions/runs/52565939981) also passed on its first attempt, at `1b937fc821`.

## What reached `main` after the commits they ran on

Read at `681825b0c2`, over the domain and contract packages, `packages/review`, `packages/foundation/modeling`,
`packages/patches`, `vendor/` and the two proof workflows. Other paths were not compared, except the root's
`package.json` and `bun.lock`.

**During the twenty.** [#2523](https://github.com/beep-effect/inventory-import/pull/2523) added the Comparison contracts to
`packages/catalog/domain` at `01b0cdfb1d`. Runs 14 to 20 hold them. [#2530](https://github.com/beep-effect/inventory-import/pull/2530),
at `536f4d85af`, changed the sign-in features in `packages/access/contract`. Runs 18 to 20 hold that.

**After run 20, and held by the scheduled run.** [#2541](https://github.com/beep-effect/inventory-import/pull/2541) changed how long a stalled
checkout is given. [#2537](https://github.com/beep-effect/inventory-import/pull/2537) changed three test files of `packages/access/domain`.
[#2550](https://github.com/beep-effect/inventory-import/pull/2550) changed one file of `packages/access/contract`.

**After every run, so proved by none of them:**

| Pull request | What it changed |
| --- | --- |
| [#2554](https://github.com/beep-effect/inventory-import/pull/2554) (`95d7f278c9`) | The access model became the only writer of people. It touches 33 files of `packages/access/domain`, among them `Access.model.ts`, the People handler and the last-admin and member rules. `mutants/mutants.json` went from 108 planted changes to 93 and from 11 stories to 12. It also touches four files of `packages/access/contract` |
| [#2552](https://github.com/beep-effect/inventory-import/pull/2552) (`c91d44f296`) | New Delivery values in `packages/catalog/domain` and upload attempts in `packages/catalog/contract`, with their property tests |
| [#2547](https://github.com/beep-effect/inventory-import/pull/2547) (`c65ab33d43`) | The relay and apply-outcome rules of the Comparison copy in `packages/catalog/domain`. It also added the PostgreSQL driver to the workspace |

No other `mutants.json` changed. The catalog domain still has 351. `packages/review`, the patches and `vendor/alchemy`
did not change.

#2554 is the one that changes a model and its mutants. The twenty runs say nothing about the access model as it is now.
The session that closes the goal judges whether to run the proofs again, on the commit it pins. The five goals the
review waits for will add to this list.

No run was started for this page.
