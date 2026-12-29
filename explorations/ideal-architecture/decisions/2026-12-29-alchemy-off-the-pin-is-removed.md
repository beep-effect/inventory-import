---
type: Decision
title: "The goal alchemy-off-the-pin is removed"
date: 2026-12-29
state: answered
chose: benjamin
asked: chat
decides: goals/alchemy-off-the-pin
options:
  - "Remove the goal"
  - "Keep the goal"
recommended: "Remove the goal"
answer: "Remove this goal"
supersedes:
  - "goals/reference-grade/decisions/2026-12-03-the-way-out-of-the-alchemy-pin-is-a-goal-run-after-reference-grade"
  - "decisions/2026-12-15-hold-back-pressure-commit-record-and-alchemy-off-the-pin#alchemy-off-the-pin runs after reference-grade"
  - "decisions/2026-12-15-launch-reference-grade-and-hold-alchemy-off-the-pin#alchemy-off-the-pin is held until reference-grade is done"
  - "explorations/ideal-architecture/decisions/2026-12-10-the-off-pin-move-waits-for-a-release-that-reads-the-v11-store#the off-pin lane lands on a later release"
---

# The goal alchemy-off-the-pin is removed

## Question

What happens to [alchemy-off-the-pin](../../../goals/alchemy-off-the-pin/SPEC.md), the goal that replaces the pinned
Alchemy build with npm's releases?

## Answer

Benjamin wrote about this goal in chat on 2026-12-29:

> Remove this goal

No options were put to him. An agent wrote the two labels and the recommendation above afterwards, for the record.

## What follows

- The goal's status is `dropped`. Its folder stays, because it holds answered decisions and history.
- The repository keeps the pin in `vendor/alchemy`, with `alchemy:check` and `alchemy:repin`.
- [Alchemy stays repinned to `main`](../../../goals/alchemy-off-the-pin/decisions/2026-12-14-close-pr-1623-and-keep-alchemy-repinned-to-main.md)
  stands.

## Reversing it

A new answered decision that takes the goal up again.
