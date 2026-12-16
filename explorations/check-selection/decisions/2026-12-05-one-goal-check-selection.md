---
type: Decision
title: "The packet graduates to one goal, check-selection"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "One goal, check-selection"
  - "Three goals"
recommended: "One goal, check-selection"
answer: "One goal, check-selection"
---

# One goal, check-selection

## Question

Does the packet graduate to one goal of seven steps, or to several goals?

## Answer

Benjamin chose "One goal, check-selection"; the agent recommended the same (dialog, 2026-12-05).

One SPEC holds the targets as its acceptance and one PLAN holds the steps in
[the decided order](2026-12-05-proof-once-is-the-first-slice.md). The goal stays open across the two measured
weeks, so `bun run beep goals done check-selection` prints complete only when the numbers are met.

## Options

- **One goal, check-selection.**
- **Three goals.** `proof-once`, `planned-runs` and `scoped-laws`, each closed on its own; the targets would belong
  to no single goal.

Recommended: the first.

## Reversing it

A new answered decision that supersedes this one moves steps not yet begun to a goal of their own.
