---
type: History
title: "Move 4: a take-back of an import staged before the model removes its seeded items, 2026-12-15"
description: "After the old take-back of an import the model has no record of is written to D1, the site sends RemoveItem for each item the seed copied of it that D1 no longer holds, so the Items page shows what is stored; a changed record the take-back kept stays, and the seed run removes any copy whose removal was missed."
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

## Waits

- A take-back whose removals did not reach the model (logged, counted `refused`) leaves those items on the Items page
  until the next seed run, at most ten minutes, which removes them. A second press of the same take-back writes
  nothing and sends nothing.
- An item the import replaced and the take-back put back in D1 keeps the replacement's record in the model: the seed
  copied the item under the import that created it, so `HeldItems` of this import does not reach it.
