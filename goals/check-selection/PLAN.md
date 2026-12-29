---
type: Plan
title: "check-selection, plan"
description: The steps of the check-selection goal in the decided order, what each returns and waits on, and where the two readings are written.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`. A lane
writes what it measured in `history/<date>-<lane>.md` and links it from its status cell.

The order is Benjamin's: the backstop, then the laws ahead of the heavy jobs, then the laws scoped, then the
shorter list, then the local commands. Sizes are job-minutes a day at the volume of 2026-12-05, from the exploration's
[report 02](../../explorations/check-selection/research/02-what-this-repository-runs-today.md).

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 0 | The "before" week, from ci-plan's census with the counts it lacks added: time by class, billed job-minutes and runs started for each merged pull request | the numbers every later step is compared with | ci-plan step 1 | done [numbers](history/2026-12-09-step-0-before-week-numbers.md) |
| 1 | The backstop: the nightly forced run of everything on `main`; a red night is `main` red with its issue; a stacked merge group plans against `main` | the safety every later skip rests on | ci-plan steps 2 and 3 | done [rehearsed](history/2026-12-09-step-1-nightly-backstop.md) |
| 2 | The laws in the plan's stage: the planning job runs the laws the change touches, the heavy jobs wait on it, the gates read the plan, and the plan is the pull request's marks | a superseded or refused push costs one runner | ci-plan step 3; step 1 | done [laws in plan](history/2026-12-10-step-2-laws-in-plan.md) |
| 3 | Laws by input and by file: every law task names its inputs, the both-ways comparison over history, per-file runs against `main`'s ledger | the first stage in about a minute; documents in under 3 | nothing for the inputs and the by-file runs (3a to 3c); step 2 for the stage they run in | done [3c](history/2026-12-09-step-3c-laws-by-file.md) |
| 4 | The run-everything list: a manifest as its own workspace on the union graph, `bun.lock` by workspace, the plan's rule files only, `decisions/` and `.agents/` markdown as documents, each after `check replay` reads 0 | about one run in four no longer runs everything | ci-plan step 3 | done [live runs](history/2026-12-17-step-4-live-verification.md) |
| 5 | The local commands: `check:changed` and the pre-push hook run the first stage; the documents say so | a push in a minute or two | step 3 | done [timings](history/2026-12-15-step-5-timings.md) |
| 6 | The "after" reading against the targets, over at least 20 answered runs of each class, and the closing note | the goal's proof | steps 1 to 5 | done [verdict](history/2026-12-29-the-verdict.md) |

## Blocker

Steps 1, 2 and 4 wait on [ci-plan](../ci-plan/PLAN.md), which owns CI's layout: its forced run at the merge group
(step 2) and its plan job in `ci.yml` (step 3b) come first, and this goal builds neither
([decision](../../explorations/check-selection/decisions/2026-12-05-check-selection-builds-on-ci-plan.md)). Its
census (step 1) and its plan table with `bun run beep ci plan` (step 3a) are in `main`.

Step 3 is in two parts. Its laws (each law naming its inputs, the both-ways comparison and the by-file runs, 3a to
3c) wait on nothing and are built on today's layout, which is why step 3 is `doing` while step 2 is `todo`. Its
returns, the first stage in about a minute and documents in under 3, wait on step 2, which puts those laws in the
plan's stage.

## Open, to settle in the step that meets it

Each is named in the decision that raised it; one that turns out to be a product or architecture choice is asked of
Benjamin by dialog.

- Step 1: what the nightly run does about a failure that selection did not cause.
- Step 2: how long the first job may take, and how a gate reads a run whose second stage never started.
- Step 3: which of the fifteen laws that name no inputs can be given some.
- Step 4: how the lockfile's diff is read by workspace, and which files are the plan's rules.

## Before and after

Written by steps 0 and 6.

### Before: 2026-12-01 to 2026-12-08

Read on 2026-12-09 with `bun run beep ci census-pulls --since 2026-12-01T00:00:00Z --until 2026-12-08T00:00:00Z`
([method](history/2026-12-05-step-0-before-week.md),
[the tables as printed](history/2026-12-09-step-0-before-week-numbers.md)): 3,609 completed runs of `ci.yml`,
946 pull requests merged.

From a push to both required gates, first attempts of `pull_request` runs that were answered (not cancelled, both
gates success or failure):

| Class | Runs | Answered | Median | p90 | Target |
| --- | --- | --- | --- | --- | --- |
| code | 2,042 | 1,184 | 14 min 19 s | 30 min 20 s | median 10 min, p90 20 min |
| documents | 232 | 197 | 7 min 37 s | 18 min 11 s | 3 min |
| unread (file list not whole) | 5 | 0 | none | none | none |

For each merged pull request, every run of the window over the 946 merged:

| Count | Before | Target |
| --- | --- | --- |
| Billed job-minutes | 179.3 | 89.6 or fewer |
| of them in cancelled runs | 50.6 | none set |
| Runs started | 3.8 | none set |
| of them cancelled | 1.5 | none set |

### Local first stage (step 5)

Recorded from DankStation's check log on 2026-12-14 and 2026-12-15 ([timings](history/2026-12-15-step-5-timings.md)) against the pre-step-5 baseline ([step 5 note](history/2026-12-09-step-5-local-first-stage.md)):

| Command | Before step 5 | After step 5 (median, range) |
| --- | --- | --- |
| `bun run check:changed` (documents) | `13 min 49 s` overall median (`11 min 37 s` to `23 min 49 s`) | `41 s` (`19 s` to `1 min 5 s`, 12 runs) |
| `bun run check:changed` (code) | `13 min 49 s` overall median; `1 h 14 min 59 s` cold CLI run | `7 min 42 s` (`3 min 27 s` to `8 min 29 s`, 5 runs; `3 min 27 s` warm) |
| pre-push hook (documents) | `1 h 25 min 47 s` | `1 min 12 s` (`58 s` to `3 min 31 s`, 8 runs; `58 s`–`1 min 16 s` warm) |
| pre-push hook (code) | `1 h 25 min 47 s` | `6 min 52 s` (`4 min 51 s` to `8 min 2 s`, 4 runs; `4 min 51 s` uncontended) |

### After: 27 to 29 December

Read on 2026-12-29 with `bun run beep ci census-pulls` from the last change to each class
([verdict](history/2026-12-29-the-verdict.md)), measured as in the "before" week:

| Class | Answered | Median | p90 | Before | Target |
| --- | --- | --- | --- | --- | --- |
| code | 27 | 6 min 41 s | 11 min 42 s | 14 min 19 s, p90 30 min 20 s | median 10 min, p90 20 min |
| documents | 24 | 2 min 26 s | 5 min 9 s | 7 min 37 s, p90 18 min 11 s | 3 min |

| Count for each merged pull request | Before | After | Target |
| --- | --- | --- | --- |
| Billed job-minutes | 179.3 | 178.8 | 89.6 or fewer |
| of them in cancelled runs | 50.6 | 2.1 | none set |
| Runs started | 3.8 | 3.2 | none set |
| of them cancelled | 1.5 | 0.1 | none set |

The speed targets are met and decide the goal. The cost target is missed, and the verdict gives the reasons, as the
[December 24 decision](../../explorations/check-selection/decisions/2026-12-24-report-the-missed-cost-target-and-judge-the-week-by-speed.md)
asks. The [December 16–24 recount](history/2026-12-24-step-6-before-ci-changes.md) predates #2348 and is not counted.

Step 4 closed on `2026-12-17` after observing organic single-workspace `package.json` pull requests (`#1974`, `#1901`, `#1881`, `#2112`; [live runs](history/2026-12-17-step-4-live-verification.md)), while [step 6 was scheduled to share the clean post-Dec-15 week](../../explorations/check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict.md) (`2026-12-16`–`2026-12-23`) with [ci-plan](../ci-plan/PLAN.md) step 5 and [check-relevance](../check-relevance/PLAN.md) step 6.

## Closing note

Closed on 2026-12-29.

- **What changed.** A change runs the laws it touches first and starts only the jobs it reaches, and a nightly run of
  everything on `main` backs every skip. A code change is certain in a median of 6 min 41 s, from 14 min 19 s, and a documents change in
  2 min 26 s, from 7 min 37 s.
- **What was learned.** Selection made changes certain sooner and did not make them cheaper. Cancelled runs fell from 50.6 to
  2.1 billed minutes per merge, and the work that ran to its end grew by about as much. About two fifths of the billed time is now
  rounding and setup.
- **What goes on elsewhere.** [check-relevance](../check-relevance/SPEC.md) reads how much of the cost a change did not need, and
  [five-minute-jobs](../five-minute-jobs/SPEC.md) holds each job to 300 seconds.
- **What would open it again.** A reading over at least 20 answered runs in which code misses a median of 10 minutes or a p90 of
  20, or documents miss a median of 3 minutes; or a night that finds a check a change should have run.
