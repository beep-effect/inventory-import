---
type: History
title: "Move 4: a take-back of an import staged before the model removes its seeded items, 2026-12-15"
description: "After the old take-back of an import the model has no record of is written to D1, the site sends RemoveItem for each item the seed copied of it that D1 no longer holds, so the Items page shows what is stored; a changed record the take-back kept stays, and the seed run removes any copy whose removal was missed. A confirm that would replace an item an earlier import is still writing is refused until it is written, and a confirm carrying decisions of its own is refused."
---

# Move 4: a take-back of an import staged before the model removes its seeded items

Built on the Items screens' pull request (#1805), from Benjamin's answer
[a take-back removes the seeded items too](../../../decisions/2026-12-15-a-take-back-removes-the-seeded-items-too.md),
and his answer to the missed removal,
[the seed run repairs a missed removal](../../../decisions/2026-12-15-the-seed-run-repairs-a-missed-removal.md).
Nothing was run on the workstation (no local checks); hosted CI is the check.

## Built

- **What it answers.** `SeededTakeBack` (`removed`, `kept`, `refused`, `stillStored`) and `SeededRemoval` (`Removed`,
  `Kept`, `Refused`) in `Item/values/SeededTakeBack.value.ts`.
- **The program.** `takeBackSeeded` (`Item/TakeBackSeeded.handler.ts`) reads the import's items through `HeldItems`
  (what `ItemRows` stored of its creates: for an import the model has no record of, the seed's copies), asks which of
  their SKUs' keys the stored records still hold, and sends `RemoveItem` for each one they no longer hold, on the
  version its row holds, under `takeback-seeded/<take-back>/<item>`. An item still stored (a changed record the
  take-back kept and named) is left.
- **The contract.** `ImportCommands.takeBackSeeded`. Where the server runs the model, `ImportCommandsOverCatalog`
  sends the removals on `CatalogServerApi` as the person taking the import back, logs a removal the model keeps or
  refuses (`import.id`, `domain.correlation_id`, `error.type`, `app.step`), and waits on `ItemFacets` with the
  removals' receipts, so the Items page read after the take-back no longer lists them. It never fails: D1's take-back
  is written.
- **The take-back.** `imports.takeBack` calls it after D1's write, only where the model answered `ImportNotFound`.
- **The Api.** `RemoveItem` joins `EditItem` on `CatalogServerApi`.
- **The repair.** `ItemsBeforeTheModel.seededGone` reads on D1 the `itemRow` rows of an import the model has no
  record of (the seed's copies) whose SKU no stored `item` of their organization holds. `seedItems` removes each one
  first, before it creates anything, as the member who confirmed its import, on the version its row holds, under
  `seed-repair/<item>/<version>`; a refusal is logged (`app.step`, `domain.correlation_id`, `error.type`) and the next
  run sends again. `SeedTotals` gains `removed`. An item of an import the model holds is never read, and a newer copy
  of the same SKU (another version) is never removed by an older removal.
- **Test support.** `Models.inMemoryOn` is now `overHosted` over `hostedInMemory`; the server tests' `ModelsSeeding`
  and `seedNow` run the model Worker's seed in an app; `stagedBeforeTheModel` stages an import in D1 alone (also used
  by `ModelFallback.slow.test.ts`).

- **A confirm that replaces an item still being written.** From Benjamin's answer
  [a confirm waits for the items still being written](../../../decisions/2026-12-15-a-confirm-waits-for-the-items-still-being-written.md).
  A confirm staged its plan with the version `ItemRows` held of each item it replaces; for an item an earlier import
  was still writing, there was none, the model's write skipped it as changed since while D1 replaced it, and the Items
  page showed the old record. Now `prepareConfirm` asks `readWriting` about the replaced items `ItemRows` holds no row
  of, and when one of them is still being written it refuses with `ItemsStillBeingWritten` (the take-back's and the
  reopen's refusal) and stages nothing. The handler says it as a reopen pressed then is (`DraftBusy`, "Try again in a
  moment."), and the person presses again. `ItemOrigins` (`Item/ItemOrigins.port.ts`, on D1 `ItemOriginsD1`) reads
  which import the model holds stored each such item (its `item` row, of an import with a row in `importDraftFact`,
  while `itemRow` has none); `ImportCommandsOverCatalog` then asks `ImportStatus` of each, and
  `ImportState.itemsBeingWritten` (a confirm stands and is not yet marked written) decides. An item stored before the
  model, not yet seeded, is of no import the model holds and goes on as before. The in-memory app's twin is
  `ItemOriginsNone`.

- **A confirm carrying decisions of its own.** From Benjamin's answer
  [a confirm carrying choices is refused](../../../decisions/2026-12-15-a-confirm-carrying-choices-is-refused.md).
  The model planned a confirm without the decisions in its `set` while D1's write saved and applied them, so D1 could
  replace an item the model kept. `imports.commit` now refuses a confirm whose `set` or `clear` is not empty, right
  after the role check and before anything is sent to the model or written, with `DecisionsInConfirm` (400, in
  `CommitRejection`; the words in `ReviewFailure.DecisionsInConfirm`, English and Spanish: save each decision first,
  then confirm again). The screen already sends both empty. The fields stay in `ConfirmRequest` (its property and
  bounds tests generate them, and the store's `ConfirmWrite.unsaved` still carries the shape), and its description
  says they are empty. Tests that chose a row inside the confirm now send it first: `savedBy`, or `savedIn` for an
  import in a later opening (an act names the opening it was made in), on the model; `landed` on the twins; and by
  SQL into `importDecision` for the 50,000-row file.

## Checked by

These are tests, not proofs; no rule, lock entry or mutant changed.

- `SeedItems.test.ts`: a take-back of the seeded items' import removes the one the records no longer hold, on its
  aisle edit's version, keeps the one they hold, and run again sends nothing more.
- `SeedItems.test.ts`: a seeded item the stored records lost with no removal sent stays on the Items page until the
  next seed run, which removes it (and keeps the one still stored); a run after that removes nothing.
- `TakeBackSeeded.slow.test.ts`: on D1, an import staged before the model, confirmed and seeded, with one item edited
  on the Items page, is taken back; `ItemsPage` then lists only the edited item. That item is then deleted from D1
  with no removal sent; the next seed run removes it and `ItemsPage` lists nothing.
- `CatalogApis.api.test.ts` and `ModelWorker.test.ts`: `RemoveItem` is a server command, refused with no session, to
  a viewer and to another organization.

- `ConfirmPress.api.test.ts`: on the memory host, a press that replaces the bolt while `readWriting` says its import
  is still writing it is refused with `ItemsStillBeingWritten`, asked about that one item, and stages nothing; once
  the earlier import's create lands, the same press is staged on the version it gave (without asking again), and the
  model takes the confirm.
- `TakeBack.slow.test.ts`: the replacing tests wait for the first import's items before the second confirm, and the
  edits of the replaced item then find the model's item at the replacement's revision.

- `ConfirmRevision.slow.test.ts`: on D1, a confirm on the newer picture carrying a decision Marcus had not sent is
  refused with `DecisionsInConfirm`: no item, the import open at its revision with Dana's decision alone, no import on
  the trail. Once the decision is sent as an act, the confirm of the newest picture writes both rows and 155 items.
- `Endpoints.test.ts`: over the twins, a confirm that sets a row and one that clears a row are each refused with
  `DecisionsInConfirm`, and the draft, its decisions and the stored items stay.
- `MatchTakeBacks.test.ts`: a confirm that sets no row reads no `madeOn` key, even one ahead of the draft; one that
  sets a row is refused before any key is read.

## Waits

- A take-back whose removals did not reach the model (logged, counted `refused`) leaves those items on the Items page
  until the next seed run, at most ten minutes, which removes them. A second press of the same take-back writes
  nothing and sends nothing.
- An item the import replaced and the take-back put back in D1 keeps the replacement's record in the model: the seed
  copied the item under the import that created it, so `HeldItems` of this import does not reach it.
- No slow test presses the second confirm before the first import's items are written: on the fixture's clock the
  first import's writes wait for the test, so whether its row exists at the press is not settled by the test. The
  refusal is checked on the memory host alone.
- An import the model holds whose items D1 wrote but the model never will has no rows in `ItemRows` and is not
  seeded. A confirm replacing those items is refused only while that import's state says its items are being
  written; otherwise it goes on and the model's write skips them, as before. Not seen in a test.
- With `set` and `clear` refused, the handler's judgement of the decisions a confirm carries (`madeOn` read for the
  rows it sets, `RevisionAhead` for one named ahead) is reached by no request. It is left in place; removing it, and
  the fields, is a later change.
