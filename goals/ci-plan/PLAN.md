---
type: Plan
title: "ci-plan, plan"
description: The steps and current status of ci-plan.
---

# Plan

The [specification](SPEC.md) gives acceptance. The [brief](../../explorations/ci-sharding/BRIEF.md) gives the sketch.
One pull request a step; steps 1 and 2 are the first slice and may land in either order.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The census: `bun run beep ci census` over a window of `ci.yml` runs, per event and per job, wait and work at p50 and p95, and the time to each required name's answer. The baseline of the week before step 2 is written here | nothing | done |
| 1b | The census is given a quota guard: it reads GitHub's remaining core quota before it starts and refuses, in words, a window whose calls (one listing a hundred runs, one of jobs a run) would take more than half of what is left; `--budget` overrides. The baseline week is run after it lands, in a quiet hour | 1 merged and `main` green | done |
| 2 | The forced run moves to the merge group: `ci.yml`'s token, mode, force and environment expressions; the `turbo-cache-write` environment admits `gh-readonly-queue/main/*` (through the API while the stack's deploy is held, [#1157](https://github.com/beep-effect/inventory-import/issues/1157), and in `packages/infra` so the two agree); the hook's fingerprint of `ci.yml`. One merged pull request is read for a forced group and a replayed push | nothing | done |
| 3a | The plan, without the workflow: `Partition` and `CiPlan` schemas, the table (each partition naming the rule of `CheckProfile.schema.ts` that says what reaches it, its weight and, where it runs alone, the reason), `bun run beep ci plan` printing the matrix for an event and a change, the derive-again check a job runs, and the law that holds the table to the workspace. `ci.yml` is not touched | 1, for the weights | done |
| 3b | The planned matrix in `ci.yml`: a plan job, the jobs allocated from its output, each deriving the plan again, short work packed by weight, the two aggregates passing a stated skip; the hook reading the table; the fingerprint | 2 and 3a, which change the same file and the table | done |
| 4 | The cuts: the root laws and the CLI with the catalog's domain, cut in the table by what turbo's kept times show, until no job's work passes 8 minutes at p95 | 3b | done [fourth cut](history/2026-12-10-cuts-4.md) |
| 5 | The verdict: a census after step 3 in which `main` was green, over at least 20 answered runs of each event. Over 15 minutes at p95, the overflow question goes to Benjamin | 3 | done [verdict](history/2026-12-29-the-verdict.md) |

## Baseline

The week before step 2 merged, 2026-11-28 21:34 UTC to 2026-12-05 21:34 UTC, read on 2026-12-09 with
`bun run beep ci census --since 2026-11-28T21:34:00Z --until 2026-12-05T21:34:00Z --budget 900`: the listing gave
4,285 completed runs of `ci.yml`; 31 of them are reruns and are left out, so the tables count 4,254 first attempts.
`main` was red in this window: 124 of 1,190 pushes to it failed (10%), and
635 were cancelled. Times in seconds, nearest rank.

| Event | Completed | Success | Failure | Cancelled |
| --- | --- | --- | --- | --- |
| pull_request | 2,699 | 1,218 | 543 | 938 |
| merge_group | 365 | 234 | 71 | 60 |
| push | 1,190 | 431 | 124 | 635 |

From a run being made to a required name's answer, which is what the specification's 15 minutes (900 s) at p95
is measured on:

| Event | Required name | Answered | No answer | p50 | p95 |
| --- | --- | --- | --- | --- | --- |
| pull_request | Check, test and build | 2,567 | 132 | 686 | 2,201 |
| pull_request | Proofs and search of the model | 2,568 | 131 | 561 | 2,087 |
| merge_group | Check, test and build | 336 | 29 | 797 | 2,244 |
| merge_group | Proofs and search of the model | 336 | 29 | 686 | 2,227 |
| push | Check, test and build | 592 | 598 | 953 | 5,353 |
| push | Proofs and search of the model | 592 | 598 | 872 | 5,292 |

The wait for a runner is most of the p95: on a pull request every job waited 13 to 17 minutes at p95 (694 to
1,065 s) against under 2.5 minutes at p50, and on a push 23 to 45 minutes. The jobs whose work passed the 8 minutes
(480 s) at p95, by event:

| Job | pull_request | merge_group | push |
| --- | --- | --- | --- |
| Slow tests and the data grid | 904 | 477 | 950 |
| The model against the review region, and a sample of its mutants | 859 | not run | 974 |
| The search of the model | 692 | 479 | 799 |
| The root laws | 579 | 575 | 785 |
| Check, test and build of the CLI and the catalog's domain | 554 | 504 | 593 |
| Check, test and build (all but the two longest) | 527 | 470 | 642 |
| The model against the review region | 452 | 635 | 451 |
| The app's slow tests, the second half | 264 | not run | 638 |

To read this table again: the census keeps each run's jobs under `~/.cache/beep/ci-census`, and it took four
budgeted censuses to fill that for this window (about 3,300 calls; a census without `--budget` is refused while
the reads not in the cache would take more than half of the quota left, which from an empty cache they do). From
an empty cache, run the command with `--budget 1200` once in each of four hours of quota, then once more: the last
prints the table. With the cache filled, one census with `--budget 900` prints it, since 745 runs are read again
every time.

One afternoon read job by job is in [report 01](../../explorations/ci-sharding/research/01-where-the-time-goes.md).

## Log

- 2026-12-05. Seeded from the brief. Benjamin: "It matches; graduate and start".
- 2026-12-05. Steps 1 and 2 started, a lane each off `main` (`ci-plan/census`, `ci-plan/merge-group-forces`).
- 2026-12-05. Step 1 merged as #1355 during the admin drain with its run red; #1359 mends `main`'s type check in the census files.
- 2026-12-05. Step 3 split in two so the table and its command can be built while step 2 changes `ci.yml`: 3a started in a lane (`ci-plan/plan-table`).
- 2026-12-05. A seven-day census run from the lane took the account's whole core quota (0 of 5,000 until 19:19 UTC), which every session's gate and watchers share. No census is run again until step 1b gives it a guard.
- 2026-12-05. Step 2's two account settings applied through the API, the stack's deploy being held (#1157), and
  read back at 21:25 UTC. Ruleset 28833065 "merge queue branches": active, include
  `refs/heads/gh-readonly-queue/**/*`, creation and update restricted, the one bypass GitHub Merge Queue's
  integration (262318). A first pattern, `gh-readonly-queue/**`, matched nothing (a trailing `**` does not cross a
  `/`) and a probe branch was created under it; it was deleted and the pattern corrected, live and in
  `packages/infra`. Under the corrected one a push of `gh-readonly-queue/main/probe-764a94aeb` was refused
  ("Cannot create ref due to creations being restricted"). Environment `turbo-cache-write` admits `main` (policy
  69316237) and `gh-readonly-queue/main/*` (69678254). Not yet seen: a merge group created since the ruleset went
  active; if the first one fails to be created, the ruleset is set to `disabled`. #1354 waits for a green `main`.
- 2026-12-05. #1354 merged at 21:34 UTC as 69818ec91, by bypass on Benjamin's word with the evening's merge-all
  (the orchestrator's record), with no merge group. Its own push to `main` is therefore one no group passed, which
  forces and writes as before. Step 2 stays `doing` until one pull request merged through the gate has been read
  for a forced, writing group and a replayed push.
- 2026-12-05. From the check-selection session: `ci census` fails on tbk-worker before any call, its `gh` (2.46)
  having no `--slurp`. Step 1b's pull request is to read pages without it or say the version it needs.
- 2026-12-06. `main` went green at bda63a045 (run 47604922766) and the queue was used again. Merge groups are
  created under ruleset 28833065 (first: run 47606822138). Every group was then cancelled in "The root laws" at
  the job's 15 minutes: a group forces since #1354, and the root laws uncached took 824 s on `main`'s push and
  longer in a group. #1393 gives the job 30 minutes as a stopgap; Benjamin chose that it lands by bypass once
  green, and the queue was emptied meanwhile. Step 4's cut of the root laws is brought forward.
- 2026-12-06. `Census.property.test.ts` ("generate only valid values") failed #1393's run once with "Property
  exhausted": a generator that discards most draws. Step 1b's pull request builds its values by construction.
- 2026-12-06. Step 1b merged at 05:29 UTC as 1287bbd55 (#1390), through a merge group that passed every job. The
  baseline week is still to run, in a quiet hour, with `--budget`.
- 2026-12-06. Step 2 read on #1390, from job durations (the turbo logs were not read). Its merge group, run
  47611530144, ran forced: the CLI with the catalog's domain 632 s, all but the two longest 720 s, the slow tests
  with the data grid 434 s, the root laws 832 s, which is 68 s under the limit of that hour. The queue's push to
  `main`, run 47613314222, replayed: the CLI with the catalog's domain 44 s, the slow tests 101 s, the app's slow
  tests' first half 29 s. Two jobs did not come down with it: the root laws took 525 s and all but the two longest
  319 s on the push, so they hold work the cache does not cover. Step 4 has to find it.
- 2026-12-06. #1393 merged at 07:50 UTC as c4e8877b8: the root laws have 30 minutes until step 4 cuts them, and the
  limit comes back down with that cut. The queue has landed pull requests since (`main` green at 04c4a8920).
- 2026-12-06. Step 3a (#1391) green at b4b90c128 with `main` merged in, and entered the queue at 12:25 UTC.
- 2026-12-09. The census's flaky property test was still in `main` after step 1b: a percentile's time is a
  `Duration` held finite by a filter, and half of the draws of a `Duration` are infinite (run 47648974370, at
  `Census`). #1410 draws the time as whole milliseconds; merged as 25f73fb02, its run green.
- 2026-12-09. Benjamin had every open pull request merged by an admin drain. Step 3a (#1391) merged as 16a7ca79c
  with its run red on two root laws (two spreads of a class instance in `CiPlan.test.ts`, the order of two entries
  in `docs/laws.md`). Benjamin chose that the mend rides the pull request repairing `main`; #1412 carried both
  fixes and merged as b5aa5a2ab, its 27 checks green. The plan log's pull request, #1407, merged as 64515dec6.
- 2026-12-09. Step 4's research lane failed before writing anything, the Claude weekly limit being spent until
  2026-12-12. Not restarted yet.
- 2026-12-09. The baseline week was read and written above; step 1 is done. Step 1b stays `doing`: the guard
  counts the reads of jobs and not the listing, which runs before it, so a census whose runs are all in the cache
  is never refused though its listing alone (about 100 calls for this window) may pass half of what is left; and
  the cache fault below. Both are owed in one pull request. It took about 3,300 calls to
  GitHub over three hours of quota, and drained the shared quota once: of the window's runs, 745 are never kept by
  the census's cache (a completed run with no job, or with a job that has no completion time), so every census
  reads them again, the oldest first, and a budget under their number reads the same runs each time and prints no
  table. A census of this window needs a budget of about 850 in one go. The cache is to keep any completed run.
- 2026-12-09. Step 3b is built as #1435 (branch `ci-plan/planned-matrix`) and its run on 3e082096a passed every
  job; nothing of it was run on the workstation (compute hold; hosted CI is the check). `ci.yml` has a plan job
  ("The plan of this run", `ci plan --github HEAD^1`, 33 s) and four jobs allocated from its outputs: `laws`,
  `parts` (every other partition "Check, test and build" waits for), `model` and `reason`. Each runner runs
  `ci plan --verify` for its partitions first. The two required names keep their names, pass a job the plan skipped
  and print what it left out. The pre-push hook selects from one `ci plan` call. It is not in the queue: #1422
  merges first (Benjamin), then `main` is merged in and a green run gates it.
- 2026-12-09. The table's weights are each partition's work at p95 on a pull request in the baseline above (the
  orchestrating session's answer to the build lane, not a decision of Benjamin's). Packing is within a job, up to
  480 s, so no runner's result is shared by both required names; at these weights nothing packs, thirteen runners
  for thirteen partitions, the closest pair (the catalog's screens with the two reviewers) at 529 s. Packing starts
  to save runners only after step 4's cuts.
- 2026-12-09. On #1435's pull request run "The root laws" worked 958 s and "The search of the model" 774 s, both
  over the 8-minute ceiling: step 4's first two cuts. The `LEDGER_BASE` step still names `dual`,
  `decision-pointers` and `hazards`, which read no ledger and replay there from the cache; dropping them is asked of
  the check-selection session before it is done.
- 2026-12-09. Step 1b's remainder is #1452: the cache keeps every attempt of a completed run, and the census counts
  the window's runs with one call and refuses a listing that alone would pass its allowance, the counting call
  taken from the allowance too. 1b is marked done when it has merged.
- 2026-12-09. Step 4's table cut is built on branch `ci-plan/cuts`. Two single tasks stay over the ceiling, which
  no table can split, and a pull request's search of the model never replays; both went to the orchestrating
  session, to which Benjamin delegated the night's decisions:
  [each of the two tasks is split into named tasks over disjoint sets of test files](../../explorations/ci-sharding/decisions/2026-12-09-a-task-over-the-ceiling-is-split-by-sets-of-files.md),
  and [a pull request runs the full search](../../explorations/ci-sharding/decisions/2026-12-09-a-pull-request-runs-the-full-search-of-the-model.md),
  which supersedes ci-speed's step 17. The lane's times (549 s, 730 to 770 s, about 40 s saved by the short search)
  are its reading of hosted logs, not checked again; they are measured after the change lands.
- 2026-12-09. The search of the catalog's model is one test file and one search, so it cannot be split by sets of
  files. Benjamin, by dialog: [it stays whole](../../explorations/ci-sharding/decisions/2026-12-09-the-search-of-the-model-stays-whole.md),
  the one job the 8-minute line does not hold for, and the SPEC's line says so. The CLI's tests keep their split.
  Owed outside this goal, not part of its done: measure the search's fixed cost (about 315 s by the lane's reading)
  and pay it once if that can be done.
- 2026-12-09. Step 4 is built on `ci-plan/cuts` (72ee10919), unrun on the workstation. By the lane's reading of the
  forced merge group 48283651030: the root laws' step took 1,190 s (scratch-tests 1,040 s, promises 991 s,
  ledger-laws 917 s, configs 735 s of task time, the tasks running side by side), the search 770 s, the CLI's
  tests 549 s. The cuts: the root laws in four parts (weights 425, 405, 320 and 290 s, each its longest task's time
  over 2.45, the group's task time over its CPU time, an estimate); the CLI's tests in two sets of files by name
  (A to G with the examples, H to Z), a test failing on a file in neither or both, weights 300 and 265 s reasoned
  and not measured; the search on its own runner; the laws' timeout 15 minutes. All of it is measured again in the
  census after it lands.
- 2026-12-09. Step 1b is done: #1452 merged as af9996b3c. The census keeps every attempt of a completed run,
  counts the window's runs with one call and refuses a listing that alone would pass its allowance.
- 2026-12-09. Step 4's first round merged as d3770ff9a (#1465). Its forced merge group, run 48335988104, by job:
  the four parts of the root laws 240, 349, 376 and 400 s (one job of 1,226 s before); the CLI's two sets of tests
  267 and 284 s; the proofs 344 s; the mutants 336 s; the reviewers 292 s. Still over 8 minutes: "Check, test and
  build (all but the two longest)" 866 s and "Slow tests and the data grid" 610 s; the search of the model 807 s is
  the decided exception; the model against the review region is at 471 s. Step 4 stays `doing`: a second round, on
  branch `ci-plan/cuts-2`, cuts the first two.
- 2026-12-09. Acceptance read against `main` and ticked in the SPEC where met. Not ticked: the hook's receipt beside
  the plan on one change (it needs a pre-push run on the workstation, held while its compute is held); the two
  lines that wait for a census (no job over 8 minutes; the required names within 15 minutes).
- 2026-12-09. Step 3b is done: the planned matrix has been in `main` since #1435 merged at 10:29Z.
- 2026-12-09. Step 4's second round merged as c4c8b47fb (#1480): "Check, test and build (all but the two longest)"
  is cut into the documentation site, the app with the longest tests, and the rest; the slow tests into the data
  grid's and the other workspaces'. Twenty partitions, each on its own runner. Its merge group, run 48350942638,
  by job: the longest is the app's slow tests, the first half, 397 s; the four parts of the root laws 251, 342, 392
  and 393 s; the documentation site 333 s; the app with the longest tests 258 s; the rest 196 s; the data grid
  298 s; the other workspaces' slow tests 218 s; the CLI's sets 369 and 333 s. No job passed 480 s. The search of
  the model (42 s) and the proofs (42 s) were replayed from the shared cache in that run, so it does not measure
  them. Step 4 is done on this run; the census of step 5 is what says so at p95, and a job it shows over 8 minutes
  reopens the step.
- 2026-12-10. Third cut (#1581, `37ce5af990`, landed in batch #1594 as `243c19a9dc`): rebalanced `laws-scratch` into
  `laws-root` and swapped the slow-test selections between `slow-grid` and `slow-others`, and removed the remaining
  `check profile` subprocess calls from `PrePushPlan.task.ts` ([history](history/2026-12-10-cuts-3.md)). On #1594's
  forced merge group, run 48489086749, `laws-scratch` ran 425 s and `slow-grid` ran 349 s, and 18 of 20 matrix
  partitions ran at or under 452 s, while adding 21 new workspaces in #1594 pushed "The documentation laws"
  (`laws-documentation`) to 517 s (213 tasks, 1,647 s CPU; 442–446 s across 70 `doc-inputs` and 70 `docs:model` compiler
  starts against 38 s in `doc-findings`).
- 2026-12-10. Post-step-4 census (`2026-12-09T16:35:02Z` to `2026-12-10T06:55:57Z`, 587 first attempts) and four
  dialog decisions by Benjamin:
  [Step 5 waits for the seven-day green window until 2026-12-17](../../explorations/ci-sharding/decisions/2026-12-10-step-5-waits-for-the-seven-day-green-window.md),
  [the documentation laws build their models in one shared TypeScript pass](../../explorations/ci-sharding/decisions/2026-12-10-the-documentation-laws-build-their-models-in-one-pass.md)
  (reopening step 4 for a fourth cut),
  [Fallow similar code review is named as a second indivisible pass in the SPEC](../../explorations/ci-sharding/decisions/2026-12-10-the-similar-code-review-is-the-second-indivisible-exception.md),
  and [the pre-push acceptance box is ticked from the hosted receipt test and recorded Hook runs](../../explorations/ci-sharding/decisions/2026-12-10-the-pre-push-box-accepts-the-hosted-receipt-test-and-hook-records.md).
- 2026-12-15. Benjamin decided to [align step 5's seven-day green census with check-selection and check-relevance step 6 on ~2026-12-22](../../explorations/check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict.md) (`2026-12-16`–`2026-12-23`), cleanly after `check-selection` steps 4–5 and `check-relevance` steps 2–5 landed on `2026-12-15`, while `back-pressure` steps 0–2 proceed on `2026-12-17`.
- 2026-12-18. Forced `merge_group` runs `50228356066` and `50259862936` showed `Fleet / The documentation laws` at `1,164–1,336 s` (`897 s` in `@beep/repo-cli:doc-ledgers:check` installing and scanning `LEDGER_BASE` in `DocCompanionBase.task.ts`), and `483–603 s` across several other non-excepted partitions after `667fb7e7cd` switched CI to GitHub-hosted `ubuntu-latest` runners. Benjamin decided to [hold post-step-4 cuts until the December 24 census](../../explorations/ci-sharding/decisions/2026-12-18-hold-post-step-4-cuts-until-the-december-24-census.md) so the `2026-12-16`–`2026-12-23` UTC measurement week stays undisturbed until `scheduled-task:aec5bf7e-6186-497a-b49e-60f01f7b380d` runs `bun run beep ci census` at `2026-12-24T00:15:00.000Z`.
- 2026-12-29. Benjamin chose to [count runs, not days](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md).
  Step 5 waits for no seven-day window: it reads the runs already recorded, and at least 20 answered runs of each event.

## Closing note

Closed on 2026-12-29.

- **What changed.** A plan job starts only the jobs a change reaches, the merge group does the forced run, and the
  longest jobs were cut. A required name is now answered in 704 seconds or less at p95 on every event. Before, it took
  up to 2,201 on a pull request and 5,353 on a push.
- **What was learned.** Most of the old p95 was the wait for a runner, so the number of jobs a change starts counts as much
  as their length. Jobs grow back as workspaces are added, so a ceiling needs a census that names the job over it.
- **What goes on elsewhere.** [five-minute-jobs](../five-minute-jobs/SPEC.md) holds each job to 300 seconds, and
  [check-selection](../check-selection/SPEC.md) reports what a merge costs.
- **What would open it again.** A census over at least 20 answered runs of an event in which a required name takes more
  than 900 seconds at p95 while `main` is green. The overflow question then goes to Benjamin.
