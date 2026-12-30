---
type: Decision
title: "On main's run after the merge queue, jobs that only fetch stored results share runners, those that otherwise run alone too"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, when every result is there"
  - "Only jobs with no reason to be alone"
  - "No packing"
recommended: "Yes, when every result is there"
answer: "Yes, when every result is there"
decides: goals/check-relevance
governs:
  - packages/tooling/tool/cli/src/commands/Check/CiPartitions.data.ts
---

# Jobs that only fetch results share runners on main

## Question

On main's run after the merge queue, may jobs that only fetch stored results share a few machines, including the jobs
that otherwise run alone? On run 52626671125, 26 of 39 jobs took 70 seconds or less. Sharing saves about 220 of 6,063
billed minutes, and none of 253 jobs had lost a result.

## Answer

I chose "Yes, when every result is there"; the agent recommended the same.

This adds a case to [short work is packed by weight](2026-12-05-short-work-is-packed-by-weight.md), which stands: a
recorded reason keeps a task alone wherever the task does its work. Pull requests, merge groups, the night and any other
push are packed as before.

## Options

- **Yes, when every result is there.** The plan first checks that all of a job's results are stored. One missing gives
  that job its own machine, as today. Every check still counts, and a red one is still named. If a result is lost in the
  minutes between, the shared job does the work itself and takes longer, perhaps 17 minutes.
- **Only jobs with no reason to be alone.** The jobs with a recorded reason keep their own machines.
- **No packing.** Every job starts as it does now.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one. The plan then stops asking which results are stored, and main's run
after the queue is packed as any other.
