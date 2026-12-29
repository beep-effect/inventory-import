---
type: Exploration
title: CI sharding
description: Whether and how the CI check is cut into shards as beep-effect's is, so a run answers sooner without waiting longer for a runner.
status: graduated
stage: graduated
next: ci-plan is done since 2026-12-29. five-minute-jobs still runs, judged on counted runs.
---

# CI sharding

Benjamin asked for CI to be sharded as beep-effect's is, because runs take long enough now ([capture](CAPTURE.md)).

| Report | Headline |
| --- | --- |
| [01 Where the time goes](research/01-where-the-time-goes.md) | A quiet run answers in nine to ten minutes, bounded by two jobs. A run in a burst took 86 to 91 minutes with at most ten of work: the rest was the wait for one of the organization's 60 hosted runners. A shard shortens the first and lengthens the second. |
| [02 What does not replay](research/02-what-does-not-replay.md) | After a merge group has forced the cache, the push replays every task whose cache is on. The minutes that remain are laws with the cache off, a second ledger pass, and the docs site's build. |

## Decisions

Listed here from the packet's `decisions/`, all answered. Benjamin chose all but four, each as recommended. The
orchestrating session chose the four on his delegation:

- The two of 9 December,
  [a task over the ceiling](decisions/2026-12-09-a-task-over-the-ceiling-is-split-by-sets-of-files.md) and
  [the full search of the model](decisions/2026-12-09-a-pull-request-runs-the-full-search-of-the-model.md), as
  recommended. He has confirmed both.
- [The three short packages](decisions/2026-12-27-three-short-packages-leave-the-companions-job.md) of 27 December, as
  recommended. He has not confirmed it yet.
- [The correction of 29 December](decisions/2026-12-29-the-three-packages-moved-with-pull-request-2480.md), against the
  recommendation. He has not confirmed it yet.

The whole list:

- [Both waits, queue time counted](decisions/2026-12-05-the-wait-is-both-work-and-queue.md)
- [15 minutes at p95](decisions/2026-12-05-fifteen-minutes-at-p95.md)
- [Fewer jobs first, overflow if missed](decisions/2026-12-05-fewer-jobs-first-overflow-if-missed.md)
- [This packet owns CI](decisions/2026-12-05-this-packet-owns-ci.md)
- [The merge group forces and writes](decisions/2026-12-05-the-merge-group-forces-and-writes.md)
- [A plan job and a partition table](decisions/2026-12-05-a-plan-job-and-a-partition-table.md)
- [A job is cut past eight minutes](decisions/2026-12-05-a-job-is-cut-past-eight-minutes.md), superseded on 2026-12-24
- [Short work is packed by weight](decisions/2026-12-05-short-work-is-packed-by-weight.md)
- [The brief matches](decisions/2026-12-05-the-brief-matches-ci-plan-graduates.md)
- [Only the merge queue creates its branches](decisions/2026-12-05-only-the-merge-queue-creates-its-branches.md)
- [A release push keeps reading](decisions/2026-12-05-a-release-push-keeps-reading.md)
- [The root laws' timeout lands by bypass](decisions/2026-12-06-the-root-laws-timeout-lands-by-bypass.md)
- [The laws mend rides the main-fix pull request](decisions/2026-12-09-the-laws-mend-rides-the-main-fix.md)
- [The planned matrix waits for Opus](decisions/2026-12-09-the-planned-matrix-waits-for-opus.md)
- [A task over the ceiling is split by sets of files](decisions/2026-12-09-a-task-over-the-ceiling-is-split-by-sets-of-files.md)
- [A pull request runs the full search](decisions/2026-12-09-a-pull-request-runs-the-full-search-of-the-model.md)
- [The search of the model stays whole](decisions/2026-12-09-the-search-of-the-model-stays-whole.md)
- [The two delegated choices of step 4 are kept](decisions/2026-12-09-the-two-delegated-choices-of-step-4-are-kept.md)
- [Step 5 waits for the seven-day green window](decisions/2026-12-10-step-5-waits-for-the-seven-day-green-window.md)
- [The documentation laws build their models in one pass](decisions/2026-12-10-the-documentation-laws-build-their-models-in-one-pass.md)
- [Fallow similar code review is the second indivisible exception](decisions/2026-12-10-the-similar-code-review-is-the-second-indivisible-exception.md)
- [The pre-push box accepts the hosted receipt test and recorded Hook entries](decisions/2026-12-10-the-pre-push-box-accepts-the-hosted-receipt-test-and-hook-records.md)
- [Post-step-4 cuts on ubuntu-latest wait until the December 24 census](decisions/2026-12-18-hold-post-step-4-cuts-until-the-december-24-census.md) (2026-12-18)
- [Every CI job counts, and the nights come second](decisions/2026-12-24-every-job-counts-and-the-nights-come-second.md) (2026-12-24)
- [Each job's p95 is at most 300 seconds](decisions/2026-12-24-each-jobs-p95-is-at-most-five-minutes.md) (2026-12-24)
- [Cheaper work first, then a split, on free runners](decisions/2026-12-24-cheaper-work-first-then-split-on-free-runners.md) (2026-12-24)
- [The five-minute work goes before the measured week](decisions/2026-12-24-the-five-minute-work-goes-before-the-measured-week.md) (2026-12-24)
- [The five-minute drafts are marked ready on their hosted checks](decisions/2026-12-24-the-five-minute-drafts-are-marked-ready-on-their-hosted-checks.md) (2026-12-24)
- [A nightly mutant is judged on its recorded evidence first](decisions/2026-12-24-a-mutant-is-judged-on-its-recorded-evidence-first.md) (2026-12-24)
- [Fallow's catalog sample keeps its size and is split](decisions/2026-12-24-fallows-catalog-sample-is-split-at-its-present-size.md) (2026-12-24)
- [The scheduled night on main may hold about fifty jobs](decisions/2026-12-24-the-night-on-main-may-hold-about-fifty-jobs.md) (2026-12-24)
- [The night's similar-code scan is split across eight runners](decisions/2026-12-24-the-nights-similar-code-scan-is-split-across-eight-runners.md) (2026-12-24)
- [The relevance report is read in short steps](decisions/2026-12-24-the-relevance-report-is-read-in-short-steps.md) (2026-12-24)
- [One process checks the documentation of every package](decisions/2026-12-24-one-process-checks-every-packages-documentation.md) (2026-12-24)
- [The documentation site reads only what it publishes](decisions/2026-12-24-the-documentation-site-reads-only-what-it-publishes.md) (2026-12-24)
- [The promises law asks tsrs](decisions/2026-12-24-the-promises-law-asks-tsrs.md) (2026-12-24)
- [Main is checked once a night](decisions/2026-12-24-main-is-checked-once-a-night.md) (2026-12-24)
- [The companion comparison runs alone](decisions/2026-12-24-companion-runner.md) (2026-12-24)
- [Heavy jobs start alongside Fallow](decisions/2026-12-24-heavy-jobs.md) (2026-12-24)
- [Required summaries keep their runners](decisions/2026-12-24-required-summaries.md) (2026-12-24)
- [Laws with identical inputs share one parse](decisions/2026-12-24-shared-law-parse.md) (2026-12-24)
- [The identity law's time test compares two sizes, not seconds](decisions/2026-12-24-the-identity-laws-time-is-a-ratio.md) (2026-12-24)
- [A merge group that runs every check may start 41 jobs](decisions/2026-12-25-a-merge-group-may-start-forty-one-jobs.md) (2026-12-25)
- [Whether three short packages leave the companions' job](decisions/2026-12-27-three-short-packages-leave-the-companions-job.md) (2026-12-27)
- [The three packages moved with pull request 2480](decisions/2026-12-29-the-three-packages-moved-with-pull-request-2480.md) (2026-12-29)
- [A release branch runs its own CI steps](decisions/2026-12-24-a-release-branch-runs-its-own-ci-steps.md) (2026-12-24)

## Goal

Graduated on 2026-12-05 to [ci-plan](../../goals/ci-plan/SPEC.md), from [the brief](BRIEF.md). Benjamin opened
[five-minute-jobs](../../goals/five-minute-jobs/SPEC.md) by name on 2026-12-24.

## Deferred

- **beep-effect's overflow pool.** Deferred until the census of the week after the plan lands; it is spend, and
  Benjamin's to start.
- **A prebuilt binary for the plan job.** Deferred until the census shows the plan's hop matters.
- **Job names.** [change-taxonomy](../change-taxonomy/README.md)'s open question; the table keeps today's names
  until it is answered.

## Trail

- 2026-12-05: packet opened from Benjamin's request. 155 runs of the afternoon read job by job, beep-effect's
  `check.yml`, `shard-overflow.yml` and `ci-lane-economics` read (report 01).
- 2026-12-05: two rounds of four decisions, each as recommended; the brief written and signed; graduated to
  `ci-plan`.
- 2026-12-05: two decisions the goal's step 2 asked for: a ruleset keeps the queue's branches to the queue before
  the cache-write environment admits them, and a release branch's push keeps reading.
- 2026-12-24: Benjamin asked that every CI job finish in under five minutes. Four decisions by dialog, each as
  recommended, opened `five-minute-jobs` and lowered the 8-minute ceiling to 300 seconds at p95.
- 2026-12-29: [runs are counted, not days](../ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md), so
  `ci-plan`'s verdict waits for no seven-day window. It was reached the same day, and the goal is closed.
