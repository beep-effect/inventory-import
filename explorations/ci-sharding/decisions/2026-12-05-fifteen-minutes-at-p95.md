---
type: Decision
title: "The target: a push's required check answers within 15 minutes at p95 over a week, queue time counted"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "15 minutes"
  - "10 minutes"
  - "20 minutes"
recommended: "15 minutes"
answer: "15 minutes"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-no-goal-waits-for-a-date#measured over a week"
---

# Fifteen minutes at p95

## Question

What number says the CI wait is fixed, measured from a push to the required check's answer at p95 over a week, queue
time counted?

## Answer

Benjamin chose "15 minutes"; the agent recommended the same (dialog, 2026-12-05).

## Options

- **15 minutes.** A quiet run is nine to ten minutes already, so it leaves about five for the queue. It forces the
  burst to be fixed without asking for every job to be cut again.
- **10 minutes.** Every job under about seven minutes (six jobs cut again) and almost no queue in a burst, which
  almost certainly means paid overflow runners.
- **20 minutes.** beep-effect's charter, word for word (`goals/ci-lane-economics/SPEC.md` there). Met by the burst
  fix alone.

Recommended: the first ([research 01](../research/01-where-the-time-goes.md)).

## Reversing it

A new answered decision that supersedes this one. The number is read by the census that judges the goal, so changing
it changes no workflow.
