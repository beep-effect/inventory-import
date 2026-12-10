---
type: Decision
title: "A local run's time is its task time only"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#1
options:
  - "Task time only"
  - "Spread wall time as CI does"
recommended: "Task time only"
answer: "Task time only"
---

# A local run's time is its task time only

## Question

A local check run has no billed minutes. `ci relevance` prints its task time: the minutes its turbo tasks ran, the
tasks running at one moment sharing it equally, as
[a job's minutes are shared](2026-12-09-a-jobs-minutes-are-shared-equally-among-the-tasks-running.md). In CI a job's
time outside its tasks (setup, install) is spread over its tasks in the same proportions. Should a local run's time
outside its turbo tasks count too?

## Answer

Benjamin chose "Task time only"; the agent recommended the same (dialog, 2026-12-09).

A local run's time is the time its turbo tasks ran, judged task by task. The run's time on the clock is printed beside
it and never shared among its tasks.

## Rationale

[Objective 2](../../../goals/check-relevance/SPEC.md#objective) names the local task time a change could not fail. A
local run's time outside turbo is the laws, the change's read and waiting for memory, which no task's inputs decide;
spread over the tasks, it would be judged by rules that do not read it.

## Rejected

"Spread wall time as CI does": the local share would match CI's in form, but a waiting run or a slow law would raise
the minutes counted against tasks that did not cause them.

## How to reverse it

A new decision; the local run's rule passes its wall time to the report's `billedShares` in place of `overlapShares`,
and the wall time is already in each row.
