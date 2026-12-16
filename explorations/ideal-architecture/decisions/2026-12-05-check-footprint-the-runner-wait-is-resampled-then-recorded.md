---
type: Decision
title: "CI's runner wait is measured again in ordinary use, and recorded as missed if it still misses"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Resample, then record"
  - "Fewer jobs per run"
  - "Drop the wait target"
recommended: "Resample, then record"
answer: "Resample, then record"
decides: goals/check-footprint#11
---

I chose that the second half of the goal's CI line, a job waits under a minute for a runner at the median while the
merge queue is busy, is measured again over ten fresh pull request runs while the queue is busy in ordinary use, not
during a drain. If the median is still over a minute, the line is recorded as missed, with its numbers and its cause,
and the goal closes with that half shown as missed rather than ticked. The agent recommended the same.

The first sample, 130 jobs of ten runs taken while 29 pull requests drained through the queue, waited 13 minutes 36
seconds at the median ([the merge queue](../../../goals/check-footprint/history/2026-12-05-merge-queue.md#ten-pr-runs-during-the-five-group-queue)).
Even the first job of each run waited 5 to 15 minutes, before any part of the run had a runner: the wait is the
account's cap on runners at once, not the workflow. The replay half of the line is met (48.4% against 25%).

Turned down: merging CI's 13 direct jobs into fewer so that a run needs fewer runners at once, which is work of its
own and would hold the goal open for it; and striking the wait target, which would hide a number the goal set out to
move. More runners would take a paid plan, which stays mine.
