---
type: Standard
title: The result tells the whole truth
description: After Confirm, the screen says what was imported, changed and left out, in named parts that add up to the file, each number read from what is stored.
tags: [import, review, evidence]
status: draft
reach: kit
---

The screen after Confirm is the one the person keeps. It says what happened to every row of the file, counted from
what was stored, not from what was meant to be.

- **Imported, changed and left out, each said.** The result names what came in, what was changed on the way in (a
  unit, a reading, a pick, and who made it) and what was left out. Check: on the sample, each of the three has its
  line, or says "none".
- **What was left out comes in named parts**, each with its count and its reason: headings apart from rows that wait
  on the person, shipped apart from left out. Never one lump ("30 not imported"). Check: no count of rows not
  imported stands without its parts beside it.
- **The parts add up to the rows in the file**, for each kind of record the task names (orders and their lines), and
  the screen shows that sum. Check: add them on the screenshot.
- **Every number is read back from what is stored**, not from the file or the review. Check: each count on the
  result equals a count of the stored records.

## Also

- **A second load of the same file says what is already there**, counted from the stored records, never from the
  file's rows that match one. Check: load the sample twice; "already there" equals the stored count, and nothing new
  is stored.
- **A Confirm the app accepted is finished for the person** when one of our own writes then fails (Benjamin,
  2026-12-25): the page says the items are being written, then shows the result, with no second press and no failure
  line. Check: `apps/inventory/test/server/ConfirmRefusedAfterModel.slow.test.ts`. So is a take-back: the page shows
  the import taken back, and Activity says it once. A take-back whose answer was lost is sent once more under the same
  id: accepted the first time, it is answered as it was then, and one that never arrived is taken now. Where the app
  still cannot tell whether it accepted the take-back, or its own write fails again, the person reads that nothing
  could be loaded just now, never that nothing was changed. If the app had accepted it, a later read of the import
  finishes it; if it had not, the import stands as it was and the person presses again. A take-back that was stored and
  lost only its answer is not written again: the counts the person reads are the ones first stored. Check:
  `packages/catalog/domain/test/Endpoints.test.ts`, "a take-back that failed on our side",
  `apps/inventory/test/server/FailedWrites.slow.test.ts` and `apps/inventory/test/server/WorkerFaults.slow.test.ts`.
- **A Confirm that failed before the app accepted it is in Activity too**: "Import failed, nothing was written", with the
  file's name, who tried and the reference, and nothing of it is stored; so is a take-back known not to have been
  accepted, "Take-back failed, nothing was changed" (`docs/standards/errors.md`). Check:
  `apps/inventory/test/server/WorkerFaults.slow.test.ts` for the Confirm;
  `packages/catalog/domain/test/Endpoints.test.ts`, "a take-back that failed on our side", for when the take-back's
  line is written, and `packages/catalog/host/test/TakeBack.slow.test.ts` for that line as D1 stores it.
- **The tester's check**: on a copy with nothing imported yet, press nothing but Confirm, then write three numbers
  side by side: rows in the file, what the result says, what is stored. Then again with every question answered. A
  difference is a finding. Check: the `qa` report has both rows of three.
