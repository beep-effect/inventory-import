---
type: Goal
title: "ci-plan"
description: "A push's required check answers within 15 minutes at p95, queue time counted, by spending fewer jobs: a census that judges it, the forced run moved from main's push to the merge group, a plan job that allocates only the partitions a change reaches, and the longest jobs cut at an 8-minute ceiling."
status: done
from: explorations/ci-sharding
---

# `ci-plan`

Graduated on 2026-12-05 from the [ci-sharding brief](../../explorations/ci-sharding/BRIEF.md), which holds the
sketch. [Report 01](../../explorations/ci-sharding/research/01-where-the-time-goes.md) holds the numbers: a quiet run
answers in nine to ten minutes, and a run in a burst took 86 to 91 with at most ten of work, the rest waiting for one
of the organization's 60 hosted runners.

## Objective

Measured over recorded `ci.yml` runs in which `main` was green, at least 20 answered runs of each event, from a run being made to its required names'
answers ("Check, test and build" and "Proofs and search of the model"), the p95 is at most 15 minutes on a pull
request, a merge group and a push, with the wait for a runner counted.

That was read before a push to `main` stopped starting the two names
([decision](../../explorations/check-selection/decisions/2026-12-29-the-two-summary-jobs-are-left-out-on-main.md)): the
census now reads their answers on a pull request and in a merge group.

## Non-goals

- No check, law, test or proof removed, loosened or moved to a later tier.
- No self-hosted runner and no paid plan. Whether beep-effect's overflow pool is joined is asked of Benjamin only after the census of the runs that follow step 3, and is his to start.
- No change to the merge queue's width: it is [check-footprint](../check-footprint/SPEC.md)'s step 11.
- No change to what the pre-push hook covers, and none to the two required names.

## Constraints

- **Anything run is a command** ([commands-only](../../docs/standards/commands-only.md)): the census and the plan
  are `effect/cli` commands of the repository's CLI, and no new workflow file is added.
- **Schema first.** `Partition` and `CiPlan` are schemas before the plan command or the workflow reads them
  ([schema-first](../../docs/standards/schema-first.md)).
- **A plan that leaves work out is a check that did not run.** Every allocated job derives the plan again and fails
  if a partition with work was left out; an unallocated partition is a stated skip.
- **Measured, not assumed.** A weight, a cut and the verdict are read from the census or from turbo's kept times.
  A window in which `main` was red is named as one.
- **A width is never a check**, as [check-footprint](../check-footprint/SPEC.md) holds it: no width, worker count
  or shard count enters a cache key.
- The token that writes the shared cache reaches only a push to `main` and the queue's own refs
  (`gh-readonly-queue/main/*`), and a ruleset lets only GitHub's merge queue create a branch under
  `gh-readonly-queue/`.

## Acceptance

- [x] `bun run beep ci census` prints, for a window of `ci.yml` runs, each event's and each job's runs, wait for a
      runner and work at p50 and p95, and the time to each required name's answer; [PLAN](PLAN.md) holds the
      baseline of the week before step 2.
      Met: the command is in `main`, and [PLAN](PLAN.md), "Baseline", holds the week before step 2.
- [x] One merged pull request shows its merge group's jobs ran every task forced and wrote the cache, and its push
      to `main` replayed every task: read from both runs' kept turbo times.
      Met on #1390: its merge group (run 47611530144) forced and wrote, its push (run 47613314222) replayed, by job
      durations; a queue's push is read task by task in [report 02](../../explorations/ci-sharding/research/02-what-does-not-replay.md).
- [x] A push to a release branch reads the cache and neither forces nor writes, as before: held by the test of the
      workflow's expressions.
      Met: `test/SharedCacheWorkflow.test.ts`, the case "a push to a release branch".
- [x] A push of a branch named `gh-readonly-queue/main/x` by a person with write access is refused: shown once, with
      the ruleset's readback beside it.
      Met 2026-12-05: a push of `gh-readonly-queue/main/probe-764a94aeb` was refused ("Cannot create ref due to
      creations being restricted"), ruleset 28833065 read back; in [PLAN](PLAN.md)'s log.
- [x] A pull request that changes one package allocates only the partitions that package reaches: its run's list of
      jobs, beside what `bun run beep ci plan` printed for it.
      Met on #1476, one file of `@beep/app-map` changed: run 48319823372's plan job printed "6 of 13 partitions
      allocated" and named the seven left out, and the run's jobs are those six partitions' and no other.
- [x] A plan with a partition removed fails the job that derives it again: held by a test.
      Met: `test/CiPlan.test.ts`, "fails a plan with a partition removed, naming it".
- [x] `bun run check` refuses a partition table that leaves a package or a CI task out, or names one twice.
      Met: the law `ci-partitions:check`, and `test/CiPlan.test.ts`, "refuses a table with a package's partition
      removed, naming its tasks".
- [x] The pre-push hook selects from the same table: one source, shown by the hook's receipt and the plan agreeing
      on one change.
      Met: `PrePushPlan.task.ts` derives every `LOCAL` and `CI ONLY` step from one `ci plan --github` call (#1581),
      held on a single-package change by `test/PrePushPlan.test.ts` ("agrees with ci plan on a single-package change,
      printing the plan in the hook's receipt and selecting only what it allocates") alongside recorded post-step-3b
      `Hook` runs (`mxgwd2e1-u127p2`, [decision](../../explorations/ci-sharding/decisions/2026-12-10-the-pre-push-box-accepts-the-hosted-receipt-test-and-hook-records.md)).
- Moved to [five-minute-jobs](../five-minute-jobs/SPEC.md) on 2026-12-24, with a lower ceiling: no job's work is over
  8 minutes at p95. Every job now answers to 300 seconds, the search of the catalog's model and the Fallow similar code
  review too.
- [x] A census after step 3 in which `main` was green, over at least 20 answered runs of each event, shows the required
      names answered within 15 minutes at p95 on each event. If it does not, the overflow question is put to Benjamin with the census.
      Met: 704, 664 and 602 seconds for the slower name ([the verdict](history/2026-12-29-the-verdict.md)).
- [x] `docs/standards/engineering.md`, "The check on CI", says what the plan is and where the table lives.
      Met: its paragraph "The plan".

## Decisions

In the exploration's `decisions/`, answered on 2026-12-05 unless dated otherwise:

- [Both waits, queue time counted](../../explorations/ci-sharding/decisions/2026-12-05-the-wait-is-both-work-and-queue.md)
- [15 minutes at p95](../../explorations/ci-sharding/decisions/2026-12-05-fifteen-minutes-at-p95.md)
- [Fewer jobs first, overflow if missed](../../explorations/ci-sharding/decisions/2026-12-05-fewer-jobs-first-overflow-if-missed.md)
- [This packet owns CI](../../explorations/ci-sharding/decisions/2026-12-05-this-packet-owns-ci.md)
- [The merge group forces and writes](../../explorations/ci-sharding/decisions/2026-12-05-the-merge-group-forces-and-writes.md)
- [A plan job and a partition table](../../explorations/ci-sharding/decisions/2026-12-05-a-plan-job-and-a-partition-table.md)
- [Each job's p95 is at most 300 seconds](../../explorations/ci-sharding/decisions/2026-12-24-each-jobs-p95-is-at-most-five-minutes.md) (2026-12-24), in place of the 8-minute ceiling
- [Short work is packed by weight](../../explorations/ci-sharding/decisions/2026-12-05-short-work-is-packed-by-weight.md)
- [The brief matches](../../explorations/ci-sharding/decisions/2026-12-05-the-brief-matches-ci-plan-graduates.md)
- [Only the merge queue creates its branches](../../explorations/ci-sharding/decisions/2026-12-05-only-the-merge-queue-creates-its-branches.md)
- [A release push keeps reading](../../explorations/ci-sharding/decisions/2026-12-05-a-release-push-keeps-reading.md)
- [The root laws' timeout lands by bypass](../../explorations/ci-sharding/decisions/2026-12-06-the-root-laws-timeout-lands-by-bypass.md) (2026-12-06)
- [The laws mend rides the main-fix pull request](../../explorations/ci-sharding/decisions/2026-12-09-the-laws-mend-rides-the-main-fix.md) (2026-12-09)
- [The planned matrix waits for Opus](../../explorations/ci-sharding/decisions/2026-12-09-the-planned-matrix-waits-for-opus.md) (2026-12-09)
- [A task over the ceiling is split by sets of files](../../explorations/ci-sharding/decisions/2026-12-09-a-task-over-the-ceiling-is-split-by-sets-of-files.md) (2026-12-09)
- [A pull request runs the full search](../../explorations/ci-sharding/decisions/2026-12-09-a-pull-request-runs-the-full-search-of-the-model.md) (2026-12-09)
- [The search of the model stays whole](../../explorations/ci-sharding/decisions/2026-12-09-the-search-of-the-model-stays-whole.md) (2026-12-09)
- [The two delegated choices of step 4 are kept](../../explorations/ci-sharding/decisions/2026-12-09-the-two-delegated-choices-of-step-4-are-kept.md) (2026-12-09)
- [Step 5 waits for the seven-day green window](../../explorations/ci-sharding/decisions/2026-12-10-step-5-waits-for-the-seven-day-green-window.md) (2026-12-10)
- [The documentation laws build their models in one pass](../../explorations/ci-sharding/decisions/2026-12-10-the-documentation-laws-build-their-models-in-one-pass.md) (2026-12-10)
- [Fallow similar code review is the second indivisible exception](../../explorations/ci-sharding/decisions/2026-12-10-the-similar-code-review-is-the-second-indivisible-exception.md) (2026-12-10)
- [The pre-push box accepts the hosted receipt test and recorded Hook entries](../../explorations/ci-sharding/decisions/2026-12-10-the-pre-push-box-accepts-the-hosted-receipt-test-and-hook-records.md) (2026-12-10)
- [Split tracks: Dec 17 local back-pressure and ~Dec 22 CI verdict](../../explorations/check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict.md) (2026-12-15)
- [Post-step-4 cuts on ubuntu-latest wait until the December 24 census](../../explorations/ci-sharding/decisions/2026-12-18-hold-post-step-4-cuts-until-the-december-24-census.md) (2026-12-18)
- [The five-minute work goes before the measured week](../../explorations/ci-sharding/decisions/2026-12-24-the-five-minute-work-goes-before-the-measured-week.md) (2026-12-24)
- [Runs are counted, not days](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md) (2026-12-29), in place of the seven-day window
