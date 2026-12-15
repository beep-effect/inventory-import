---
type: Decision
title: "StoredItem alone targets the item class (decision 48)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "StoredItem only — Mark the stored form explicitly and reject duplicate stored markers so one complete closed shape checks the crate."
  - "Both forms — Apply both closed shapes, requiring an extra rule to prevent ItemFields from rejecting StoredItem's five added fields."
  - "Neither automatically — Require a separate targeting rule before gate 11 can validate any items."
recommended: "StoredItem only — Mark the stored form explicitly and reject duplicate stored markers so one complete closed shape checks the crate."
answer: "StoredItem only — Mark the stored form explicitly and reject duplicate stored markers so one complete closed shape checks the crate."
decides: goals/catalog-and-shacl
---

# StoredItem alone targets the item class (decision 48)

## Question

(Decision 48) XRR-0266 shares the same item class in ItemFields and StoredItem, while only StoredItem adds id, aisleLabel, createdAt, createdBy, and revision. Which closed SHACL shape should target the crate?

## Answer

Benjamin chose the recommended option. Mark StoredItem explicitly as the stored form. Reject duplicate stored-form markers for the same class. Only its closed shape targets the crate.

## Rationale

[Decision 49](2026-12-15-gate-11-validates-encoded-stored-items.md) selects encoded reads. [StoredItem](../../../packages/catalog/contract/src/Item/values/StoredItem.value.ts) includes the shared fields and five additional fields. Targeting both shapes risks rejecting legitimate storage predicates. Targeting neither would leave gate 11 without coverage until a separate rule selected a shape.

## How to reverse

Specify a replacement targeting rule and demonstrate that the full stored crate passes while an unknown predicate fails.
