---
type: Decision
title: "A plan job publishes the run's matrix from a partition table in code; a job a change cannot reach takes no runner"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Plan job and partition table"
  - "Plan on pull requests only"
  - "Static matrix, as today"
recommended: "Plan job and partition table"
answer: "Plan job and partition table"
---

# A plan job and a partition table

## Question

How are jobs and shards allocated? Today all 13 jobs start a runner, install (about 25 s), ask `beep check profile`
and skip their work if the change cannot reach them. beep-effect has one plan job publish the matrix, so a job a
change cannot reach never takes a runner ([research 01](../research/01-where-the-time-goes.md)).

## Answer

Benjamin chose "Plan job and partition table"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **Plan job and partition table.** One `beep ci plan` job reads the change and a partition table in code, its
  weights from the turbo times CI already keeps, and publishes the matrix. Each allocated job re-derives the plan and
  fails if a partition with work was left out, so an unallocated partition is a stated skip and never a silent pass.
  One hop of about 40 s before work starts, on every event.
- **Plan on pull requests only.** Merge groups and pushes keep a static full matrix with no hop: two layouts to keep
  true.
- **Static matrix, as today.** More fixed halves, each asking for itself; every job still takes a runner to learn it
  has nothing to do.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one. The two required names are held by aggregate jobs either way, so
the ruleset does not change with it.
