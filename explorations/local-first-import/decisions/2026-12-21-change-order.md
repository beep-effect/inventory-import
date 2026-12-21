---
type: Decision
title: "Capture actual D1 item changes with triggers and a separate delivery sequence"
date: 2026-12-21
state: answered
chose: orchestrator
asked: delegated
options:
  - "Append committed after-images and removals from item triggers with independent positions"
  - "Derive delivery order from the stored item revision"
  - "Maintain change statements alongside each existing write path"
recommended: "Append committed after-images and removals from item triggers with independent positions"
answer: "Append committed after-images and removals from item triggers with independent positions"
---

# Capture actual D1 item changes with triggers and a separate delivery sequence

## Question

A Take back restores revision 1 over revision 2. What lets the relay deliver the restore and still reject a late duplicate?

## Answer

Under [Benjamin’s delegation](../CAPTURE.md), the agent chose the first option. Attach scoped insert, update and delete triggers to the compatibility item table. Give each actual comparison change an independent monotone position, a previous position for its organization and a durable scope head. Couple relay progress to the PostgreSQL transaction. Keep source identity and deletion information through retries.

## Rationale

The [workerd trial](../research/03-inventory-feed.md) shows that trigger writes roll back with a failed D1 batch and that the item revision can decrease. Separate statements at each call site have to reproduce guarded predicates and every pass of a multi-batch restore. Triggers follow actual changes and also cover older items.

A new migration must preserve the search triggers, the existing table checks and D1 batch behavior. Add the reason under [TB-18](../../../docs/standards/tables.md) and update [the trigger census](../../../apps/inventory/test/server/ItemSearch.slow.test.ts) when implementing. Measure write amplification and bounded retention. A gap invalidates completeness until repaired.

## Reverse

Before removing triggers, reconcile an alternate feed against D1 across guarded writes, old records, Take back chains, no-op updates and repeated delivery. Preserve the last verified position and rebuild under a new generation.
