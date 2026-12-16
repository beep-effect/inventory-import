---
type: History
title: "catalog-17: Activity reads the model's confirm lines, 2026-12-10"
description: Activity reads the catalog model's confirm lines from importLineRow beside today's trail, each press once and only once D1 holds it, while a take-back keeps today's line until EditItem.
---

# catalog-17: Activity reads the model's confirm lines, 2026-12-10

`ImportBatches` already kept a line for each confirm and take-back in `importLineRow`, and Activity still read
today's `activity` table. This step moves Activity's confirm lines onto the model's, as
[the decision on reading both tables](../../../decisions/2026-12-10-activity-reads-both-tables-without-doubles.md)
asks: each confirm and take-back is said once, and no earlier line disappears.

## The read

- The access context defines `ImportLineSource`, with a `none` layer that leaves the trail as it was. The catalog
  defines `ModelLineStore`, with a D1 adapter and a memory twin. The app joins the two in `ImportLinesFromCatalog`
  (`src/server/App.layer.ts`). Neither context imports the other's domain or host: both speak one schema of the
  line, `ImportLines` in the kernel.
- A model line names its press in a new column, `importLineRow.pressId` (migration `20261210140025_import_line_press`):
  the confirm's batch id, or the take-back's command id. Activity reads a model line only once `importBatch` holds
  that press. A press whose D1 write was refused shows its failure line and no model line
  ([decision](../../../explorations/alchemy-domain/decisions/2026-12-10-an-activity-line-is-tied-to-its-press.md)).
  Lines written before the column was added name no press. They are not read, and their own `activity` lines stay.
- An old `activity` line has no import id. It is found by what its write stored beside it: the `importBatch` row's
  member and instant. It is hidden only where the model's line for that same press is read.
- Activity has no cursor: one page is the newest 500. The read takes 500 model lines, reads 500 plus the hidden ones
  from the trail, merges them newest first and keeps 500 (`ActivityTrail.rules.ts`).

## The write

- Each confirm and take-back write carries `line` (`LineKept`). A confirm the model took writes no `activity` line;
  its fallback for an import the model has no record of still writes one, as does a server that runs no model.
- The model's confirm answers where the line is kept. A press it lets through over an earlier press whose D1 write
  failed is not recorded by the model, which still holds the earlier press's confirm, so it answers `WithTheWrite`
  and D1 writes that press's line. Before this, the next press after a refused one had no line at all: the model's
  only line named the refused press, which `importBatch` never holds.
- A take-back keeps writing and reading today's line, and the model's take-back line is kept but not shown, until
  `EditItem` lands in move 4
  ([decision](../../../explorations/alchemy-domain/decisions/2026-12-10-a-take-back-s-activity-line-stays-d1-s-until-edititem.md)).
  One value, `takeBackLineKept` in `Import/values/LineKept.value.ts`, sets both the write and the read; move 4 flips
  it.

## Held by

`apps/inventory/test/server/ActivityModelLines.slow.test.ts` covers five cases:

- a model confirm shows one line, under its press, and `activity` holds none;
- a fallback import keeps its line;
- a confirm then a take-back shows two lines, the model's take-back line hidden;
- a refused press shows its failure line and no model line, and the next press shows one;
- a page over both tables keeps the newest 500 in order.

`packages/access/domain/test/ActivityTrail.test.ts` holds the merge rules. The confirm tests that read Activity
(`FailedWrites.slow`, `ConfirmRevision.slow`) wait for the model's line (`support/trail.ts`).
