---
type: History
title: "Saved progress version 2, 2026-12-10"
description: web-20, the browser's saved progress no longer keeps the review's decisions and their undo history, since both are read from the model; a version 1 record reads as none. Written, not yet run.
---

# Saved progress version 2 (web-20)

Item 4 of the build order in [moves 3 and 4 read again](2026-12-10-moves-3-and-4-read-again.md).

## The blocker was already gone

The inventory held web-20 until the region's undo and redo stacks were filled from `MySteps`. On main they are:

- `packages/catalog/web/src/Review/LiveReview.atoms.ts`: `history(id)` is `catalogModel.queried` over
  `readReviewHistory`, which pages `MySteps` (`Draft/ReviewHistoryAct.rules.ts`); `liveReviewHistoryOf(id).stacks`
  maps it to the region's `ReviewHistory`.
- `ReviewBody.component.tsx` hands that to the region as `history`, and the region takes Undo and Redo from the
  caller's stacks whenever `history` is given (`ReviewRegion.component.tsx`, `useHistoryButtons`).
- The region's decisions start from the model's (`liveReviewStateOf`: `restored(toRegionDecisions(...))` over
  `ImportReview`), and its `keepState` writes nothing.
- No screen read `SavedProgress.review`. The only writer left was the upload step, which wrote `review: O.none()`;
  the Review step only cleared the record on Confirm.

The inventory names "the catalog's `startState`": there is no such function now. Its two halves are
`liveReviewStateOf` (the decisions) and `liveReviewHistoryOf` (the stacks).

## What changed

- `SavedProgress` is version 2: `version`, `step`, `file`, `unticked`, `decided`, `needed`, `savedAt`. `review`
  is gone, and with it `StoredReview`, `StoredStep`, `storedReview`, `restoredReview`, `DraftStep`, `ReviewDraft`,
  `toDraft` and `fromDraft`. Nothing outside the review package's own tests used the last four.
- The localStorage key stays `progress:v1:...`: the key's `v1` is the key scheme, not the record's version.
- A version 1 record fails to decode, so `progressAt`'s `Atom.kvs` reads it as none, leaves the text alone, and the
  next write puts a version 2 record in its place.
- `docs/standards/saved-progress.md`, `undo.md`, `docs/kit.md` and `docs/review-table.md` now say the history is
  the server's. Their checks are unchanged: three decisions, Ctrl+Shift+R, the three are there and Undo takes back
  the last.
- Ledger entries for the removed exports went from `packages/review/ledgers/docs-reviewed.json`, and the
  `test-asserts` counts follow the asserts removed.

## The tests

- `packages/review/test/SavedProgress/SavedProgress.test.ts`: a property that any generated version 2 progress is
  written as JSON text and read back the same, version 2 and with no `"review":` key; a version 1 record at its
  literal key reads as none, is left as it is until the next write, and that write leaves a version 2 record
  without decisions. The old property (decisions and history through storage) went with what it tested.
- `packages/review/test/Draft/DraftFormat.test.ts`: its two cases are replaced. The fixture
  `draft-before-the-move.txt` is a version 1 record and reads as none; the next write over it is version 2 with no
  decisions, read back the same.
- `packages/review/test/SavedProgress/StoredKeys.test.ts`: the pinned texts are version 2, and the same progress as
  version 1 wrote it (decisions, undo and redo in it) reads as none and is replaced.
- `packages/catalog/web/test/Draft/DraftModel.test.ts`: with the catalog on the memory host, three rows decided
  through the model, then a new registry (the page after a reload) reads `liveReviewHistoryOf(...).stacks`. Its undo
  stack is the three steps, newest first, its redo stack is empty, and the browser's storage holds nothing and was
  written nothing.
- The tests that went through `toDraft` and `fromDraft` (`Review.test.ts`, `TotalCells.property.test.ts`,
  `ReviewRegion.atoms.test.ts`, `UndoHistory.test.ts`) keep their assertions on the state itself.

## A person's unfinished review stays whole

`DraftFormat.test.ts` held "a person's unfinished review is never thrown away by a new build". That rule still holds,
because the review no longer lives in this record. Each press is a command the tab stores in its review queue
(`ReviewActStorage.rules.ts`, `StoredWaiting`) before sending it, and sends again after a reload until the model
answers it. What the model accepted is read back as the decisions (`ImportReview`) and the history (`MySteps`), in
this tab, another tab or another device. So reading a version 1 record as none drops only the browser's copy of
decisions the server already holds; no screen had read that copy since the review moved to the model.

## What reading version 1 as none does lose

A version 1 record also holds `step`, `file`, `unticked`, `decided` and `needed`, and those go with it, once, on
the first visit after the deploy:

- an upload that stopped before the server had the file no longer offers Continue (the file itself stays in
  IndexedDB under the same key, no longer offered);
- the fix groups the person unticked on an import in review come back ticked.

The decisions themselves and their history are not affected. Whether to read version 1 by dropping only `review`
instead is put to the orchestrator.

## Not run

By the lane's rule nothing was run locally (no test, type check, law or lint). The tests were not seen to pass, and
nothing was seen on screen.
