---
type: Plan
title: "check-selection, plan"
description: The steps of the check-selection goal in the decided order, what each returns and waits on, and where the two measured weeks are written.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`, `dropped`. A lane
writes what it measured in `history/<date>-<lane>.md` and links it from its status cell.

The order is Benjamin's: prove once, then start small, then scope the laws, then shorten the list, then the local
commands. Sizes are job-minutes a day at the volume of 2026-12-05, from the exploration's
[report 02](../../explorations/check-selection/research/02-what-this-repository-runs-today.md).

| # | Step | Returns | Waits on | Status |
| --- | --- | --- | --- | --- |
| 0 | The "before" week: time to both gates by class, billed job-minutes and runs started for each merged pull request, as one command that counts them from GitHub | the numbers every later step is compared with | check-footprint's second baseline | todo |
| 1 | Proof once: the merge group asks the selector against `main` and writes the cache; the push to `main` stops forcing and replays; the nightly forced run on `main`; a red night is `main` red with its issue | about 10,800 | step 0; check-footprint's open pull requests on `ci.yml` merged | todo |
| 2 | The two-stage start: the plan's schema and `beep check plan`, the first job, planned jobs only, gates that read the plan, the plan as the pull request's marks | up to about 23,900, and the wait for a runner | step 1 | todo |
| 3 | Laws by input and by file: every law task names its inputs, the both-ways comparison over history, per-file runs against `main`'s ledger | the first job in about a minute; documents in under 3 | step 2 | todo |
| 4 | The run-everything list: a manifest as its own workspace on the union graph, `bun.lock` by workspace, the classifier's rule files only, `decisions/` and `.agents/` markdown as documents, each after `check replay` reads 0 | about one run in four no longer runs everything | step 2 | todo |
| 5 | The local commands: `check:changed` and the pre-push hook run the first job; the documents say so | a push in a minute or two | step 3 | todo |
| 6 | The "after" week against the targets, and the closing note | the goal's proof | steps 1 to 5 | todo |

## Blocker

Not started. Step 1 waits for check-footprint's open pull requests on `.github/workflows/ci.yml` and
`Ci.command.ts` to merge, and step 0 for its second baseline.

## Open, to settle in the step that meets it

Each is named in the decision that raised it; one that turns out to be a product or architecture choice is asked of
Benjamin by dialog.

- Step 1: what the nightly run does about a failure that selection did not cause.
- Step 2: how long the first job may take, and how a gate reads a run whose second stage never started.
- Step 3: which of the fifteen laws that name no inputs can be given some.
- Step 4: how the lockfile's diff is read by workspace, and which files of `Check/` are rules.

## Before and after

Written by steps 0 and 6.
