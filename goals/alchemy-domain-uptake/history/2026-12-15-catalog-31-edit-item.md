---
type: History
title: "catalog-31 and catalog-32: EditItem, 2026-12-15"
description: The first pull request of move 4, an item's edit as the command EditItem on Item, written by ItemRows with the aisle label, and what of its checks is covered and what waits.
---

# catalog-31 and catalog-32: `EditItem`

The first pull request of move 4. Nothing was run on the workstation (the compute limit); hosted CI is the check.

## Built

- `EditItem { organizationId, sku, expect, fields, aisle, version }` on `Item` records `ItemEdited { fields, aisle,
  version, by }` only on the version it names. A viewer is refused `NotPermitted`; an item never created, removed or
  of another organization `ItemNotFound`; a stale version `ItemChanged` (409) with the item as it is. An edit the item
  already holds records nothing.
- The aisle label (`Aisle`, at most 64 characters, empty for none) is in the item's `Stored` state and on `ItemRow`;
  only an edit changes it, and a replace or a restore keeps it. D1: migration `20261215043658_item_row_aisle`, made by
  `bun run beep app db make-migrations`, with `PRAGMA defer_foreign_keys` as the earlier rebuilds have it.
- Five transitions (`AnEditIsOnlyOfAStoredItemOnTheVersionItNames`, `AnEditOnTheVersionItNamesStoresWhatItSays`,
  `AnEditOnAnotherVersionChangesNothing`, `AnEditThatChangesNothingRecordsNothing`, `OnlyAnEditChangesTheAisleLabel`)
  and one `sometimes` (`AnItemCanBeEdited`), in the lock by hand: the item has 17 rules. `EditItem` and `ReplaceItem`
  open the item through one `openStoredItem`, and the aisle's key is one `heldAisle()` on `Stored` and `ItemRow`.
- `ItemRows` takes `ItemEdited` (a new `Edited` write, guarded by the marker as the others); the memory twin and the
  D1 adapter both write it.
- `EditItem` is on `CatalogServerApi` only. `PUT /items/:id` is unchanged for the person: D1 still writes the item and
  its line, then the server tells the model (`ItemCommands`, `ItemCommandsOverCatalog`), on the version `ItemRows`
  holds, once more on the version an `ItemChanged` names, and logs a refusal without failing the request, under the
  recorded rule that D1 wins and a disagreement is logged. An item stored before the model has no row and is edited in
  D1 alone until the seed (the next pull request of move 4).

## Checks

Covered by tests written: the stale version refused by name, the same edit twice records once, `ItemRows` handed an
edit twice writes once, tenancy on `EditItem` (tests-29's half), a take-back keeping an edited item in the model
(`TakeBack.slow.test.ts` now expects the walk to keep it, removed 154, kept 1, and no disagreement logged), stories
for each refusal (tests-27's half).

Not covered: a mutant for each new check and each field of `ItemEdited` (the mutants file records trial results, which
need a run); a `predict` property (the command is not on the member's Api); "one Edited an item line" and search
finding the new name through `ItemRows` (catalog-33's).
