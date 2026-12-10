---
type: History
title: "The refusal words test, 2026-12-10"
description: Item 2 of the moves 3 and 4 build order (catalog-03 a, web-21 b). One test reads every refusal of the catalog's model and its member's Api and holds that each is said in words, or named as met only on the server side.
---

# The refusal words test, 2026-12-10

Built on `alchemy-domain-uptake/catalog-03-refusal-words`, from `origin/main` at 0872f58961. No test, type check,
law, lint, fallow or turbo was run here: CI is the first run.

## What was built

`packages/catalog/web/test/Draft/ModelRefusals.test.ts`, with its lists in `ModelRefusals.data.ts` beside it.

- The refusals come from the code: `Catalog.commands` and `CatalogMemberApi.commands`, each command's `rejects`, each
  rejection once by its `tag`. One example of each is built from its own schema (`Arbitrary.schema`, seed 17) and said
  through `sayError` after `installReviewActFailures()`, as the app does at start.
- A refusal reads "without words" when `sayError` answers what it says of a failure it knows nothing of ("Something
  went wrong"), or a blank title or sentence.
- Test 1: the refusals without words are exactly the two written lists, `metOnlyOverApiV1` (11) and `metOnlyBySagas`
  (2). A new refusal without words fails, and so does a listed one that has gained words or no longer exists.
- Test 2: every refusal of a command the member's Api serves has words, except the commands the screen still sends
  over `/api/v1` (`sentOverApiV1`: `ReopenImport`, `Imports.atoms.ts` `reopenImport`). The list must name only
  commands the Api serves.

## The lists

Met only over `/api/v1` (the handler sends the command; `Imports.handler.ts` maps the refusal to `DraftBusy`,
`DraftMoved`, the import as it is, or nothing): `AlreadyStaged`, `ConfirmPlanExpired`, `CountsDoNotAddUp`,
`HasItemsInForce`, `ItemsStillBeingWritten`, `MoreKeptThanInForce`, `NotClosed`, `NotImported`, `NotWhatWasShown`,
`PlanBehind`, `StillBeingTakenBack`.

Met only by the sagas (`CreateItems`, `TakeBackItems` catch them): `ChangedSince`, `ItemNotFound`.

Against the inventory's list for catalog-03: `ConfirmStillSaving` is not in it, because no command declares it (the
confirm's press rules fail with it on the server); `ConfirmPlanExpired`, `ChangedSince` and `ItemNotFound` are added,
because the model's commands declare them.

## What the reading found, not built

- Every refusal a screen meets from the model (`MatchColumn` and the four review acts) has words through
  `installReviewActFailures`. None is missing words, so nothing was added to `ReviewActFailure.rules.ts`.
- The English words installed there are not the sentences decision
  `2026-12-03-fifteen-refusals-are-said-in-research-11-s-drafted-words` chose (for example `NotYourStep` reads "You
  can only undo your own steps that are still in effect …", where the decision chose "Nothing was undone. Row 12 no
  longer holds the decision you made …"). The decision says the words are worded per act with the file and the row,
  and "Not built by this decision". This test holds only that words exist, not which.
