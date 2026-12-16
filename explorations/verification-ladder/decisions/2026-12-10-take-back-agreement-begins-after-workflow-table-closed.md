---
type: Decision
title: "take-back-agreement begins after workflow-table closed"
date: 2026-12-10
state: answered
chose: orchestrator
asked: delegated
options:
  - "Begin it now"
  - "Keep holding it"
recommended: "Begin it now"
answer: "Begin it now"
supersedes:
  - explorations/verification-ladder/decisions/2026-12-10-take-back-agreement-waits-behind-workflow-table
decides: goals/take-back-agreement
---

# take-back-agreement begins after workflow-table closed

The orchestrator chose, under Benjamin's delegation while he is away (to about 2026-12-14); the agent recommended
the same.

## Question

The goal was held behind `goals/workflow-table`
([decision](2026-12-10-take-back-agreement-waits-behind-workflow-table.md)) because 28 goals were active against the
cap of 26. On the evening of 2026-12-10 `workflow-table` and `data-table` both printed `goals done … complete`, and
`main` held 26 active goals. May the goal begin?

## Answer

It begins now, at step 1. Step 2, the choice between saying the split on the Result step and mending it, goes to the
orchestrator as a delegated decision while Benjamin is away.

## Rationale

The hold's two reasons are gone: workflow-table has closed, and the count is within the cap
([decision](../../ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md)).

## How to reverse

A new decision that holds the goal again; what step 1 recorded stays.
