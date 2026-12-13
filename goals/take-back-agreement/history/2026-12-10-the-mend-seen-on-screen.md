---
type: History
title: The mend seen on screen
description: "Step 3 of take-back-agreement looked at on two fresh Dev stacks: a take-back cut off mid-walk is finished when the Result step is opened, said in an alert and in Activity, and an item edited in the split is kept and named."
---

# The mend seen on screen

Step 3 of the [plan](../PLAN.md), on 2026-12-10 from 23:01 to 23:04 UTC, on the branch `take-back-agreement/step-3`
with the build in it, on the Dev stack (`bun run beep infra dev`, `.alchemy/local` removed before each start). Each
run imported the sample with `bun run beep app journey import-sample` (155 items in, its check passing), then put the
import into the split as [step 1](2026-12-10-an-import-in-the-split.md) did: the take-back sent from the signed-in
headless browser with a 1.5 s client timeout, so the client hung up mid-walk. D1 was read with `sqlite3`.

## A take-back cut off, then the Result step opened

Read after the split, before any read of the import:
`item=155 itemRow=0 batchTakenBack=0 draft=Imported activity=Uploaded:1`.

Opened at `?import=…&step=result`, the Result step read "Took back items_messy.csv · Dana Whitfield · Dec 10, 2026,
5:02 PM · removed 155 items", with an alert "The take-back of items_messy.csv was interrupted and has now finished:
removed 155 items.", the history "Imported 155 items, Dana Whitfield, Dec 10, 5:01 PM / Then: Took back 155 items,
Dana Whitfield, Dec 10, 5:02 PM", and **View items** and **Review again** where **Take back this import** had been.
Activity, Events: "Finished a take-back that was interrupted · Dana Whitfield · items_messy.csv: removed 155 items".

Read after: `item=0 itemRow=0 batchTakenBack=1 draft=TakenBack outcomes=NotImported:45,TakenBack:155
activity=FinishedTakeBack:1,Uploaded:1`, and `importBatch.takenBackLate = 1`.

## An item edited in the split, then the Result step opened

After the split, Items: **Edit Brass Washer M6**, Qty on hand 2455 typed as 2400, Save: "Saved AAT-7076", the row
reads 2,400 BX. Read: `item=155 itemRow=0 draft=Imported activity=ItemEdited:1,Uploaded:1`.

The Result step then read "Took back items_messy.csv · … · removed 154 items", the alert "The take-back of
items_messy.csv was interrupted and has now finished: removed 154 items, kept 1.", then "Kept 1 item that was changed
after the import: AAT-7076 Brass Washer M6, changed by Dana Whitfield on Dec 10, 5:03 PM", and "Then: Took back 154
items, kept 1". The stack's log: "A take-back finished late kept items changed after the import; the catalog's model
may hold no row for them", `import.take_back.kept_skus: AAT-7076`.

Read after: `item=1 itemRow=0 batchTakenBack=1 draft=TakenBack outcomes=Created:1,NotImported:45,TakenBack:154
activity=FinishedTakeBack:1,ItemEdited:1,Uploaded:1`.

## Not seen

- A reopen of an import in the split: the Result step's reopen is reached only after its read, which finishes the
  take-back first, so the reopen path's own mend is covered by the slow test, not seen on screen.
- The counts under the heading still read "Taken back 155" after a take-back that kept one item (they come from the
  model's rows, which the walk emptied). Step 1 named it; this goal does not change it.
- The preview.
