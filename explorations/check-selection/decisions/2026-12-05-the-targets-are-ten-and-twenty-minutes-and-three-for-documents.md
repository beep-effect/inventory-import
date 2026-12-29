---
type: Decision
title: "The targets: a code change certain in 10 minutes at the median and 20 at p90, a documents change in 3"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Code p50 10 / p90 20 min; documents 3"
  - "Match beep-effect's measured numbers"
  - "No number until a week is measured"
recommended: "Code p50 10 / p90 20 min; documents 3"
answer: "Code p50 10 / p90 20 min; documents 3"
superseded_by:
  - "explorations/check-selection/decisions/2026-12-24-report-the-missed-cost-target-and-judge-the-week-by-speed#the requirement to halve billed job-minutes per merged pull request"
  - "explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date#measured over a week of real runs"
---

# The targets are ten and twenty minutes, and three for documents

## Question

What says this worked? On 2026-12-05 a green code pull request took a median 39.6 minutes and a p90 of 82.4 from
push to both required gates, a documents-only run 6 to 12 minutes, a code run billed a median 48 job-minutes, and
5.1 runs started for each merged pull request
([research 02](../research/02-what-this-repository-runs-today.md), "Time to certainty and cost by class").

## Answer

Benjamin chose "Code p50 10 / p90 20 min; documents 3"; the agent recommended the same (dialog, 2026-12-05).

- Time to certainty is the time from a push to both required gates reporting, on a pull request.
- A code change: a median of 10 minutes and a p90 of 20. A documents-only change: 3 minutes, the standing decision
  of 2026-11-29.
- Measured over a week of real runs, never one day.
- Billed job-minutes for each merged pull request are reported beside it and halved.

## Options

- **Code p50 10 / p90 20 min; documents 3.** Ten minutes is beep-effect's own programme target.
- **Match beep-effect's measured numbers.** Code under about 21 minutes, documents about 6: similar, not better.
- **No number until a week is measured.** 2026-12-05 was a heavy day with `main` red for part of it; this delays the
  brief by a week.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one sets other numbers.
