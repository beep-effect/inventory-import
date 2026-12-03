---
type: History
title: "ItemRows keyed by the organization, 2026-12-03"
description: What changed when ItemRows was keyed by the organization with batches of 100, and the import and take-back times measured before and after on the local stack.
from: goals/alchemy-domain-uptake
---

# ItemRows keyed by the organization, 2026-12-03

This entry belongs under the two speed items in [PLAN.md](../PLAN.md), "The import saga's write speed" and "The
take-back walk's speed". It is kept here because PLAN.md takes no new prose on a branch that changes code. The
decision is [ItemRows is keyed by the organization](../../../explorations/alchemy-domain/decisions/2026-12-03-item-rows-is-keyed-by-the-organization.md).

## What changed

- `ItemRows` (`packages/catalog/domain/src/Item/ItemRows.projection.ts`) is keyed by `OrganizationKey`. `keyOf`
  reads the organization from the item's instance with `organizationOfItem` (`values/ItemInstance.value.ts`): the
  text before the first `/`. The projection batches up to 100 events (`batch: { size: 100 }`) and is at
  `version: 2`.
- One `ItemRowStore.write` call is now one organization's writes, which can cover several items, with each item's
  writes in order: `write(writes, organizationId)`, dual like `versions`. The call dies with nothing written when a
  write's item, or a create's row, names another organization (`isOfOrganization` in
  `values/ItemRowWrite.value.ts`). The memory twin and the D1 adapter both check it.
- `ItemRowStoreD1` takes the organization from the call. It no longer looks each item up in `itemRow` and
  `projectionMarker`. The marker still records the item in `importId`.
- The sagas' waits are unchanged. Each receipt's `caughtUp` routes its item's events to the organization's key and
  waits there. Only comments were changed in `CreateItems.saga.ts` and `TakeBackItems.saga.ts`.
- Version 2 replays the history into the organizations' keys. Every replayed write already has its marker, so the
  rows and markers stored under version 1 stay as they are. No migration is needed.

## Measured

All rounds ran `bun run dev` from an empty `.alchemy` on a shared 64-core machine. Each used the messy sample: Use
items_messy.csv, Import 155, skip 45, then Import 155 items. Each time runs from that press until Result shows "Take
back this import". The load average is the 1-minute figure at the start of the round.

| Round | Code | Time | Load |
| --- | --- | --- | --- |
| cold 1 | keyed by organization | 89.8 s | 63 |
| cold 2 | keyed by organization | 40.4 s | 101 |
| cold 3 | keyed by organization | 37.2 s | 54 |
| cold 4 | keyed by organization | 40.8 s | 57 |
| cold | keyed by item (main) | 276.4 s | 108 |
| cold | keyed by item (main) | 234.8 s | 84 |
| warm second import | keyed by organization | 65.0 s (stack of cold 1) / 13.5 s (stack of cold 3) | 91 / 42 |
| take-back of 155 | keyed by organization | 23.8 s (stack of cold 1) / 9.1 s (stack of cold 3) | 64 / 42 |

The 2026-12-01 measurement, taken at loads of 18 to 104, found a median of 72.8 s with the item key and 30.0 s with
the trial organization key. After one import of 155 items, `.alchemy/local` held 323 objects, against 609 before.
