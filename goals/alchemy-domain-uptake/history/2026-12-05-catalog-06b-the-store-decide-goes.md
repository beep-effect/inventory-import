---
type: History
title: "catalog-06b: the store's decide goes, 2026-12-05"
description: The second half of catalog-06, once nothing but tests called the store's decide, with the tests-16 cases that were about it and the Use mine story.
---

# catalog-06b: the store's decide goes, 2026-12-05

The first half removed the row save endpoint. The app then had no callers of `ImportStore.decide`, and the remaining
callers were tests. [catalog-06a](2026-12-04-catalog-06a-the-row-save-endpoint-goes.md)

This second half removes the store's decide and rewrites those tests. A colleague's decision now
reaches the draft the way the screen sends it, as a `DecideRow` act that `DraftRows` writes.

## What left

- The port: `ImportStore.decide`, `ComparedAt` and the `Decided` union (`Import/values/Decided.value.ts`). The
  `draftTries` note now covers a match and a confirm only.
- The memory twin: `decideBy` and `decide` in `internal/memoryDrafts.ts`, and `decide` in `Catalog.memory.ts`.
- The D1 adapter: the decide batch in `internal/importLists.ts` (`bumpRevision`, `draftRevision`, `touchDecisions`,
  `countSave`, `upsertDecisions`, `clearDecisions`, `openChoices` and the `expected` guards of a list put), the
  `SaveWrite` statement in `internal/importKit.ts`, and the `decide` line of `ImportStore.adapter.ts`.
- The decide wrappers of `instrumentedImports.ts`, `FailedWrites.test.ts` and `FailedWrites.slow.test.ts`.
- Three WriteLimits cases that measured the save's batch ("the most rows one save may name", "a save of long typed
  values", "the save before the confirm is written"). Confirm still binds 31 values at most per statement.

What stays: `StoredDecisions.saves`, `lastSavedBy` and `lastSavedOn`, since the confirm still writes who saved a
decision last and `DraftStore.slow` reads `saves`; their columns stay, with no migration. `draftTries`, `withSaved`,
`readNow` and `stillAsRead` stay for the confirm and the match.

## What the rewritten tests do instead

- `apps/inventory/test/server/support/saved.ts` (`savedBy`) sends one `DecideRow` a row through `Models` as the person
  named, and waits for `ImportReview` to have read the last act. It no longer clears.
- `ConfirmRevision.slow.test.ts` stays slow: it checks D1, the handler and the commit's guard together. A colleague's
  act no longer moves the draft's revision (`DraftRows` writes the decision only), so a confirm made after it is
  answered `DraftMoved` at the staged revision, and the store's commit sent one revision ahead is `Moved`.
- `ConfirmRefusedAfterModel.slow.test.ts` makes the store's commit see a moved draft once, by sending it one revision
  ahead, in place of a colleague's save before the commit.
- `Endpoints.test.ts` writes a colleague's decision into the twin's state (`landed`), with the revision moved as a
  store write moves it, for the sparse read and the overtaken confirm.
- `Review.story.test.ts` gains the Use mine story: an act refused with `DecidedSince` is sent again naming that
  decision as seen, and is taken over it.

## Where each removed case is held now

| Removed case | Held by |
| --- | --- |
| Endpoints, "a confirm made on an older picture is DraftMoved and writes nothing; on the newer one it writes, unsent rows too" | `Review.story.test.ts`, "another person's act lands before the screen's own waiting act" (`ReviewMovedOn`), and `ConfirmRevision.slow.test.ts` |
| the store answers `moved` for the revision it was compared at | `ConfirmRevision.slow.test.ts`, the store's commit sent one revision ahead is `Moved` |
| the store answers `moved` when a save of what is stored came after the comparison | no longer a case: the model compares and records an act in one decision |
| Use mine: named again with theirs among them, written over theirs | `Review.story.test.ts`, "use mine: an act refused for a decision made since is sent again naming that decision as seen, and is taken over it" |
| WriteLimits, "the most rows one save may name" | no longer a case: no save batch exists, each act is one `DraftRows` write; a confirm's 50,000 unsent rows are held by "a confirm that writes every row of a file of 50,000" |
| WriteLimits, "a save of long typed values" | the heavy confirm cases, with 2,000 long rows as the confirm's unsent rows |
| WriteLimits, "the save before the confirm is written" | folded into the 50,000-row confirm as its unsent Replace of row 2 |

## What stays blocked

tests-15 still waits on layer 2: the twin's `commit`, `takeBack`, `reopen`, `remove` and `matchColumn` are untouched,
and so are the tests that call them.
