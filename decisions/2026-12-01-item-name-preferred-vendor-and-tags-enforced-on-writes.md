---
type: Decision
title: "An item's name, preferred vendor and tags are enforced on writes, stored items read as they are"
date: 2026-12-01
state: answered
governs:
  - packages/catalog/contract/src/Item/values/ItemFields.value.ts
  - packages/catalog/contract/src/Item/Item.read.ts
  - packages/catalog/contract/test/ItemFieldsOnWrites.test.ts
---

**Decision:** 3 findings on one kind of record, an item's own fields (catalog-contract ItemFields.value.ts). The name is promised trimmed, but ' Bolt ' is kept (:42). Vendors promise at most one preferred, but two can be stored (:90). Tags promise lower case, each once, but ['Fragile', 'Fragile', ''] is stored (:78). The Items page shows what is stored. Which rule? Held by the package quality loop; shortlist round 3 ([shortlist](../goals/package-quality-loop/shortlist.md), "Item fields").

**Answer:** Enforce on writes. Item edits trim the name, refuse a second preferred vendor, and lower-case and de-duplicate tags. Items already stored keep reading as they are, with tags normalised on read. I chose; the agent recommended the same.

**Why:** The fields keep the promises their descriptions make from now on, and no stored item is rewritten behind the person's back. Rejected: Enforce and migrate (A one-off migration also rewrites stored items to the rule); Fix the descriptions only (The descriptions are changed to say what the schema accepts. No behaviour changes).

**Where:** `packages/catalog/contract/src/Item/values/ItemFields.value.ts:42 (description at 47)`, `packages/catalog/contract/src/Item/values/ItemFields.value.ts:90`, `packages/catalog/contract/src/Item/values/ItemFields.value.ts:78`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
