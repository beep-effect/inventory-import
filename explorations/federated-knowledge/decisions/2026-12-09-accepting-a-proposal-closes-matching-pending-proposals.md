---
type: Decision
title: "Accepting a proposal closes matching pending proposals"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Close proposals with the same state and reason as \"Already published\" in the same commit; leave the rest open, marked Behind — fewer touches without bulk accept."
  - "Leave all other proposals on the row open, marked Behind, so each gets its own ruling."
  - "Close all other proposals on the row in the same commit."
recommended: "Close proposals with the same state and reason as \"Already published\" in the same commit; leave the rest open, marked Behind — fewer touches without bulk accept."
answer: "Close proposals with the same state and reason as \"Already published\" in the same commit; leave the rest open, marked Behind — fewer touches without bulk accept."
---

# Accepting a proposal closes matching pending proposals

The orchestrator chose under Benjamin's overnight delegation (thread `a5ca845d-8446-4dad-8dbd-83dc689acd91`); the agent recommended the same.

## Question

When I accept one proposal on a queue row, what happens to the row's other pending proposals?

## Answer

Other pending proposals on the same work item that claim the same `state` and full dependency `reason` (including
its target, such as the specific pull request number, goal, step, decision or check) close in the same commit as
`Rejected` with return reason `AlreadyPublished`. Proposals claiming a different `state`, reason code or target
remain pending and are marked `Behind` until ruled on individually.

## Rationale

When several sessions propose the same blocker, accepting one clears the duplicate queue rows without bulk-accepting
different claims or leaving redundant touches behind ([design spine](../design/00-spine.md#open-for-benjamin)).

## How to reverse

A new decision that leaves all other pending proposals open as `Behind`, or closes every pending proposal on the
item on accept.
