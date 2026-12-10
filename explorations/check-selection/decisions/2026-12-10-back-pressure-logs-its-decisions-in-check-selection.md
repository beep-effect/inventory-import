---
type: Decision
title: "Back pressure logs its decisions in check-selection"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
decides: goals/back-pressure
options:
  - "check-selection"
  - "A new exploration"
recommended: "check-selection"
answer: "check-selection"
---

# Back pressure logs its decisions in check-selection

## Question

A goal's SPEC names in `from:` the exploration whose decisions it logs. Which exploration holds the decisions of
the goal [back-pressure](../../../goals/back-pressure/SPEC.md)?

## Answer

Benjamin chose "check-selection"; the agent recommended the same (dialog, 2026-12-10).

The goal is opened on Benjamin's request, without a brief, as
[check-relevance](../../../goals/check-relevance/SPEC.md) was, and its decisions are files of this folder.

## Rationale

"A new exploration" would suit a subject that grows past checks and CI, at the cost of a README and a brief before
the goal. This goal reads the plan and the census that [ci-plan](../../../goals/ci-plan/SPEC.md) and
[check-selection](../../../goals/check-selection/SPEC.md) built.

## How to reverse it

A new decision that opens `explorations/back-pressure` and names it in the goal's `from:`.
