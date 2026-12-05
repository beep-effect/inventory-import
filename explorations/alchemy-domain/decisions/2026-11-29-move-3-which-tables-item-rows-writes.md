---
type: Decision
title: "Move 3: which D1 tables the ItemRows projection writes"
date: 2026-11-29
state: answered
governs:
  - packages/catalog/host/src/HeldItems.adapter.ts
  - packages/catalog/host/src/ItemRowStore.adapter.ts
---

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| `ItemRowStore`, the port the `ItemRows` projection writes through, needs a D1 adapter before `Catalog` is hosted (host-14). The memory twin and the catalog-15 plan keep the projection's rows apart from today's `item` until move 4; the inventory's catalog-15 and the host-16 note name `item` and `importReplaced`. Today's `item` cannot take the port's values (an integer `revision`, a `batchId` that must name an `importBatch` row, columns no write of the port carries, and `fields` with no format until catalog-18), and the confirm's batch still writes `item`. Which tables? | Own tables until move 4: `0011_item_rows.sql` adds `itemRow` and `itemRowCopy`, keyed by organization first, and `ItemRows` reuses `projectionMarker` with `projection = 'ItemRows'`, its marker storing the item instance in `importId` (an `ItemRemoved` names no import); today's `item` and `importReplaced` now, with `revision` as text and the confirm's batch no longer writing `item`; build nothing until catalog-18 fixes the format of `fields` | "Own tables until move 4" |

I chose; the agent recommended the same. At move 3 `ItemRows` writes `itemRow` and `itemRowCopy` of its own, as its
memory twin does, so one table of cases holds the twin and the D1 adapter to the same answers. Its projection
markers store the item instance in `projectionMarker.importId`, which stays `NOT NULL`. Today's `item`,
`importReplaced`, `itemSearch` and the Items page are untouched; moving `item` onto the projection's rows, with a
text version and its columns decoded from `fields`, is move 4's. Rejected: `item` rebuilt now, which changes the
Items contract a move early and needs the saga's format of `fields` first; and waiting for catalog-18, which holds
the catalog's hosting (host-14) back. Reverse: a new decision by him.
