---
type: Decision
title: "check-selection builds on ci-plan and keeps only what ci-plan lacks"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Build on ci-plan; keep only what it lacks"
  - "Fold it into ci-plan as added steps"
  - "Hold check-selection until ci-plan's verdict"
recommended: "Build on ci-plan; keep only what it lacks"
answer: "Build on ci-plan; keep only what it lacks"
---

# check-selection builds on ci-plan

## Question

While this packet's questions were asked, [ci-sharding](../../ci-sharding/README.md) landed on `main` and graduated
to the goal [ci-plan](../../../goals/ci-plan/SPEC.md), started, with the decision
[this packet owns CI](../../ci-sharding/decisions/2026-12-05-this-packet-owns-ci.md). ci-plan holds three things this
packet's goal also listed: the census, the forced run moved to the merge group with the push to `main` replaying,
and a plan job that allocates only the partitions a change reaches. How does check-selection relate to it?

## Answer

Benjamin chose "Build on ci-plan; keep only what it lacks"; the agent recommended the same (dialog, 2026-12-05).

check-selection builds none of the three. It uses ci-plan's:

| This packet decided | ci-plan holds | What check-selection does |
| --- | --- | --- |
| A "before" and an "after" week | `bun run beep ci census` and its baseline (step 1) | reads the census; adds the counts it lacks (billed job-minutes and runs started for each merged pull request, time by class) |
| [The merge group proves and main replays](2026-12-05-the-merge-group-proves-and-main-replays.md), and [the group writes the cache](2026-12-05-the-merge-group-writes-the-shared-cache.md) | [the merge group forces and writes](../../ci-sharding/decisions/2026-12-05-the-merge-group-forces-and-writes.md) (step 2) | nothing; the group runs its planned partitions forced, as decided there |
| [The first job writes a plan](2026-12-05-the-first-job-writes-a-plan-and-only-planned-jobs-start.md) | [a plan job and a partition table](../../ci-sharding/decisions/2026-12-05-a-plan-job-and-a-partition-table.md), on every event (step 3) | nothing; the plan is `CiPlan`, and a merge group is selected by it |

What check-selection keeps, because ci-plan does not have it:

- the nightly forced run of everything on `main`, and a red night as `main` red;
- the laws a change touches running in the plan's stage, before the heavy jobs start;
- laws by input and by file;
- the narrower run-everything list;
- the local commands running the first stage only, which reverses ci-plan's non-goal "no change to what the
  pre-push hook covers" in this goal, not in ci-plan;
- the pull request's marks, computed from ci-plan's plan.

Its steps wait on ci-plan's steps 2 and 3. Both sets of targets stand: ci-plan's 15 minutes at p95 on every event,
and this packet's median of 10 and p90 of 20 for a code pull request, 3 minutes for documents and billed
job-minutes halved.

## Options

- **Build on ci-plan; keep only what it lacks.**
- **Fold it into ci-plan as added steps.** One plan; ci-plan grows past sharding and stays open longer.
- **Hold check-selection until ci-plan's verdict.** The goal is not opened until ci-plan's census says what is
  still missed.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one moves the steps not yet begun into ci-plan.
