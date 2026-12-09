---
type: Decision
title: "A job's minutes are shared equally among the tasks running"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#0
options:
  - "Equal shares while running"
  - "Turbo time only"
  - "By each task's duration"
recommended: "Equal shares while running"
answer: "Equal shares while running"
---

# A job's minutes are shared equally among the tasks running

## Question

`bun run beep ci relevance` counts billed minutes by task, but GitHub bills a job, not a task. How is one job's
billed time shared among the turbo tasks it ran? A job billed 12 minutes may spend 3 of them on setup and install,
and its tasks run side by side.

## Answer

Benjamin chose "Equal shares while running"; the agent recommended the same (dialog, 2026-12-09).

At each moment the tasks then running share the time equally, and the job's time outside its tasks (setup,
install) is split in the same proportions. A job where no task was relevant is therefore irrelevant whole.

## Rationale

It adds up to what the job cost, and a runner started for nothing reads as nothing gained. "Turbo time only" counts
setup and install as relevant always, so a wasted runner still shows about 3 relevant minutes. "By each task's
duration" ignores that tasks overlap, so long tasks beside others weigh more than the runner time they took.

## How to reverse it

A new decision that names another rule; only `billedShares` in the report's rules changes with it, and earlier
weeks are read again from the kept times.
