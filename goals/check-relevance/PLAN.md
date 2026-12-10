---
type: Plan
title: "check-relevance, plan"
description: The steps of the check-relevance goal in the decided order, what each returns and waits on, and where the two measured weeks are written.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`. A lane
writes what it measured in `history/<date>-<lane>.md` and links it from its status cell.

The report comes first, by Benjamin's choice: it records the week every later step is compared with.

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 0 | The report: the schema of a pull request's relevance, then `bun run beep ci relevance` over a window of merged pull requests (jobs by ci-plan's plan, tasks by turbo's kept times, the whole-tree column), and the "before" week | the number, and the causes ranked | nothing | doing [history](history/2026-12-09-step-0-report.md) |
| 1 | The local record gains the changed paths, and the report prints local runs | the local half of the number | nothing | doing [history](history/2026-12-09-step-1-local-runs.md) |
| 2 | Root settings by task kind: every tracked root file outside a workspace is in a table with the task kinds it reaches or on the run-everything list by name, replayed first | a settings change such as #1438 runs its own kind of task | step 0's week; check-selection step 4, which changes the same list | todo |
| 3 | Tasks by declared inputs in the plan: each task kind's inputs declared, and the plan allocating inside a partition by them, replayed first | a change to one package's tests runs no build or proof it does not reach | ci-plan step 3b; step 2; check-selection step 1 before the merge group skips by task | todo |
| 4 | The preview and the Fallow audit allocated by the plan | a documents-only pull request starts one runner | ci-plan step 3b | doing [history](history/2026-12-09-step-4-plan-allocates-preview-and-fallow.md) |
| 5 | The weekly report in the nightly workflow, and its issue | the line kept | step 0 | todo |
| 6 | The "after" week against the line, and the closing note | the goal's proof | steps 2 to 5; check-selection steps 1, 2 and 5 | todo |

## Blocker

None for steps 0 and 1. Steps 3 and 4 change workflows and wait on [ci-plan](../ci-plan/PLAN.md)'s plan job in
`ci.yml` (its step 3b). The "after" week cannot meet the documents line until check-selection's merge group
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

Written by steps 0 and 6.
