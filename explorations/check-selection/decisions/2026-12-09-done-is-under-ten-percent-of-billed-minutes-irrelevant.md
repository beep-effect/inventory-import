---
type: Decision
title: "Done is under ten percent of billed minutes irrelevant, and five minutes for a documents change"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance
options:
  - "Under 10% irrelevant"
  - "Under 5% irrelevant"
  - "Zero, exceptions by name"
recommended: "Under 10% irrelevant"
answer: "Under 10% irrelevant"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date#read over a week of merged pull requests"
---

# Done is under ten percent of billed minutes irrelevant, and five minutes for a documents change

## Question

What number says [check-relevance](../../../goals/check-relevance/SPEC.md) is done? A command reports, for each
merged pull request, the billed minutes spent in jobs and tasks whose declared inputs the change did not touch; the
planning job is not counted.

## Answer

Benjamin chose "Under 10% irrelevant"; the agent recommended the same (dialog, 2026-12-09).

Over a week of merged pull requests, at most 10% of billed minutes are irrelevant, and a documents-only change
costs at most 5 billed minutes from its push to `main`, the merge queue included. On 2026-12-09 a documents-only
change cost about 90 ([report 05](../research/05-what-twenty-merged-pull-requests-ran.md)).

## Rationale

5% likely needs tests selected by file, which Benjamin did not choose
([decision](2026-12-09-a-change-runs-only-the-tasks-whose-inputs-it-touches.md)). "Zero, exceptions by name" gives
no number to compare a week with.

## How to reverse it

A new decision with another line; the report's command does not change.
