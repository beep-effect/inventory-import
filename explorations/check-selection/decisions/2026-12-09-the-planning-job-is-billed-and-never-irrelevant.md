---
type: Decision
title: "The planning job is billed and never irrelevant"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance#0
options:
  - "Count it, never irrelevant"
  - "Keep it out of billed minutes"
recommended: "Count it, never irrelevant"
answer: "Count it, never irrelevant"
---

# The planning job is billed and never irrelevant

## Question

The planning job is a runner every change pays for. The goal says it never counts as irrelevant. Does its time
count in billed minutes, and so in [the line](2026-12-09-done-is-under-ten-percent-of-billed-minutes-irrelevant.md)
that a documents-only change bills at most 5 minutes?

## Answer

Benjamin chose "Count it, never irrelevant"; the agent recommended the same (dialog, 2026-12-09).

Its minutes are in every billed total and in the documents-only line, printed in a column of their own, and never
among the irrelevant minutes.

## Rationale

The 5-minute line then says what a documents change really bills. Left out, the line excludes about a minute a run
that is still paid, and is easier to meet than the cost it stands for.

## How to reverse it

A new decision; the report's rule for a job with the `Planning` verdict is one line, and the totals of earlier
weeks change by the planning column they already print.
