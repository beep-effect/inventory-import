---
type: Plan
title: "check-relevance, plan"
description: The steps of the check-relevance goal in the decided order, what each returns and waits on, and where the two measured weeks are written.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`. A lane
writes what it measured in `history/<date>-<lane>.md` and links it from its status cell.

The report comes first, by Benjamin's choice: it records the reading every later step is compared with.

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 0 | The report: the schema of a pull request's relevance, then `bun run beep ci relevance` over a window of merged pull requests (jobs by ci-plan's plan, tasks by turbo's kept times, the whole-tree column), and the "before" week | the number, and the causes ranked | nothing | done [before baseline](history/2026-12-15-step-0-before-baseline.md) |
| 1 | The local record gains the changed paths, and the report prints local runs | the local half of the number | nothing | done [local week](history/2026-12-15-step-1-local-week.md) |
| 2 | Root settings by task kind: every tracked root file outside a workspace is in a table with the task kinds it reaches or on the run-everything list by name, replayed first | a settings change such as #1438 runs its own kind of task | step 0's week; check-selection step 4, which changes the same list | done [root settings](history/2026-12-15-step-2-root-settings.md) |
| 3 | Tasks by declared inputs in the plan: each task kind's inputs declared, and the plan allocating inside a partition by them, replayed first | a change to one package's tests runs no build or proof it does not reach | ci-plan step 3b; step 2; check-selection step 1 before the merge group skips by task | done [task inputs](history/2026-12-15-step-3-task-inputs.md) |
| 4 | The preview and the Fallow audit allocated by the plan | a documents-only pull request starts one runner | ci-plan step 3b | done [live proof](history/2026-12-15-step-4-live-proof.md) |
| 5 | The weekly report in the nightly workflow, and its issue | the line kept | step 0 | done [weekly report](history/2026-12-15-step-5-weekly-report.md) |
| 6 | The "after" reading against the line, over at least 20 merged pull requests, and the closing note | the goal's proof | steps 2 to 5; check-selection steps 1, 2 and 5 | doing [before the cuts](history/2026-12-30-running-less-that-a-change-cannot-fail.md) |

## Blocker

None for steps 0 and 1. Steps 3 and 4 change workflows and wait on [ci-plan](../ci-plan/PLAN.md)'s plan job in
`ci.yml` (its step 3b). The "after" reading cannot meet the documents line until check-selection's merge group
selects (its step 1) and its plan stage runs the laws a change touches (its step 2).

## Open, to settle in the step that meets it

One that turns out to be a product or architecture choice is asked of Benjamin by dialog.

- Step 0: how a job's billed minutes are shared among its tasks, and how a forced run, a task whose inputs are too
  wide and a result nobody wrote to the cache are told apart from turbo's kept times.
- Step 0: whether a run cancelled by a newer push counts in a pull request's minutes, as the census counts it.
- Step 3: which task kinds can name their inputs from `turbo.json` as it stands, and which need a narrower list.
- Step 4: how a job of `ci.yml` starts a job of `deploy.yml` or `fallow.yml` without a new workflow file, and what
  becomes of the preview's removal when a pull request closes.

## Before and after

### Before: 2026-12-02, 2026-12-06, and 2026-12-09

Per Benjamin's decision of 2026-12-09
([three whole days](../../explorations/check-selection/decisions/2026-12-09-the-before-reading-is-three-whole-days.md)),
read on 2026-12-15 with `bun run beep ci relevance` ([step 0 baseline](history/2026-12-15-step-0-before-baseline.md)):
`205` merged pull requests (`62` documents, `143` code), `54,611` billed minutes (`9,336` in cancelled runs; `398` in the planning job), `2,560.9` minutes in whole-tree laws, and `23,450.4` irrelevant minutes (`42.9%` against the `10%` line).

| Measure | Before (3-day combined) | Target |
| --- | --- | --- |
| Share irrelevant | `42.9%` (`23,450.4` / `54,611` min) | `<= 10%` |
| Cause 1: `a job the change did not reach` | `9,501.0` min (`40.5%` of irrelevant) | — |
| Cause 2: `no cache result` | `9,001.9` min (`38.4%` of irrelevant) | — |
| Cause 3: `a forced run` | `3,968.0` min (`16.9%` of irrelevant) | — |
| Cause 4: `task inputs wider than the change` | `979.5` min (`4.2%` of irrelevant) | — |
| Documents-only (`62` PRs), median | `152` billed min | `<= 5` billed min |
| Documents-only (`62` PRs), `p90` | `234` billed min | — |

The "after" reading is written here by step 6: the merged pull requests already recorded, and at least 20 merged after
the last change ([decision](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md)).

Benjamin's 2026-12-15 decisions gave step 6 a measured week, which the December 29 decision replaces. By them, [step 6 shared the clean post-Dec-15 week](../../explorations/check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict.md) (`2026-12-16`–`2026-12-23`, matching Wed/Sun/Wed days `2026-12-16`, `2026-12-20`, and `2026-12-23` against step 0), [SPEC Box 5 waits for an organic `.oxlintrc.json`-only PR through `~2026-12-22`](../../explorations/check-selection/decisions/2026-12-15-wait-for-organic-single-file-prs-until-step-6.md) (draft-PR fallback at step 6; the criterion is met), [`.github/workflows/ci.yml` (`rehearse_relevance`)](../../explorations/check-selection/decisions/2026-12-15-leave-rehearse-relevance-coupled-during-measurement-week.md) and [`Relevance.rules.ts` unmapped-job notes](../../explorations/check-selection/decisions/2026-12-15-defer-local-line-and-unmapped-notes-until-step-6.md) stayed untouched during the window, and no local-run waste line is set until after step 6's reading.

The [December 21 lint-settings run](history/2026-12-21-lint-settings-run.md) ran both saved-caller suites and
checked both domains. The [December 24 repeat](history/2026-12-24-lint-only-proof.md) skipped both suites and
selected zero domains. That satisfies the lint-only criterion.

The [December 16–23 readings](history/2026-12-24-relevance-readings.md) missed both targets at 17.0% irrelevant
against 10% and 35 median billed minutes for documents-only changes against 5. Step 6 still needs at least 20 pull requests merged
after the cache and selection fixes landed on main.
