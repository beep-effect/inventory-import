---
type: Research
title: "What twenty merged pull requests ran, and what each change could fail"
description: "For check-relevance: the jobs each of the last 20 merged pull requests ran on 2026-12-09 beside the files it changed, three merge groups job by job, the workstation's check record from 2026-12-04, and which of the waste check-selection and ci-plan already hold."
---

# What twenty merged pull requests ran

Read on 2026-12-09 at `origin/main` `13d4f9541`. Benjamin asked that day which checks ran that a change's
surface did not need, in CI and locally.

## How it was read

- **Pull requests**: the 20 most recently updated merged pull requests (#1388, #1413 to #1439, all merged on
  2026-12-09), in one GraphQL query: each one's changed paths and, for its head commit, every check run with its
  start and end. A job's time is its end less its start; where a job ran twice on the head the longer is taken.
  Billed minutes are each job's time rounded up to a whole minute. The hold check and the preview's removal are
  left out.
- **A change's class** is read from its paths here, not from `bun run beep check profile`: "documents" when every
  path ends `.md` or is under `goals/`, `explorations/`, `decisions/` or `docs/`; "the CLI" when every
  other path is under `packages/tooling/`; otherwise the first two places it touched.
- **Merge groups**: the latest 40 completed `merge_group` runs of `ci.yml`, and the jobs of three of them.
- **The workstation**: `~/.cache/beep/check-records/DankStation.ndjson`, which
  `bun run beep check history` reads: 654 runs from 2026-12-04 to 2026-12-09.

Not read: any job's log, so a job that ended in under a minute is not told apart as "asked the profile and
stopped" or "replayed every task". Not read: the push to `main` after each merge.

## The pull request's own run

Minutes are job time. "Under a minute" counts the jobs of the row that took a runner and ended within 60 seconds.

| Pull request | Change | Files | Jobs | Billed min | Root laws | Documentation laws | Search of the model | Under a minute |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| #1388 | packages/infra/src, packages/tooling/tool | 17 | 15 | 62 | 14.1 | 6.4 | 0.6 | 7 |
| #1413 | documents | 5 | 15 | 24 | 7.3 | 2.4 | 0.5 | 13 |
| #1415 | documents | 4 | 15 | 23 | 6.5 | 2.2 | 0.8 | 13 |
| #1416 | the CLI | 39 | 15 | 87 | 12.2 | 4.4 | 16.3 | 3 |
| #1417 | .claude/settings.json, .claude/skills/explorer | 75 | 15 | 71 | 19.4 | 6.2 | 12.4 | 6 |
| #1420 | .oxlintrc.json, .oxlintrc.web.jsonc | 26 | 15 | 93 | 10.3 | 2.4 | 12.6 | 0 |
| #1421 | the CLI | 11 | 15 | 54 | 13.9 | 6.8 | 0.5 | 9 |
| #1423 | .syncpackrc.json, apps/inventory/src | 21 | 15 | 112 | 20.9 | 6.7 | 12.2 | 0 |
| #1424 | the CLI | 11 | 15 | 78 | 13.7 | 7.1 | 12.4 | 4 |
| #1425 | documents | 3 | 15 | 23 | 7.6 | 1.8 | 0.5 | 13 |
| #1426 | documents | 1 | 15 | 23 | 7.7 | 1.7 | 0.6 | 13 |
| #1427 | documents | 3 | 15 | 26 | 9.2 | 2.3 | 0.5 | 13 |
| #1428 | documents | 1 | 15 | 25 | 8.8 | 2.3 | 0.6 | 13 |
| #1429 | documents | 6 | 15 | 21 | 4.5 | 2.3 | 0.7 | 13 |
| #1430 | the CLI | 2 | 15 | 59 | 21.2 | 4.4 | 1 | 9 |
| #1431 | .oxlintrc.json, .oxlintrc.web.jsonc | 9 | 15 | 95 | 14.1 | 2.1 | 12.9 | 0 |
| #1434 | documents | 2 | 15 | 21 | 5.6 | 2 | 0.6 | 13 |
| #1436 | documents | 1 | 15 | 21 | 4.1 | 2.9 | 0.5 | 13 |
| #1438 | .oxlintrc.json | 2 | 15 | 46 | 3.8 | 2.6 | 12.5 | 7 |
| #1439 | the CLI | 3 | 15 | 54 | 16.5 | 5.4 | 0.7 | 9 |

Nine of the 20 changed documents only. Each started 15 runners (thirteen of `ci.yml`, the preview and the Fallow
audit) and was billed 21 to 26 minutes. Thirteen of the 15 ended within a minute; the two that worked were the root
laws (4.1 to 9.2 minutes) and the documentation laws (1.7 to 2.9).

Three changes ran work their paths do not reach:

- **#1438** changed `.oxlintrc.json` and one document. The search of the model ran 12.5 minutes, the two
  reviewers 5.7, the package checks 6.3. A root file outside every workspace is a path the profile does not know,
  and an unknown path runs every job (`CheckProfile.schema.ts`, "an unknown path").
- **#1416** changed 39 files of the CLI. The search of the model ran 16.3 minutes, the mutants 5.2, the two
  reviewers 4.5, the slow tests 3.3, the catalog's screens 2.3.
- **#1424** changed eight files of the CLI and three documents: the search 12.4 minutes, the mutants 5.6, the two
  reviewers 5.2.

## The merge group

No step of a merge group asks what the group changes: every job runs, forced (`ci.yml`, the comment on
`merge_group`). The latest 26 groups that passed took 14.6 to 23.3 minutes each from start to end.

| Group of | Change | Billed min | Longest jobs |
| --- | --- | --- | --- |
| #1436 | one line of one document | 79 | root laws 18.4, package checks 12.3 and 10.0, slow tests 7.2 and 4.6, two reviewers 5.5 |
| #1428 | one document | 73 | root laws 15.0, package checks 11.8 and 9.8, slow tests 6.6 and 6.6, two reviewers 5.8 |
| #1439 | three files of the CLI | 91 | search 13.8, root laws 13.6, package checks 12.0 and 8.8, slow tests 8.5 and 6.8 |

A documents-only change therefore cost about 21 to 26 billed minutes on its pull request and 73 to 79 in the
queue: about 95 to 105 in all, of which the documentation laws and the root laws that read documents are what it
could fail.

## The workstation

Of the 654 recorded runs, those with no baseline label:

| Run | Count | Passed | Median | CPU in all |
| --- | --- | --- | --- | --- |
| `check:changed` | 84 | 27 | 5 min 13 s | 42 h |
| `bun run check` (a tier) | 48 | 21 | 4 min 19 s | 21 h |
| A push's check (the hook or `ci preflight`) | 37 | 7 | none: most stopped at once | 14 h |

`check:changed` runs every law on every change (its own description). The record holds a run's commit and not the
paths it covered, so which of the 84 runs were for documents cannot be read from it.

A push's record holds its base and head, so its change can be read from git. Three were documents only:

| Pushed | Branch | Files | Tasks | Replayed | Time | Ended |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-12-05 | `explorations/change-taxonomy` | 10 | 686 | 0 | 13 min 25 s | passed |
| 2026-12-06 | `docs/console-api-credits` | 2 | 434 | 315 | 9 min 8 s | passed |
| 2026-12-05 | `chore/shadcn-composition-trait` | 6 | 656 | 147 | 62 min 45 s | stopped |

The baseline window of 2026-12-09 timed one code change ten times through `check:changed`: 204 tasks, 16 or 17
replayed, a median of 4 min 34 s.

## Whose each part is

| Waste | Size on these 20 | Held by |
| --- | --- | --- |
| The merge group runs every job, forced, whatever changed | 73 to 91 billed minutes a merge | check-selection, objective 1 and step 1; ci-plan step 3b |
| Eleven jobs of `ci.yml` take a runner to find no work | about 11 billed minutes a documents-only pull request | ci-plan step 3b (the plan job); check-selection step 2 |
| The root laws run whole on every change | 4 to 21 minutes a run | check-selection step 3 (3a and 3b merged) |
| A change to the CLI runs every job | #1416, #1424 | check-selection step 4, in part: the classifier's files that are not rules |
| `check:changed` and the hook run every law, and the hook every selected check | the tables above | check-selection step 5 |
| The preview and the Fallow audit take a runner on every pull request | 2 billed minutes a pull request | nobody: they are workflows beside `ci.yml` |
| A root settings file runs every job | #1438: 46 billed minutes for a lint setting | nobody: check-selection leaves selection inside a job for later |
| No standing number for work a change could not fail | this report, by hand | nobody |

The last three rows are the goal [check-relevance](../../../goals/check-relevance/SPEC.md).

## What "irrelevant" means for a task

Inside a job, turbo already replays a task whose inputs did not change, so a task the change does not reach costs
time in three cases: the run is forced (every merge group), the task's inputs are wider than what it reads (its hash
changes on a file it never opens), or nobody wrote its result to the shared cache. The report of step 0 has to tell
these apart from the times turbo keeps with each run (`.turbo/runs/*.json`, kept as artifacts); how a job's
billed minutes are shared among its tasks is open in the goal's plan.

## How to count again

`bun run beep ci census-pulls` for the week's totals. For one pull request, `gh pr view <n> --json files` beside
`gh pr checks <n>`; for a merge group, the `merge_group` runs of `ci.yml` and each run's jobs.
