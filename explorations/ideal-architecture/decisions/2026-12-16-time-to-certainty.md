---
type: Decision
title: "Time to certainty starts at the edit"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "When the agent has evidence for the change it made, including behavior and compliance. Keep CI timing and the first useful refusal as narrower measures."
  - "At each named level of verification, as in Beep Effect. The agent states separately when it knows the local check, behavior test and merge checks passed."
  - "Only when all required checks pass on the proposed merge. That gives every change one comparable finish line."
recommended: "When the agent has evidence for the change it made, including behavior and compliance. Keep CI timing and the first useful refusal as narrower measures."
answer: "When the agent has evidence for the change it made, including behavior and compliance. Keep CI timing and the first useful refusal as narrower measures."
---

# Time to certainty starts at the edit

## Question

When can an agent say it knows a change is correct? An edit hook can repair an import while a workflow still
gives the wrong result.

## Answer

Benjamin chose the first option on the agent's recommendation. Time to certainty starts when the agent makes
a change. It ends when the agent has evidence that the change does what was intended and complies with the
repository's rules. Time spent correcting a mistake and checking the result counts.

## Rationale

A refusal identifies work the agent still has to do. A clean lint run can settle the spelling of an import.
The [workflow comparison](../../../goals/verification-evidence/history/2026-12-15-service-agreement.md)
shows why a corrected submission also needs a test of what both runners do.

Keep the [CI interval](../../check-selection/decisions/2026-12-05-the-targets-are-ten-and-twenty-minutes-and-three-for-documents.md)
and the [wait for a refusal](../../check-selection/decisions/2026-12-10-back-pressure-is-measured-from-the-write-to-the-refusal.md)
as separate measures. Their targets and the required checks stay in force.

- A separate finish for each check leaves the question of the whole change unanswered.
- A single merge verdict misses evidence a change may need outside CI, such as what a person saw after an import.

## Reversing it

Record a new decision naming the evidence that stops the clock and which existing measures it changes.
