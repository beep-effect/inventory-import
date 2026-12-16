---
type: Decision
title: "The pilot ships on goal steps, with its key named so it can widen"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Ship pilot, name key to widen"
  - "Widen to SubjectRef now"
  - "Ship pilot exactly as designed"
recommended: "Ship pilot, name key to widen"
answer: "Ship pilot, name key to widen"
---

# The pilot ships on goal steps, with its key named so it can widen

I chose; the agent recommended the same.

## Question

The pilot keys its aggregate on a goal step ([a work item is a goal's numbered step](2026-12-09-a-work-item-is-a-goal-step.md)). For knowledge to be the product's core, a claim must be able to name any record: a party, an item, an order. Should the key widen to a subject reference over any ontology object now, or should the pilot ship as designed?

## Answer

The pilot ships on goal steps only, as decided. The type of the aggregate's key is named `SubjectRef` and has one case today, a goal step, so a second kind of subject is a new case of that type and not a rewrite. No stored value changes, and the pilot's tests keep their order and count.

## Rationale

Widening now would redesign the reason codes and the probes for subjects nobody has claimed anything about yet, and would grow the first goal. Shipping with no name for the wider key would make the first product subject a new aggregate or a migration of stored versions.

## What it does not decide

Which kind of subject comes second, and what its reason codes and probes are. The earlier decision stands: a second kind is added by a new decision.

## How to reverse

Rename the key's type back to the work item reference before a second case exists; no stored value changes.
