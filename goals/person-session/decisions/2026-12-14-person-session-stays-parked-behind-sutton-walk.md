---
type: Decision
title: "Person session stays parked behind the Sutton walk"
date: 2026-12-14
state: superseded
chose: benjamin
asked: dialog
options:
  - "Keep person-session parked behind the Sutton walk"
  - "Unpark person-session and run it ahead of the Sutton walk"
  - "Park person-session indefinitely without tying it to Sutton"
recommended: "Keep person-session parked behind the Sutton walk"
answer: "Keep person-session parked behind the Sutton walk"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped"
---

# Person session stays parked behind the Sutton walk

## Question

[Step 1](../PLAN.md) of `goals/person-session` (Benjamin's live session watching an operations person run the importer on a real spreadsheet) is currently parked behind the Sutton customer map's signed-in walk per [the December 9 decision](./2026-12-09-the-operations-session-follows-the-sutton-walk.md). Should `person-session` keep that ordering, run ahead of the Sutton walk now, or be parked indefinitely without tying it to Sutton?

## Answer

Keep person-session parked behind the Sutton walk. Benjamin chose; the agent recommended the same, reaffirming [the December 9 ordering](./2026-12-09-the-operations-session-follows-the-sutton-walk.md).

## Rationale

Letting the Sutton customer map walk uncover flow and screen defects first ensures the live operations person's hour focuses on genuine usability gaps rather than issues automated/agent walkthroughs already catch.

- **Rejected — Unpark ahead of Sutton / Park indefinitely without Sutton tie:** Either spends an operator's live session before the customer map walk completes or removes the concrete trigger that resumes the goal.

## How to reverse

Record a new decision unparking Step 1 ahead of the Sutton walk or scheduling a date directly.
