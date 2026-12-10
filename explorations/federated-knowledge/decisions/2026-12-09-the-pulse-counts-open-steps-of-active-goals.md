---
type: Decision
title: "The pulse counts open steps of active goals"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Steps of goals not yet complete whose plan status is not done or dropped."
  - "Every step of every plan in the repository."
  - "Only steps that already have a publication."
recommended: "Steps of goals not yet complete whose plan status is not done or dropped."
answer: "Steps of goals not yet complete whose plan status is not done or dropped."
---

# The pulse counts open steps of active goals

The orchestrator chose under Benjamin's overnight delegation (thread `a5ca845d-8446-4dad-8dbd-83dc689acd91`); the agent recommended the same.

## Question

Which steps should the pulse (`GetPulse`) count?

## Answer

`GetPulse` counts the steps of goals not yet complete whose plan status is neither `done` nor `dropped`.

## Rationale

Active open steps are the live work set where blockers matter, without diluting the counts with finished goals or
hiding unreviewed active steps ([design spine](../design/00-spine.md#every-read)).

## How to reverse

A new decision that changes the step filter in `PlanSteps.port.ts` and `GetPulse`.
