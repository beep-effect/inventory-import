---
type: Decision
title: "A final approval rules out a final denial in the pilot"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "In the pilot, declare which messages are final. A recipient may act on a final approval, so a later final denial for that decision violates the pilot rule. Leave real actions to their domains."
  - "Keep this example unresolved. Use it to test whether an agent asks the right question without inventing a rule."
  - "Make conflicting final outcomes a guarantee of the workflow runner itself. Take that requirement to the builder runtime before designing a repair."
recommended: "In the pilot, declare which messages are final. A recipient may act on a final approval, so a later final denial for that decision violates the pilot rule. Leave real actions to their domains."
answer: "In the pilot, declare which messages are final. A recipient may act on a final approval, so a later final denial for that decision violates the pilot rule. Leave real actions to their domains."
---

# A final approval rules out a final denial in the pilot

## Question

What can the recipient of an approval rely on in the pilot?

## Answer

Declare finality in the test catalogue's description of the example. A recipient can act on a final
approval. For one decision, publishing both a final approval and a final denial breaks that promise,
even if notification fails. Each domain decides what its real actions promise.

## Rationale

This gives the [observed messages](../research/01-two-workflow-histories.md) an expectation
independent of both runners. Leaving the example open would lose that test. Extending the rule
to every workflow would decide what real actions mean before their owners have defined them.

## How to reverse

Change the pilot's declared promise by a new decision and replay the same observations.
A guarantee for real actions belongs with the domain that owns them.
