---
type: Research
title: "Where a CI run's time goes: work, and the wait for a runner"
description: "CI runs of 2026-12-05 read job by job: a quiet run answers in nine to ten minutes, bounded by two jobs, and a run in a burst takes 86 to 91 minutes of which at most ten are work. What beep-effect's sharding is, and which of the two waits it shortens."
---

# Where a CI run's time goes

Read on 2026-12-05 with `gh run list --workflow ci.yml --limit 300` (155 completed runs, 12:42 to 16:29 UTC) and
`gh api repos/beep-effect/inventory-import/actions/runs/<id>/jobs` for the runs named below. One afternoon, not a
week: every number here is a sample, and a census command is part of what this packet may ask for.

## Two different waits

**A quiet run is as long as its longest job.** A run starts 13 jobs at once and two that wait for them
(`.github/workflows/ci.yml`). With a runner for each at once (runs 47542326972 and 47541832581, each job started
within two seconds of being made), a pull request's run answered in nine to ten minutes.

| Job | Push to main, forced (47521081222) | Merge group (47521068772) |
| --- | --- | --- |
| The root laws | 457 s | 600 s |
| Check, test and build of the CLI and the catalog's domain | 498 s | 582 s |
| Check, test and build (all but the two longest) | 430 s | 438 s |
| Slow tests and the data grid | 457 s | 386 s |
| The model against the review region | 433 s | 28 s (replayed) |
| A sample of the models' mutants | 201 s | 389 s |
| The documentation laws | 308 s | 370 s |
| The search of the model | 317 s | 30 s (replayed) |
| The app's slow tests, the first half | 289 s | 324 s |
| Check and test the catalog's screens | 140 s | 107 s |
| Two reviewers on one draft | 101 s | 129 s |
| The reasoner on the vocabulary | 78 s | 65 s |
| The model's proofs | 30 s | 28 s |

Two jobs set the floor at eight to ten minutes: the root laws, and the CLI with the catalog's domain. Four more sit
at six to seven. A shard of either of the two longest shortens a quiet run only to the next job down, about seven
minutes, unless those are cut too.

**A run in a burst is as long as its wait for a runner.** Between 12:00 and 13:00 UTC the merge queue landed pull
requests fast enough that `main` had 34 pushes in the hour. Each merged pull request costs three runs of 13 jobs:
its own, its merge group's, and main's forced push.

| Hour (UTC) | Event | Runs | Mean minutes from made to answered |
| --- | --- | --- | --- |
| 12 | push | 34 | 91 |
| 12 | pull request | 14 | 86 |
| 12 | merge group | 2 | 86 |
| 13 | pull request | 3 | 63 |
| 14 | pull request | 21 | 13 |
| 15 | pull request | 20 | 9 |
| 16 | pull request | 12 | 10 |

In run 47521081222 every job was made at 12:42:24 and started between 12:56:28 and 12:57:47: fourteen to fifteen
minutes waiting, then at most 8 min 18 s of work. Its two waiting jobs, which take three seconds, were made at
13:04:30 and 13:05:20 and started at 14:07:07 and 14:07:50: 62 minutes in the queue for the required names. The run
took 85 minutes, and no job in it worked for more than 8 min 18 s.

The organization is on GitHub's Team plan (`gh api orgs/beep-effect`, `plan.name: team`), whose hosted runners
carry 60 jobs at once, shared with every other repository of the organization, beep-effect's among them.
check-footprint's audit measured the same on 2026-12-04: jobs reached the plan's 60, and a seven-to-ten-minute run
took 15 to 25 ([AUDIT](../../../goals/check-footprint/AUDIT.md), "CI").

## What a shard does to each

A shard is one more job. It shortens the first wait and lengthens the second: a run of 20 jobs reaches the 60 with
three runs where 13 jobs reach it with five. On the afternoon read here the second wait was nine times the first.

## What beep-effect's sharding is

Read in `~/YeeBois/projects/beep-effect` (`.github/workflows/check.yml`, `shard-overflow.yml`,
`goals/ci-lane-economics`):

- **A table of partitions, in code.** `CiLanePartitions.ts` names every partition of a lane and the weight of each
  package in it, binned heaviest first from measured seconds; a package too long for one runner is cut into Vitest
  shards (`@beep/repo-cli` into nine).
- **A plan job.** `Test Plan` runs `beep ci lane <lane> --plan-partitions --affected` and publishes the matrix. A
  pull request allocates only the partitions that hold a selected task: "one run's 47 shard jobs queued behind the
  organization's concurrent hosted-job limit" is the reason written beside it. A push allocates every partition,
  grouped into fewer legs.
- **Each partition re-derives the plan** and fails if the plan left out a partition with selected tasks, so an
  unallocated partition is a stated skip, never a silent pass.
- **An aggregate job per lane** holds the required name.
- **Overflow.** When the hosted queue predicts more than a ten-minute wait, `beep ci shard-overflow` sends planned
  partitions to a self-hosted pool on EC2 (`beep-shard-overflow` runner group), within a monthly budget Benjamin
  signed.
- **A charter and a census.** "We don't wait 20 minutes for any job", judged at p95 over a week at 15 to 20
  CI-active branches, queue time counted, by a census command.

This repository already has parts of it: a change profile per job (`beep check profile`), aggregate jobs holding
the two required names, fixed halves in a static matrix (`rest`, `slow`, `laws`), `SLOW_SHARD` cutting the app's
slow tests in two, and turbo's times kept with each run (`turbo-runs-*`). It has no plan job, no partition table,
no weights and no way to add runners.

## Also seen, not this packet's question

Every one of the 155 completed runs in the sample but three failed, on every branch. In run 47542326972 the root
laws failed on `format:check`, `sort-imports:check`, `internals:check` and `type-imports:check` in files the pull
request did not own. A red `main` makes every run a rerun, which is its own share of the wait; it is repaired
elsewhere (`fix/effect-tsgo-gate` was running at the time).
