---
type: Decision
title: "ItemRows is keyed by the organization, with batched writes"
date: 2026-12-03
state: answered
governs:
  - packages/catalog/host/src/ItemRowStore.adapter.ts
---

**Decision:** the write was measured again, as I asked on 2026-12-01
([measure first](2026-12-01-item-rows-stays-keyed-by-the-item-until-measured-again.md)). A cold first import of the
messy sample's 155 new items took 48.6 to 97.6 s (median 72.8 s) with `ItemRows` keyed by the item; warm imports took
12 to 24 s. The cold cost is the library carrying each new item's event to a new projection key (13.7 to 30.2 s a
piece); the D1 writes take 0.2 to 0.4 s. A trial keyed by the organization with `batch: { size: 100 }` took a median
30.0 s. The question was whether to rekey, rekey and report the rest to Alchemy's authors, or keep the key.

**Answer:** rekey and report. `ItemRows` is keyed by the organization and writes D1 in batches of 100, at a new
version that rebuilds its rows. A report to Alchemy's authors about the slow registration of a new instance is
drafted, not filed: filing it is mine. I chose; the agent recommended the same.

**Why:** the person's first import waits less than half as long, and no stored item changes. What is left of the
cold cost is the library's, which only its authors can remove.

**Where:** `packages/catalog/domain/src/Item/ItemRows.projection.ts`, `packages/catalog/host/src/ItemRowStore.adapter.ts`,
`packages/catalog/domain/src/Item/CreateItems.saga.ts`.
