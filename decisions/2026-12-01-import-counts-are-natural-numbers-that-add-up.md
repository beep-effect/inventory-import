---
type: Decision
title: "The import's counts are natural numbers that add up, refused in responses otherwise"
date: 2026-12-01
state: answered
governs:
  - packages/catalog/contract/src/Import/values/TakeBackState.value.ts#listsWithinTheirTotals
  - packages/catalog/contract/test/CountsAddUp.test.ts
---

**Decision:** 6 findings where the import's numbers can say something impossible, for example ImportResult.value.ts:95. The result accepts values fixed in 0 rows but 1 cell, or fixed rows that were never written, so the Result step could say values were fixed in no rows. Progress, past-import, event and take-back counts, and the Items page total, accept negatives (Import.read.ts:73, ItemQuery.payload.ts:54, TakeBackState.value.ts:32). A facet range over one item can have two different ends (ItemQuery.payload.ts:165). Refuse impossible counts? Held by the package quality loop; shortlist round 3 ([shortlist](../goals/package-quality-loop/shortlist.md), "Import counts").

**Answer:** Refuse in responses. Counts are natural numbers and must add up. The stores already compute them consistently, so a real response never breaks; a broken one fails as the response-decode failure the screens already put in words. I chose; the agent recommended the same.

**Why:** The Result step and the Items page can never say something impossible; the stores already compute the counts consistently, so no real response breaks. Rejected: Negatives only (Counts become natural numbers, but the cross-field rules (fixed rows, take-back totals, facet ends) are left out); Leave as is (An impossible number can still reach the Result step or Items page).

**Where:** `packages/catalog/contract/src/Import/values/ImportResult.value.ts:95`, `packages/catalog/contract/src/Import/values/ImportResult.value.ts:95 (the cited Import.read.ts:95 has no such check`, `packages/catalog/contract/src/Import/Import.read.ts:73 (progress)`, `packages/catalog/contract/src/Item/ItemQuery.payload.ts:54`, `packages/catalog/contract/src/Item/ItemQuery.payload.ts:164 (spans 161-168)`, `packages/catalog/contract/src/Import/values/TakeBackState.value.ts:32`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
