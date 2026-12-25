---
type: Decision
title: "Fallow's catalog sample keeps its size and is split"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Same sample, split"
  - "Smaller rotating sample"
  - "Only what changed"
recommended: "Same sample, split"
answer: "Same sample, split"
decides: goals/five-minute-jobs#3
governs:
  - packages/tooling/tool/cli/src/commands/Ci/FallowGroups.data.ts
  - packages/tooling/tool/cli/src/commands/Ci/FallowMutation.task.ts
---

# Fallow's catalog sample keeps its size and is split

## Question

Fallow's nightly mutation sample of the catalog's domain answers about 2,500 edits in one job of about 49 minutes. It
reports and never fails. How does it get under five minutes? [The groundwork](../../../goals/five-minute-jobs/history/2026-12-24-where-the-nights-time-goes.md) holds the measurements.

## Answer

Benjamin chose "Same sample, split"; the agent recommended the same.

The sources are dealt into fixed groups, each with saved results of its own, and a check refuses a source file in no
group. The jobs stay in Fallow's own nightly and start a few at a time, so they leave runners for merge groups. The
usage domain's sample is split the same way, into three.

## Options

- **Same sample, split.** About 27 jobs near 215 seconds, estimated, a few at a time. It keeps about the same number of edits a night.
- **Smaller rotating sample.** About 17 jobs and 400 edits a night, a sweep in about a month. A turn's saved results would be gone before it comes round, and one file is longer than one job.
- **Only what changed.** A few jobs. Unchanged code is never sampled again.

## Reversing it

A new answered decision that shrinks the sample or changes what it reads.
