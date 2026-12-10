---
type: Decision
title: "take-back-agreement waits behind workflow-table"
date: 2026-12-10
state: superseded
chose: orchestrator
asked: delegated
options:
  - "Begin it now"
  - "Hold it behind workflow-table"
  - "Begin only step 1"
recommended: "Begin it now"
answer: "Hold it behind workflow-table"
superseded_by:
  - "explorations/verification-ladder/decisions/2026-12-10-take-back-agreement-begins-after-workflow-table-closed"
---

# take-back-agreement waits behind workflow-table

The orchestrator chose against the recommendation, under Benjamin's delegation while he is away (to about 2026-12-14).

## Question

The packet has graduated, and its only next step is the goal
[take-back-agreement](../../../goals/take-back-agreement/SPEC.md), seeded and not begun. New goals go one in, one out
([decision](../../ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md)): a goal is
launched only when an active goal has closed, and active goals never number more than 26. On 2026-12-10 `main` held 28
goals with `status: active`, both new seeds counted, and three goals had closed that day (account-pool,
check-footprint, quickbooks-online-driver). May take-back-agreement begin now?

## Answer

It is held behind `goals/workflow-table`, as its SPEC says. It begins when workflow-table has closed and the count of
active goals is under the cap; the orchestrator restarts the work then.

## Rationale

With 28 goals active, the count is over the cap even after the day's three closures, and the goal's own SPEC says it
waits for workflow-table, which is being built now (steps 0 and 4). Starting it would go against both records. The
recommendation, to count one of the day's closures as its slot, read the rule's "an active goal has closed" without
the cap.

Rejected: begin it now (breaks the cap and the SPEC); begin only step 1 (step 1 is the goal's own work, put on a
fresh stack, so it begins the goal as much as the rest does).

## How to reverse

A new decision that begins the goal, once the count is under 26 or the cap is changed by a decision in the
ideal-architecture packet.
