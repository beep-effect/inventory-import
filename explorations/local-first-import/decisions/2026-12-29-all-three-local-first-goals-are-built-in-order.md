---
type: Decision
title: "All three local-first goals are built, in order"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
options:
  - "All three, in order"
  - "Only the live copy"
  - "Stop at the finished draft"
recommended: "All three, in order"
answer: "All three, in order"
---

# All three local-first goals are built, in order

## Question

How much of the local-first work should be built? All of it would run locally, with nothing deployed.

## Answer

Benjamin chose "All three, in order"; the agent recommended the same (dialog, 2026-12-29).

The [brief](../BRIEF.md) names the three:

1. `inventory-comparison-feed`: the live copy, from D1 changes to PostgreSQL to Electric.
2. `offline-import-sharing`: sharing.
3. `offline-import-readiness`: offline readiness.

Everything runs locally and nothing is deployed.

## Rationale

Together they give a complete example, including sync conflicts.

## Rejected

- "Only the live copy"
- "Stop at the finished draft"

## Reversing it

A new answered decision that stops after one of the three.
