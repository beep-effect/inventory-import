---
type: Decision
title: "Move 3: ImportBatches writes D1 tables of its own, and today's confirm keeps writing today's"
date: 2026-11-30
state: answered
governs:
  - packages/catalog/host/src/ImportBatchStore.adapter.ts
  - packages/catalog/host/src/ImportResultStore.adapter.ts
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-26-confirm-and-take-back-are-answered-by-the-model-alone#today's confirm and take-back keep writing today's tables, and the Result step reads them"
---

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| `ImportBatchStore`, the port the `ImportBatches` projection writes through, needs a D1 adapter before `ImportBatches` is registered in the served `Catalog`. Today's confirm and take-back batch (`packages/catalog/host/src/internal/importConfirm.ts` and `importTakeBack.ts`) write `importBatch`, `importOutcome`, `importChange` and their Activity lines, and the Result step reads them through `ImportView`. Which tables does `ImportBatches` write? | Tables of its own, as `ItemRows` does under "Own tables until move 4": today's confirm and take-back keep writing today's tables and their Activity lines, the Result step keeps reading them, and it moves to the model's tables later as a step of its own; take over today's tables in the same pull request, after which the Result step shows "Writing your items" for a moment; wait until move 4 | "Tables of its own" |

I chose; the agent recommended the same. `ImportBatches` writes tables of its own on D1, keyed by organization first,
as `ItemRows` writes `itemRow` and `itemRowCopy` (`2026-11-29-move-3-which-tables-item-rows-writes.md`). Its
Activity lines go to a lines table of its own, never `activity`, each keyed by a UUID worked out from the place of
the event that wrote it, so the later move to `activity` decodes. Its markers are rows of `projectionMarker` with
`projection = 'ImportBatches'` and the import in `importId`.

Today's confirm and take-back keep writing `importBatch`, `importOutcome`, `importChange` and their `activity` lines,
and the Result step keeps reading them through `ImportView`, so nothing a person reads changes and no table has two
writers. Moving the Result step onto the model's tables is a later step of its own.

Rejected: taking over today's tables in the same pull request, after which the Result step shows "Writing your items"
for a moment after every confirm; and waiting until move 4, which holds the projection's hosting back. Reverse: a new
decision by him.
