---
type: Decision
title: A read in the workflow pilot returns the last committed snapshot
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Return the last committed snapshot. Draft describes recorded history and cannot authorize action. This also lets an action read its own run without waiting on itself."
  - "Require a settled read that waits for the send to finish. This avoids a stale answer but needs a rule for reads from inside the action."
  - "Require a visible pending status alongside the last committed state. This tells callers when to wait and would need a separate API change."
recommended: "Return the last committed snapshot. Draft describes recorded history and cannot authorize action. This also lets an action read its own run without waiting on itself."
answer: "Return the last committed snapshot. Draft describes recorded history and cannot authorize action. This also lets an action read its own run without waiting on itself."
decides: goals/workflow-counterexamples#3
---

# A read in the workflow pilot returns the last committed snapshot

## Question

In the [one-send example](../../../goals/workflow-counterexamples/history/2026-12-16-pending-read.md),
the recipient had seen final approval and notification was still running. What should a read promise?

## Answer

Return the last committed snapshot. Draft describes recorded history and cannot authorize action.
The pilot expects Draft with no steps during the hold and Approved with one step after success.

## Rationale

Benjamin chose the recommended option. An action can read its own run without waiting on
itself. A settled read could block that action indefinitely. A pending flag could inform a
caller that work is underway, but would require a separate API change. The pilot needs no
change to the production runner. The frozen search recorded the read before this decision.

## How to reverse

Decide on a separate read contract and replay the same hold with an external reader and an
action reading its own run. Preserve the original observations.
