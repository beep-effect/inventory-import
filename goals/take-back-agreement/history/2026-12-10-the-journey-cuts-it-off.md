---
type: History
title: The journey cuts a take-back off
description: "Step 4 of take-back-agreement: `journey take-back --cut-off` hangs up a take-back mid-walk and opens the Result step again; it fails on main without step 3 and passes with it, and a first read after the cut is too early to finish it."
---

# The journey cuts a take-back off

Step 4 of the [plan](../PLAN.md), on 2026-12-10 from 23:10 to 23:58 UTC, each run on a fresh Dev stack
(`bun run beep infra dev`, `.alchemy/local` removed first).

## What the case does

`bun run beep app journey take-back --origin http://localhost:1337 --cut-off` imports the sample as the plain journey
does, opens the take-back's dialog and reads its confirm ("Take back 155 items"), then closes it. It sends the
take-back the way the dialog sends it (the import's `press.seen` and a fresh command id), from the signed-in page, and
hangs up after 3 s. It then opens the Result step again every 2 s, up to 15 times, until the heading reads "Took back
items_messy.csv". After that it reads what the plain journey reads, plus the Result step's "was interrupted and has
now finished" notice. Activity must show "Finished a take-back that was interrupted" with the count removed.

## Before and after step 3

- **Main without step 3** (`origin/main` at 23:54 UTC, with the journey's two files copied in): FAIL. All fifteen
  reloads read "Imported items_messy.csv". Items still listed 155, there was no notice and no Activity line, and the
  line under the heading had lost its "20 values fixed for you" part, because the model's rows were already gone.
- **With step 3** (this branch): PASS three runs out of three (23:51, 23:52, 23:53 UTC). Each time, reload 1 read
  "Imported items_messy.csv" and reload 2 read "Took back items_messy.csv". The notice read "The take-back of
  items_messy.csv was interrupted and has now finished: removed 155 items.", Items read 0, and Activity read "Finished
  a take-back that was interrupted · Dana Whitfield · items_messy.csv: removed 155 items".

## Found on the way

- **The first read after the cut is too early.** About 2 s after the cut, a read still finds the import imported.
  The read that finishes the take-back asks the model's view of the import (`ImportStatus`), which catches up with the
  model's write a few seconds later. So a person who reloads at once sees "Imported" until a later read. The take-back
  is never lost, only finished late. In that window nothing acts on the take-back. A reopen is refused with "This
  import is still being taken back. Reopen it once that finishes.": the model refuses it during its walk, and the
  server refuses it while the model's view still reads the walk (`TakeBackHeld.Walking`) and D1 holds the import's
  confirms (`packages/catalog/domain/test/ReopenStillTakenBack.test.ts`, its second case). If the view is a whole
  change behind, the reopen is refused "Try again" rather than failing as a server error. Confirm again is refused
  `StillBeingTakenBack` by the model. Take back again finishes D1's take-back itself, as step 1 found. A second import
  of the file reads Already there until the take-back finishes, and confirms nothing.
- **The cut's timing.** Cutting at a fixed time after the dialog's own request, through a Playwright route
  (`route.fetch` with a timeout), never took anything back, even after waiting 45 s first. A request sent from the
  page with Playwright's `page.request` and a timeout did, as in [step 1](2026-12-10-an-import-in-the-split.md). Cuts at
  1.0 s and 1.5 s were sometimes too early: nothing was taken back, and a second take-back then ran whole in about
  1.2 s. A cut at 3 s on the first take-back fell between the model's write and D1's in every run.

## Not seen

- The preview: the journey ran only on the local Dev stack.
