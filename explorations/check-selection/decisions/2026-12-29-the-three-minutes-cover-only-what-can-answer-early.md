---
type: Decision
title: "The three minutes cover only what can answer early"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
decides: goals/back-pressure#6
options:
  - "Only what can answer early"
  - "All late mistakes"
recommended: "Only what can answer early"
answer: "Only what can answer early"
supersedes:
  - "explorations/check-selection/decisions/2026-12-10-back-pressure-is-measured-from-the-write-to-the-refusal#the checks the 90th percentile is taken over"
---

# The three minutes cover only what can answer early

## Question

As it was asked:

The target is that nine in ten late mistakes are read within 3 minutes. Late means caught by a check that on
2026-12-10 only ran in CI. From 25 to 29 December there were 802:

- If all of them count, 617 (77%) have a recorded time from write to answer, so the target is missed.
- 119 of the 802 come from tests, builds and package lint, which never run before a push. Without those, 617 of 683
  (90.3%) have a recorded time, with nine in ten read within about 7 seconds. That passes by only two mistakes, so
  the final measurement could still miss.

Which mistakes should the 3 minutes cover?

## Answer

Benjamin chose "Only what can answer early"; the agent recommended the same (dialog, 2026-12-29).

The 90th percentile is taken over the late checks that can run before a push. A mistake one of those checks first
catches in CI counts as too late. The share only CI can catch is printed beside the number.

This narrows one part of the
[decision of 2026-12-10](2026-12-10-back-pressure-is-measured-from-the-write-to-the-refusal.md), which took the
measure over every check that then refused first in CI. The measure stays the time from the write to the refusal, and
the line stays a median of 40 seconds and a 90th percentile of 3 minutes. The question named only the 3 minutes, so
the median is still taken over every late check.

## What the 119 are

The question named tests, builds and package lint. The report's own list says otherwise, and was read again after the
answer:

| Checks | Refusals |
| --- | --- |
| Fallow similar code review | 73 |
| Fallow audit | 15 |
| Package checks where only tests failed | 14 |
| Slow tests | 13 |
| A model proof, a mutant sample, and the import series with the API reference | 3 |
| A package check where only lint failed | 1 |

None of them runs before a push, so the answer's rule leaves all 119 out. The two Fallow reviews decide the result:
with their 88 refusals counted, 617 of 771 (80%) have a recorded time and the target is missed.

Benjamin was asked again the same day with the right numbers, and chose that
[the Fallow reviews stay out of the three minutes](2026-12-29-the-fallow-reviews-stay-out-of-the-three-minutes.md).

## Rationale

Running tests and builds after every edit would make each edit slow. The cost is that late test and build failures no
longer count towards the target.

"All late mistakes" would count every mistake first caught in CI as too late. The goal would then stay open until nine
in ten are caught before the push, which means running some tests, builds or package lint earlier, and each edit or
push would take longer.

## How to reverse it

A new decision that takes the 3 minutes over every late mistake, written before the goal's closing measurement is
read.
