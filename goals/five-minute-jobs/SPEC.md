---
type: Goal
title: "five-minute-jobs"
description: "Every CI job's p95 is at most 300 seconds, forced merge groups included, first for the jobs a change waits for and then for the nights, by making the long tasks cheaper before splitting what remains, on the free runners."
status: active
from: explorations/ci-sharding
---

# `five-minute-jobs`

Opened by name on 2026-12-24. Benjamin asked that every CI job complete in under five minutes, and four
[decisions](#decisions) of that day say what counts, how it is judged, where the speed comes from and what goes first.

## Objective

Every job of the repository's workflows has a p95 of at most 300 seconds on each event that starts it. A job's time
runs from its runner starting to its end, so it counts the setup and leaves out the wait for a runner. Merge groups
count, though they force every task and replay nothing.

It is reached in two stages:

1. The jobs a change waits for: `ci.yml` on pull requests, merge groups and pushes, the pull request hold, the Fallow
   push and the reference point.
2. The nightly and weekly jobs.

## Non-goals

- No check, law, test or proof removed, loosened or moved off the pull request or the merge group.
- No paid runner and no self-hosted one.
- No change to the two required names, to the runners their summaries keep on a pull request and in a merge group, or to
  the merge group forcing every task. A push to `main` starts neither summary
  ([decision](../../explorations/check-selection/decisions/2026-12-29-the-two-summary-jobs-are-left-out-on-main.md)).

## Constraints

- **Cheaper before wider.** A task over the ceiling by itself is made cheaper first. It is split only when that is not
  enough. A forced merge group starts 41 jobs at most.
- **The same findings.** A law that is rewritten or split reports what it reported before: its findings on the whole
  repository are compared with the old code's, and a planted defect in each half is still refused.
- **Runner speed varies 1.4 to 1.8 times.** A job is planned at 215 seconds or less at the median, forced and with its
  setup.
- **Measured on the hosted runner.** A workstation's time ranks two versions. It never closes a step.
- [ci-plan](../ci-plan/SPEC.md)'s constraints hold here: a plan that leaves work out fails, a width is never a check,
  and anything run is a command.

## Acceptance

- [ ] `bun run beep ci census --ceiling 300` passes over a window that starts after the last change of the first stage
      and holds at least 20 answered runs of each event. It fails and names each job and event whose p95 is over.
- [ ] The same reading covers the pull request hold, the Fallow push and the reference point.
- [x] A forced merge group that runs every partition starts 41 jobs or fewer, read from its run.
- [x] For each law rewritten or split, a history file holds the comparison of its findings before and after, and a test
      refuses a planted defect.
- [ ] Each nightly and weekly job passes the same ceiling.
- [x] `docs/standards/engineering.md` says the ceiling and where the longest jobs' time goes.

## Decisions

In the exploration's `decisions/`, answered on 2026-12-24:

- [Every job counts, what a change waits for first](../../explorations/ci-sharding/decisions/2026-12-24-every-job-counts-and-the-nights-come-second.md)
- [Each job's p95 is at most 300 seconds, forced runs too](../../explorations/ci-sharding/decisions/2026-12-24-each-jobs-p95-is-at-most-five-minutes.md)
- [Cheaper work first, then a split, on the free runners](../../explorations/ci-sharding/decisions/2026-12-24-cheaper-work-first-then-split-on-free-runners.md)
- [This work goes before the shared measured week](../../explorations/ci-sharding/decisions/2026-12-24-the-five-minute-work-goes-before-the-measured-week.md)
- [Runs are counted, not days](../../explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date.md) (2026-12-29): that week is no longer waited for

And on 2026-12-25:

- [A merge group that runs every check may start 41 jobs](../../explorations/ci-sharding/decisions/2026-12-25-a-merge-group-may-start-forty-one-jobs.md)
