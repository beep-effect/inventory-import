---
type: Decision
title: "No goal waits for a date: runs are counted, not days"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
options:
  - "Count runs, not days"
  - "Recorded runs only"
  - "Drop the measurements"
recommended: "Count runs, not days"
answer: "Count runs, not days"
supersedes:
  - "explorations/check-selection/decisions/2026-12-05-the-targets-are-ten-and-twenty-minutes-and-three-for-documents#measured over a week of real runs"
  - "explorations/check-selection/decisions/2026-12-09-done-is-under-ten-percent-of-billed-minutes-irrelevant#read over a week of merged pull requests"
  - "explorations/check-selection/decisions/2026-12-09-the-before-reading-is-three-whole-days#the after reading on the same weekdays a week or more later"
  - "explorations/check-selection/decisions/2026-12-15-split-dec-17-back-pressure-and-dec-22-ci-verdict#the three CI goals are judged on one clean seven-day week"
  - "explorations/check-selection/decisions/2026-12-24-report-the-missed-cost-target-and-judge-the-week-by-speed#the speed targets are read over a full week"
  - "explorations/check-selection/decisions/2026-12-25-leave-the-schema-ownership-hint-to-ci#the hint can come back only after January 8"
  - "explorations/check-selection/decisions/2026-12-26-similar-code-is-reported-at-night-and-blocks-nothing#it is built only after the CI week ends"
  - "explorations/ci-sharding/decisions/2026-12-05-fifteen-minutes-at-p95#measured over a week"
  - "explorations/ci-sharding/decisions/2026-12-10-step-5-waits-for-the-seven-day-green-window#the seven-day green window"
  - "explorations/ci-sharding/decisions/2026-12-24-the-five-minute-work-goes-before-the-measured-week#the seven-day week that follows the first stage"
---

# No goal waits for a date: runs are counted, not days

## Question

You want no dates. What should prove those goals instead?

Benjamin had written in chat the same day:

> I don't want to put "dates" like 18 January, 3 January, 9 January on any goals I don't want anything delaying the
> completion of our goals.

## Answer

Benjamin chose "Count runs, not days"; the agent recommended the same (dialog, 2026-12-29).

- A goal is judged on the runs already recorded, plus a fixed number of new runs where a change needs them: at least 20.
- Full proof runs started back to back replace the seven nights.
- The freeze on the 11 files of the edit checks is lifted now.
- The targets stay the same. A goal that misses its target gets fixed, not closed.

## What it changes

| Goal | What it waited for | What proves it now |
| --- | --- | --- |
| [reference-grade](../../../goals/reference-grade/SPEC.md) | seven nights in a row | seven full proof runs started back to back |
| [back-pressure](../../../goals/back-pressure/SPEC.md) | two measured weeks and a freeze | recorded calls and refusals, and at least 20 new ones of the version judged |
| [check-selection](../../../goals/check-selection/SPEC.md) | a full week | recorded runs, and at least 20 new runs of each class |
| [check-relevance](../../../goals/check-relevance/SPEC.md) | a week of merged pull requests | recorded merges, and at least 20 new ones |
| [ci-plan](../../../goals/ci-plan/SPEC.md) | a week with `main` green | recorded runs, and at least 20 answered runs of each event |
| [verification-evidence](../../../goals/verification-evidence/SPEC.md) | two seven-day windows | two sets of at least 20 runs each |

[five-minute-jobs](../../../goals/five-minute-jobs/SPEC.md) already counts at least 20 answered runs of each event.
The third column is the agent's application of the answer to each goal. The `SPEC.md` of the goal holds the exact line.

Only the waiting changes in the decisions this one names. Their numbers, their order and the rule that overflow runners
are asked of Benjamin with a census stay.

## Rejected

- "Recorded runs only"
- "Drop the measurements"

## Reversing it

A new answered decision that gives a goal a measured period again.
