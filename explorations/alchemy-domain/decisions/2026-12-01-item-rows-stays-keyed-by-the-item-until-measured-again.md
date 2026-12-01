---
type: Decision
title: "ItemRows stays keyed by the item until the write is measured again"
date: 2026-12-01
state: answered
---

**Decision:** after the import's item writer started waiting once a piece rather than once an item (#478), the
`CreateItems` saga still spends most of its 57 s for the messy sample's 155 items waiting for `ItemRows`, because each
new item is its own projection key and its own D1 write. The question was whether to key `ItemRows` by organization and
batch its D1 writes now (one key and one batch for many items, against the module's "keyed by the item" and with a
version bump that rebuilds the stored rows), measure first, or leave it.

**Answer:** measure first. Land #478 and `TakeBackItems` in pieces, then measure the write again on an idle machine; if
it still takes more than about 30 s, the question comes back to me with those numbers. Nothing about the stored rows
changes now. I chose; the agent recommended the same.

**Why:** the bigger change rekeys a projection other screens read and rebuilds its rows; the numbers so far were taken
on a machine busy with other checks.

**Where:** `packages/catalog/model/src/Item/ItemRows.projection.ts`, `packages/catalog/domain/src/Item/CreateItems.saga.ts`.
