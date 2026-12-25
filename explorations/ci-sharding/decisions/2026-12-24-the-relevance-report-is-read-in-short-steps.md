---
type: Decision
title: "The relevance report is read in short steps and says when it is unfinished"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Rebuild in short steps"
  - "Cover fewer days"
  - "Switch it off for now"
recommended: "Rebuild in short steps"
answer: "Rebuild in short steps"
decides: goals/five-minute-jobs#3
supersedes:
  - "explorations/check-selection/decisions/2026-12-15-weekly-relevance-warms-cache-nightly#the budget of 800 calls"
---

# The relevance report is read in short steps and says when it is unfinished

## Question

The nightly relevance job printed no report on any of the nine nights read, 16 to 24 December, and was never red. On
four of them it stopped at its budget of 800 calls, and on the last three it was killed for memory (exit 137). The
`check-relevance` goal needs the report for its measured week. What happens to it? [The groundwork](../../../goals/five-minute-jobs/history/2026-12-24-where-the-nights-time-goes.md) holds the measurements.

## Answer

Benjamin chose "Rebuild in short steps"; the agent recommended the same.

The report still covers seven days and stays advisory. It is timed once on main first, since #2352 may have cured the
slowness. Its reads are made cheaper, one listing of the window serves every step, and the steps run one after another,
each under a limit on the whole command's time. That limit takes the place of the 800-call budget, within GitHub's
hourly limit. A step that is stopped or killed is shown as unfinished and never as a green report.

## Options

- **Rebuild in short steps.** Cheaper reads, a few short jobs one after another, and a plain word when it did not finish.
- **Cover fewer days.** One job over a shorter window. The measured week would be pieced together from several reports.
- **Switch it off for now.** No report until `check-relevance` rebuilds it, and none for its measured week.

## Reversing it

A new answered decision that brings back one job or a call budget.
