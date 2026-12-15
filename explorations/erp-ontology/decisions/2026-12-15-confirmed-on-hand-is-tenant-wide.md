---
type: Decision
title: "Confirmed on-hand quantity is a tenant-wide report (decision 76)"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Tenant-wide reported position — Lift 3911 BX as a reported StockPosition scoped to org_prairie at the Confirmed event's timestamp and batch (inTenant, never atLocation), without claiming a physical count or floor location."
  - "Defer quantityOnHand — Exclude quantityOnHand from Slice 2 and record an explicit gate 11 coverage gap until warehouse location records exist."
recommended: "Tenant-wide reported position — Lift 3911 BX as a reported StockPosition scoped to org_prairie at the Confirmed event's timestamp and batch (inTenant, never atLocation), without claiming a physical count or floor location."
answer: "Tenant-wide reported position — Lift 3911 BX as a reported StockPosition scoped to org_prairie at the Confirmed event's timestamp and batch (inTenant, never atLocation), without claiming a physical count or floor location."
decides: goals/catalog-and-shacl
---

# Confirmed on-hand quantity is a tenant-wide report (decision 76)

## Question

(Decision 76) The crate record reports quantityOnHand 3911 BX with no warehouse location or observation timestamp. How should the first confirmed read represent quantityOnHand?

## Answer

Benjamin chose the recommended option. Lift the crate's 3911 BX as a reported StockPosition for org_prairie. Use inTenant, the creating confirmation's timestamp and its batch. Omit atLocation.

## Rationale

The [item record](../../../packages/catalog/contract/src/Item/values/ItemFields.value.ts) supplies a quantity and unit. The [confirmation](../../../packages/catalog/contract/src/Import/values/ImportEvent.value.ts) supplies context for reporting it. Neither establishes a physical count or location. Deferral would leave the stored quantity outside gate 11. Decision 74 still governs how a measure relates to its value.

## How to reverse

Revisit the scope and observation time when a record supplies location or count evidence. Preserve the meaning of earlier tenant-wide reports.
