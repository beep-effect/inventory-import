---
type: Decision
title: "A check on CI records too, one line a job"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, one line a job"
  - "No, workstation only"
recommended: "Yes, one line a job"
answer: "Yes, one line a job"
decides: goals/check-footprint#1
---

I chose that a check on GitHub's runner is recorded as one on the workstation is: each check job ends with one
"Recorded" line that says its wall time, CPU seconds and peak memory. The agent recommended the same.

Nothing else on CI changes: no width, no cache key, no job. The sampler costs about 1% of a CPU. The line gives
step 11 of [check-footprint](../../../goals/check-footprint/PLAN.md) (the merge queue) and any later question of
the runner's size a memory figure, where GitHub's own timings give none.

Turned down: recording on the workstation only.
