---
type: Decision
title: "The five-minute work goes first and the shared measured week starts after it"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "This first, the week after it"
  - "Measure first, then this"
  - "Drop the shared week"
recommended: "This first, the week after it"
answer: "This first, the week after it"
decides: goals/ci-plan#5
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date#the seven-day week that follows the first stage"
---

# The five-minute work goes before the measured week

## Question

`ci-plan`, `check-selection` and `check-relevance` each wait for a clean seven-day week that starts after the last CI
change. Two pull requests for them were open (#2352 and #2353). The five-minute work changes CI again, which restarts
that week. What goes first?

## Answer

Benjamin chose "This first, the week after it"; the agent recommended the same.

#2352 and #2353 land, the five-minute work is built on top of them, and the week starts once its first stage is in
`main`. The three goals close later, on the CI that stays. The same week is also evidence for the five minutes.

## Options

- **This first, the week after it.** One week, read once, on the final layout.
- **Measure first, then this.** CI would hold still for seven days and building would start around January 1.
- **Drop the shared week.** The three goals would be judged on a shorter sample, with weaker evidence.

## Reversing it

A new answered decision that starts the week on the CI of that day.
