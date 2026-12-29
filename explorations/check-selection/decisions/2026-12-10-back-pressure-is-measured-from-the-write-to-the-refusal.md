---
type: Decision
title: "Back pressure is measured from the write to the refusal"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/back-pressure
options:
  - "Write to refusal"
  - "Push to first red job"
  - "Push to both gates"
recommended: "Write to refusal"
answer: "Write to refusal"
superseded_by:
  - "explorations/check-selection/decisions/2026-12-29-the-three-minutes-cover-only-what-can-answer-early#the checks the 90th percentile is taken over"
---

# Back pressure is measured from the write to the refusal

## Question

Benjamin asked on 2026-12-10 for a goal that makes the repository's back pressure ten times faster. Over the latest
30 failed pull-request runs of `ci.yml`, the first failing job answered a median of 6.3 minutes after the run was
made and 28.5 at the 90th percentile, 3.1 of the median spent waiting for a runner
([baseline](../../../goals/back-pressure/history/2026-12-10-baseline.md)). What does the goal measure?

## Answer

Benjamin chose "Write to refusal"; the agent recommended the same (dialog, 2026-12-10).

The measure is the time from a mistake being written to the agent reading its refusal, wherever the mistake is
caught: at the edit, the commit, the push or in CI. It is taken over the checks that today refuse first in CI. The
line is a median of 40 seconds and a 90th percentile of 3 minutes.

## Rationale

"Push to first red job" is simple to read from GitHub, but a hosted runner alone is waited for 3.1 minutes at the
median, so no ordering of jobs reaches a tenth of 6.3 minutes, and [ci-plan](../../../goals/ci-plan/SPEC.md) rules
out a runner pool. "Push to both gates" is what [check-selection](../../../goals/check-selection/SPEC.md) already
targets at a median of 10 minutes. Only the first measure rewards catching a mistake before it is pushed.

## How to reverse it

A new decision that names another measure and its line, written before the goal's "after" week is read.
