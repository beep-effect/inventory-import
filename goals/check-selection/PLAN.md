---
type: Plan
title: "check-selection, plan"
description: The steps of the check-selection goal in the decided order, what each returns and waits on, and where the two measured weeks are written.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`. A lane
writes what it measured in `history/<date>-<lane>.md` and links it from its status cell.

The order is Benjamin's: the backstop, then the laws ahead of the heavy jobs, then the laws scoped, then the
shorter list, then the local commands. Sizes are job-minutes a day at the volume of 2026-12-05, from the exploration's
[report 02](../../explorations/check-selection/research/02-what-this-repository-runs-today.md).

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 0 | The "before" week, from ci-plan's census with the counts it lacks added: time by class, billed job-minutes and runs started for each merged pull request | the numbers every later step is compared with | ci-plan step 1 | doing [method](history/2026-12-05-step-0-before-week.md) |
| 1 | The backstop: the nightly forced run of everything on `main`; a red night is `main` red with its issue; a stacked merge group plans against `main` | the safety every later skip rests on | ci-plan steps 2 and 3 | todo |
| 2 | The laws in the plan's stage: the planning job runs the laws the change touches, the heavy jobs wait on it, the gates read the plan, and the plan is the pull request's marks | a superseded or refused push costs one runner | ci-plan step 3; step 1 | todo |
| 3 | Laws by input and by file: every law task names its inputs, the both-ways comparison over history, per-file runs against `main`'s ledger | the first stage in about a minute; documents in under 3 | step 2 | doing [3a](history/2026-12-06-step-3a-law-inputs.md) |
| 4 | The run-everything list: a manifest as its own workspace on the union graph, `bun.lock` by workspace, the plan's rule files only, `decisions/` and `.agents/` markdown as documents, each after `check replay` reads 0 | about one run in four no longer runs everything | ci-plan step 3 | todo |
| 5 | The local commands: `check:changed` and the pre-push hook run the first stage; the documents say so | a push in a minute or two | step 3 | todo |
| 6 | The "after" week against the targets, and the closing note | the goal's proof | steps 1 to 5 | todo |

## Blocker

Not started. [ci-plan](../ci-plan/PLAN.md) owns CI's layout: its census (step 1), the forced run at the merge
group (step 2) and the plan job (step 3) come first, and this goal builds none of them
([decision](../../explorations/check-selection/decisions/2026-12-05-check-selection-builds-on-ci-plan.md)).
check-footprint's open pull requests on `.github/workflows/ci.yml` and `Ci.command.ts` merge before either.

## Open, to settle in the step that meets it

Each is named in the decision that raised it; one that turns out to be a product or architecture choice is asked of
Benjamin by dialog.

- Step 1: what the nightly run does about a failure that selection did not cause.
- Step 2: how long the first job may take, and how a gate reads a run whose second stage never started.
- Step 3: which of the fifteen laws that name no inputs can be given some.
- Step 4: how the lockfile's diff is read by workspace, and which files are the plan's rules.

## Before and after

Written by steps 0 and 6.
