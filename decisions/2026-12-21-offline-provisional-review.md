---
type: Decision
title: "Keep five provisional outcomes and mark gaps in inventory comparisons"
date: 2026-12-21
state: answered
chose: orchestrator
asked: delegated
options:
  - "Show the five counts with a separate pending comparison warning and recheck affected rows online"
  - "Hold the whole Review step until all accessible inventory is available"
  - "Add a sixth row outcome for incomplete comparisons"
recommended: "Show the five counts with a separate pending comparison warning and recheck affected rows online"
answer: "Show the five counts with a separate pending comparison warning and recheck affected rows online"
decides: explorations/local-first-import
---

# Keep five provisional outcomes and mark gaps in inventory comparisons

## Question

SHH-9574 is missing from a partial copy when reviewing the 25-row sample. How should the operator interpret its apparent readiness?

## Answer

I [delegated the remaining choices](../explorations/local-first-import/CAPTURE.md). The agent chose its recommendation. Keep the five outcomes and show that counts and totals are provisional. Mark that row’s inventory check as pending. A missing comparison cannot establish a new item. Show the last verified time or say inventory has never synced. Keep matching and local edits available.

## Rationale

[Review](../packages/catalog/domain/src/Review/Review.rules.ts) can check the file and the operator’s choices even with a gap. Blocking the whole file wastes that work. A sixth outcome changes [the accounting rule](../CLAUDE.md#rules-for-an-import) and mixes validation with freshness. Count this row exactly once. Never promise an insert, suppress a needed choice or make an inferred replacement on incomplete evidence.

With [the clean sample](../apps/inventory/public/samples/items_clean.csv) and only the matching GZN-1338 known, the five outcomes include 24 provisional Ready and 1 Already there. Label SHH-9574 “Inventory check pending” and make no claim that it will be inserted. A fresh read that also finds SHH-9574 at $13.45 yields 23 Ready, 1 Needs a decision and 1 Already there. The other two counts stay at zero.

Show [what was compared](2026-12-21-offline-inventory-comparisons.md). Recheck every affected SKU, including edits, against the current application read on reconnect. If a colleague changed the cost to $13.45, show that stored cost beside $12.33, revisit the affected choices and re-present totals before [explicit Confirm](2026-12-21-offline-import-scope.md).

## Reverse

Replace this rule with a decision about incomplete rows and update both the count invariant and the interrupted-sync acceptance case.
