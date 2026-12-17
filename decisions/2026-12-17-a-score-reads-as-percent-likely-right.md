---
type: Decision
title: "A model fix's score reads as a percent likely right, beside the guard's word"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#8
options:
  - "Percent likely right"
  - "In ten"
  - "Number only on hover"
recommended: "Percent likely right"
answer: "Percent likely right"
---

**Decision**

[The guard's word stands and the score is shown beside it](../explorations/alchemy-domain/BRIEF.md) (D45), but
how the score reads was not said. I chose the percent: a fix the guard calls Medium that TypeSafe scored 0.83 reads
"Medium · 83% likely right". The agent recommended the same.

**Answer**

The score is rounded to a whole percent and written "N% likely right" after the guard's word. A fix with no score
(scoring off, out of calls, or the call failed) shows the word alone.

**Why**

A percent is plain and exact. Rounding to tenths would hide detail, and a score only in a tooltip is easy to miss.
Nothing about the person's data changes: only what is shown.
