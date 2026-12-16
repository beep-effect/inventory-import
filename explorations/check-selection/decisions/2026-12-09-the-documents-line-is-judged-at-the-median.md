---
type: Decision
title: "The documents line is judged at the median"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
decides: goals/check-relevance
options:
  - "At the median"
  - "At p90"
  - "Every one"
recommended: "At the median"
answer: "At the median"
---

# The documents line is judged at the median

## Question

[The line](2026-12-09-done-is-under-ten-percent-of-billed-minutes-irrelevant.md) says a documents-only change
costs at most 5 billed minutes from its push to `main`. How is a week judged against it?

## Answer

Benjamin chose "At the median"; the agent recommended the same (dialog, 2026-12-09).

Half the week's documents-only changes cost 5 billed minutes or less, as check-selection's own targets are
medians.

## Rationale

At p90, repeated pushes and reruns would have to be cheap too, which is check-selection's subject (runs cancelled
by a newer push). "Every one" fails a week on one rerun of a flaky job.

## How to reverse it

A new decision that names another point of the week's distribution; the report prints the median and the p90
either way.
