---
type: History
title: "Moves 3 and 4 read again, 2026-12-10"
description: Every open item of moves 3 and 4 read against main at 72a1ddf3e5, what is done but still marked open, what can be built now and what waits.
---

# Move 3 (and move 4) read against main, 2026-12-10

Read-only, from `origin/main` at **72a1ddf3e5**, with `git show`, `git grep` and `git ls-tree`. No test, type check,
law, lint, fallow or turbo was run. Open pull requests are from `gh pr list --state open --limit 60` (19 open); the
two capped at 100 files (#1623, #1607) were listed in full through the API.

Sources: `goals/alchemy-domain-uptake/PLAN.md` ("Move 3", its layer table, "Move 3 after the December 3 audit"),
`INVENTORY.md` (each item's "Fails without it"), `history/2026-12-04-move-3-reaudit.md`,
`history/2026-12-05-catalog-06b-the-store-decide-goes.md`, plus `history/2026-12-03-move-3-audit.md`,
`history/2026-12-04-catalog-06a-...`, `history/2026-12-04-match-column-removed.md`.

Classes: **DONE** (the check holds on main), **BUILDABLE**, **WAITS**, **QUESTION**. "Held" means the two questions to
Benjamin about imports the model has no record of (`packages/catalog/domain/src/Import/Imports.handler.ts:1385`,
`:1484-1487`, `:1541-1545`, `:1584-1588`); their main change is not planned here.

## What changed since the re-read at 5ff6c87b

- #1105 (catalog-07: `/mapping` gone), #1145 (`ImportStore.matchColumn` gone), #1159/#1163 (Review always reads the
  live review, confirms through its own atom), #1189 (`PUT /:id/decisions`, `Waited.rules.ts`, `draftWorld*.ts` and
  18,600 lines gone), #1207 (the store's `decide` gone), #1158 (an import started before the model shows a notice,
  decision `decisions/2026-12-04-...-is-loaded-again`, so only modeled imports reach Review).
- Also touching the move: #1519 (Result names the parts of Not imported; "Changed after Confirm" is its own part,
  `decisions/2026-12-09-a-row-changed-after-confirm-is-its-own-part.md`), #1530 (writer and walk wait for `ItemRows`),
  #1614 (a take-back batch refused part-way stores none), #1577 (confirm-plan sweep on the Worker's cron), #1374 (the
  aisle label on `item`, which the model's `Item` does not carry).
- `Rematch.slow.test.ts` and `StaleAccepts.slow.test.ts` are gone from `apps/inventory/test/server/`.

## Move 3

| Item | Class | Evidence, or what is missing | Files | Size | Overlap / waits |
| --- | --- | --- | --- | --- | --- |
| catalog-02 | DONE | `test/Texts.property.test.ts` (plan, "Built on 2026-11-29") | `packages/catalog/domain` | — | — |
| catalog-03 | BUILDABLE (part a); part b is move 9 | The four act commands' refusals have words, held by the type of `RefusalSentences` (`packages/catalog/web/src/Draft/ReviewActFailure.rules.ts:257-300`). No test lists every `Catalog.commands` rejection against the table. Missing: that test, with a named list for the tags only an `/api/v1` handler meets (`PlanBehind`, `NotWhatWasShown`, `CountsDoNotAddUp`, `MoreKeptThanInForce`, `ItemsStillBeingWritten`, `StillBeingTakenBack`, `ConfirmStillSaving`, `AlreadyStaged`, `HasItemsInForce`, `NotImported`, `NotClosed`: the handler maps them to `DraftBusy` and contract errors, `Imports.handler.ts:1394`, `:1491`, `:1536-1538`). The words are decided (research 11 and the three decisions of 2026-12-03) | new `packages/catalog/web/test/Draft/ModelRefusals.test.ts`; maybe `ReviewActFailure.rules.ts` | S | none; ship with web-21 |
| catalog-04 | DONE | `test/CatalogApis.api.test.ts`; `CatalogMember.api.ts` lists 6 commands | — | — | — |
| catalog-05 | DONE | `ImportReview.api.test.ts`, `ActReplies.api.test.ts`, `DraftRows.test.ts`; D1: `apps/inventory/test/server/DraftStore.slow.test.ts` "materializes one finished upload…", `StagedTableHeld.slow.test.ts` | — | — | — |
| catalog-06 | DONE but marked open | Endpoint gone (#1189), store `decide` gone (#1207); `git grep SaveRequest\|Waited.rules` finds only a comment (`Rematch.rules.ts:227`) and a mutants README. The check's "repository test that the imports group has no `decide` endpoint" does not exist | see host-19 | S | the missing test is host-19's |
| catalog-07 | DONE but marked open | `/mapping` gone (#1105), `matchColumn` gone (#1145), `MatchColumn.api.test.ts`, `Texts.property.test.ts`, `DraftRowsTwice.slow.test.ts:361`, `DraftStore.slow.test.ts:567` | — | — | — |
| catalog-08, 09, 10, 12, 13, 15 | DONE (model halves and D1 adapters, Dec 3 audit) | `OutOfForce.test.ts`, `DraftRows.test.ts`, `Group.story.test.ts`, `ImportReview.api.test.ts`, `MySteps.api.test.ts`, `ItemRows.test.ts`, `ItemRowStore.slow.test.ts`, `DraftStore.slow.test.ts:316` | — | — | catalog-12's leftover is a row of its own below |
| catalog-12, leftover | BUILDABLE | Review still works its review out from the old view: `reviewInputOf` reads `choices`, `storedItems`, `createdIds`, `suggestions` from `importViewOf` (`packages/catalog/web/src/Review/ReviewDraft.atoms.ts:69-83`), though `ImportReviewRead` carries all four (`packages/catalog/domain/src/Draft/ImportReview.query.ts:173-192`, `:326-340`). Only modeled imports reach Review since #1158, so the held questions do not touch this | `ReviewDraft.atoms.ts`, `ReviewStep.atoms.ts`, `LiveReview.atoms.ts`, tests in `packages/catalog/web/test/Review/` | M | none; must be looked at on screen |
| catalog-14 | DONE | `Item.prove.test.ts`, `Item.story.test.ts` | — | — | aisle label: see move 4 |
| catalog-16 | DONE (with the old D1 confirm beside it) | `ConfirmPress.api.test.ts`, `ConfirmDigest.property.test.ts`, `ConfirmBehind.slow.test.ts:215,297,338`, `ConfirmPlanStore.slow.test.ts` | — | — | the old write stays to move 4 and the held answer |
| catalog-17 | WAITS | Held. Server half built (`ImportBatchStore.slow`, `ImportBatchesHosted.slow`); Activity still reads today's tables | — | — | held; Result files overlap #1600 |
| catalog-18 | DONE but marked `doing` | `CreateItems.test.ts`; #1530; Worker: `Stack.slow.test.ts:469` reads `ItemsWritten` 155 | — | — | — |
| catalog-19 | WAITS | Held. Buildable ahead: a parity test that the parts #1519 shows (`packages/catalog/web/src/Result/ResultParts.rules.ts`) come out the same from `ImportOutcomes` as from `ImportView.outcomes` on the messy sample, "Changed after Confirm" included (`ImportBatches.rules.ts:67,222` writes that reason; the needs/cannot split was not checked) | `apps/inventory/test/server/ImportBatchesHosted.slow.test.ts` | S | held for the main change; Result screen overlaps #1600 |
| catalog-20 | DONE | Stories; `CatalogApis.api.test.ts`; `TakeBack.slow.test.ts:432-463` (`kept` 1, `keptReplaced` 1) | — | — | — |
| catalog-21 | WAITS (screen half) | Model half done (`TakeBackPreviewHosted.slow.test.ts`); no screen reads `TakeBackPreview` | — | — | held; #1600 touches `ResultStep.screen.tsx` |
| catalog-22 | DONE but marked `doing` | `TakeBackItems.test.ts`, `TakeBackHosted.test.ts`, `TakeBack.slow.test.ts`, #1614 | — | — | — |
| catalog-23 | WAITS | Held (the Result step's "Writing your items"); `ItemsStillBeingWritten` and `MarkItemsWritten` exist | — | — | held |
| catalog-24 | DONE | `ReopenRemove.api.test.ts`; `DraftStore.slow.test.ts:316,532` (reopen and removal round trip; removal redelivery inert) | — | — | — |
| catalog-25 | DONE | `ConfirmPlanExpiry.story.test.ts`, `apps/model/test/ConfirmPlanSweep.test.ts`, `ConfirmPlanSweep.slow.test.ts`, #1577 | — | — | — |
| catalog-26, catalog-27 | dropped / closed | decisions of 2026-12-03 | — | — | — |
| catalog-28, access-05 | DONE (re-audit) | `SuggestionRecorded.slow.test.ts` | — | — | — |
| catalog-29 | DONE | Model readers: `ImportStatus.api.test.ts:467-529`. `git grep` finds no comparison of `confirmedAt`, `topGroup` or `lastGroup` with 0 in `packages/catalog/web/src`; no test guards it | optional guard test | S | — |
| catalog-30 | DONE | `Waited.rules.ts` and its three test files removed in #1189 (catalog-06a history) | — | — | — |
| host-14 | DONE | `apps/model/src/Catalog.host.ts`, `ModelWorker.test.ts`, `Stack.slow.test.ts:722` | — | — | the preview measurement of a group act and a confirm is his |
| host-15 | DONE | `CatalogHandlers.api.test.ts` | — | — | — |
| host-16 | WAITS | `choicesJson`, `movesJson`, `takenBackJson`, `revision` are still read: by `GET /imports/:id` (`internal/importReads.ts:62-64`, `reviewOf` at `Imports.handler.ts:608`) and by the confirm's old judging (`Imports.handler.ts:825-833`) | — | — | catalog-12 leftover first, then the confirm's old write (held, and move 4) |
| host-17 | DONE (one part not seen) | `CreateItems` runs on Durable Objects: `Stack.slow.test.ts:469-540`. "Fails without the binding" not tested; one object class per saga not checked | — | — | — |
| host-18 | DONE | `ConfirmBehind.slow`, `ConfirmRevision.slow.test.ts:227,307,359` | — | — | — |
| host-19 | BUILDABLE | No test lists `/api/v1`'s endpoints. `SharedSchemas.test.ts:146-153` checks statuses only. Missing: a test reading the assembled contract that fails on an endpoint outside a written list (today's list, without `decide` and `mapping`), which also closes catalog-06's and web-09's checks. Narrowing `servicesWith` waits on `GET /imports/:id` leaving | new `packages/catalog/contract/test/ImportsEndpoints.test.ts` (or `apps/inventory/test/server/ApiSurface.test.ts`) | S | none |
| host-20, host-21, host-22, host-23 | DONE | `ItemRowsRebuilt.slow`, `Correlation.slow.test.ts:57`, `StagedTableHeld.slow`, `PolicyRetries.story.test.ts` | — | — | — |
| tests-15 | WAITS | The twin's `commit`, `takeBack`, `reopen`, `remove` stay with the old D1 writes (`ImportStore.port.ts:1317-1324`, `:703`, `:981`) | — | — | the old writes leave with move 4's Items page and the held answer |
| tests-16 | WAITS (rest DONE) | Waited cases moved (06a, 06b tables); `StoryCoverage.test.ts` lists commands. Left: `StaleDecisions.test.ts`, `MatchTakeBacks.test.ts` hold `withoutStaleDecisions`, which the confirm still calls (`Imports.handler.ts:583`, `:833`) | — | — | goes with web-26 (a) |
| tests-17 | DONE but marked `doing`; property BUILDABLE | `draftWorld*.ts` deleted (#1189); the draft tests drive the model in memory (`packages/catalog/web/test/Draft/DraftModel.test.ts:164`, `:278`, `:416`, `:510`, `support/modelWorld.ts`). Missing: the queue's property over random orderings with one and two tabs | new `packages/catalog/web/test/Draft/ReviewActQueue.property.test.ts` | S-M | none; one PR with web-19 |
| tests-18, tests-19, tests-20, tests-24, tests-25 | DONE | Dec 3 audit and re-audit; `LongReasons.slow.test.ts:343`, `ImportsTwin.test.ts`, `ConfirmResult.slow.test.ts:159` | — | — | — |
| tests-21 | DONE (local) / WAITS (deployed) | Local whole flow: `Stack.slow.test.ts:469` (155 items, counts equal the items pages). Deployed run waits on an Access service token and stage of his (decision 2026-12-03, local only) | — | — | his |
| tests-22 | DONE (its check); leftovers WAIT | Two confirms at once: `ConfirmRevision.slow.test.ts:227`. The older-picture cases (`:77`, `:158`) stay while `ConfirmRequest` carries `revision` | — | — | web-26 (a) |
| tests-23 | DONE but marked open | `Rematch.slow` and `StaleAccepts.slow` removed; `OutOfForce.test.ts` | — | — | — |
| tests-26 | DONE | `apps/inventory/test/web/Shell/session.test.ts:1331` "asks once after a refusal and never records Dana's decision as Marcus" (catalog model client) | — | — | — |
| web-09 | DONE (client) | `Models.runtime.ts` binds the catalog member Api; `session.test.ts:1254`. The contract-groups test is host-19's | — | — | — |
| web-10, web-11, web-15 | DONE | `Receipts.atoms.test.ts`, `Predicted.atoms.test.ts`, `ImportPredict.property.test.ts`; Match sends with prediction (`Imports.atoms.ts:231-260`); review read waits on the match receipt (`:186`) | — | — | — |
| web-12 | DONE | `LiveReview.atoms.ts:107` (`ImportActs.watch`), `:790` (`ImportReview` with `atLeast`); fold tests in `packages/catalog/web/test/Review/ReviewModelFold*.fold.test.ts` | — | — | — |
| web-13 | WAITS | The org-switch case is handled on the HTTP read (`Draft.runtime.ts:301-305`, `ImportView.atoms.ts:50-67`), not on the model's reads | — | — | `GET /imports/:id` leaving the import page (catalog-12 leftover, web-26 b, then the held Result move) |
| web-14 | WAITS | Preload still asks `/imports/:id` early (`apps/inventory/src/web/Shell/Preload.browser.ts:85`); dropping it now would slow the page, since Review and Result still read that view | — | S | same as web-13 |
| web-16, web-18, web-24 | DONE | plan "Built on 2026-11-29"; web-24 seen on screen | — | — | — |
| web-17, web-22 | DONE (not read line by line) | Presses become commands (`ReviewPressAct.rules.ts`); `fold` from the model (`ReviewFold.rules.ts:379`) used by the fold tests | — | — | — |
| web-19 | DONE but marked `doing`; property BUILDABLE | Queue on the model: `QueuedCommand`, `RetryQueuedReviewAct.rules.ts`, `ReviewActStorage.rules.ts`; old save gone. Missing only the check's random-order two-tab property | as tests-17 | S-M | none |
| web-20 | BUILDABLE (cleanup) | The catalog no longer writes the review's decisions to saved progress (only clears them, `ReviewDraft.atoms.ts:125`), and undo comes from `MySteps` (`DraftModel.test.ts:416`). But the stored shape still keeps decisions with undo and redo (`packages/review/src/SavedProgress/SavedProgress.rules.ts:102-125`, `values/StoredReview.value.ts`), and `DraftFormat.test.ts` still holds that an old draft restores. Missing: version 2 without them, a version 1 record (`fixtures/draft-before-the-move.txt`) read as none | `packages/review/src/SavedProgress/*`, `packages/review/test/Draft/DraftFormat.test.ts`, `packages/review/test/SavedProgress/*` | M | #1625 touches `packages/review/src/Queue/ReviewQueue.runtime.ts` and `Region/RegionTable.runtime.ts` (next to it, not the same files). Check other users of `StoredReview` first (not checked) |
| web-21 | DONE (half a); half b BUILDABLE | (a) `packages/catalog/web/test/Draft/ReviewActOutcome.test.ts:50`. (b) No test takes every `CatalogMemberApi` command's rejects against `sayError`; `MatchColumn`'s are inside the act union, `ReopenImport`'s `NotClosed`, `StillBeingTakenBack`, `ItemsStillBeingWritten` are not (reopen is sent over HTTP, `Imports.atoms.ts:279`). `StillBeingTakenBack` has no row in research 11 | with catalog-03 | S | none |
| web-23 | DONE but marked `doing` | `ReviewHistoryAct.rules.ts:96`, `:139` read `MySteps` and `MyStepUnder`; `DraftModel.test.ts:416`, `:510` | — | — | — |
| web-25 | WAITS | Reopen and take-back put the answered `ImportView` in place (`Imports.atoms.ts:272-305`); removal is learned from the HTTP read (`ImportView.atoms.ts:50-67`) | — | — | held (these views are the Result's read); a removal followed through `ImportStatus.watch` could be built alone, but is of little use while the page reads `GET /imports/:id` |
| web-26 | (a) WAITS, (b) BUILDABLE | The screen already sends no rows (`ReviewConfirm.atoms.ts:219-226`: `madeOn {}`, `set {}`, `clear []`). (a) The contract still carries `revision`, `madeOn` and the delta (`packages/catalog/contract/src/Import/Decision.payload.ts:95-105`), and the confirm still judges them (`Imports.handler.ts:825-833`); Q2 already decided the smaller payload, but removing `revision` changes the fallback confirm of an un-modeled import. (b) `seen` and `shown` come from `ImportView.press` (`Press.payload.ts:22-57`); `ImportReviewRead` carries no press | (b): `ImportReview.query.ts`, `Confirm/ConfirmDigest.rules.ts`, `ReviewConfirm.atoms.ts` | (a) M, (b) M | (a) held; (b) `ImportReview.query.ts` is a block file, so `packages/catalog/domain/turbo.json` inputs may move, which #1623 also edits |
| web-27, web-28 | WAITS | Held (the Result move) | — | — | held; #1600 |
| catalog-03 b, catalog-28's cap on other commands | move 9 | — | — | — | — |

### Done but still marked open in PLAN.md

catalog-06, catalog-07, catalog-18, catalog-22, catalog-30, tests-17 (apart from the property), tests-23, web-19 (apart
from the property), web-23, and the items the December 3 audit and the re-audit called built while the layer table
still reads `doing` (catalog-05, 08, 09, 10, 12, 13, 15, 16, 20, 24, 25; host-14, 15, 17, 18, 20, 21, 22, 23;
tests-18, 19, 20, 22, 24, 25, 26; web-09, 10, 11, 12, 15). The plan's layer table and the `doing` notes on catalog-17,
catalog-18, catalog-22, web-19, web-21, web-23, tests-17 and tests-25 are behind the code.

## Move 4

Move 4 is open in practice: decision 42 ("today's page as one query") and the web-32 decision ("one event per
import") were answered on 2026-12-04 (`explorations/alchemy-domain/decisions/2026-12-04-*`). Two facts shape it:

- The model's `Item` and `itemRow` hold no aisle label (`git grep -i aisle` finds none in
  `packages/catalog/domain/src/Item` or `ItemRow*`); #1374 added it to `item`, `StoredItem` and `StoredItemEdit.rules.ts`.
  `EditItem`'s state and `ItemRows` must carry it.
- Items stored before the model have no `Item` instance and no `itemRow`. The Items page cannot read `ItemRows` alone
  until they do (Question 1).

| Item | Class | Evidence, or what is missing | Files | Size | Overlap / waits |
| --- | --- | --- | --- | --- | --- |
| catalog-31 | BUILDABLE | No `EditItem` (Item commands: create, replace, restore, remove). The edit goes through `ItemStore.edit` (`packages/catalog/domain/src/Item/Items.handler.ts:67-95`), and the take-back walk logs the disagreement (`TakeBackItems.saga.ts:355`) | `packages/catalog/domain/src/Item/commands/EditItem.command.ts`, `events/ItemEdited.event.ts`, `Item.aggregate.ts`, `Item.transition.ts`, `Item.state.ts`, `ItemText.schema.ts` (aisle), `test/Catalog.lock.json`, `test/Item.*`, `turbo.json` | L | `packages/catalog/domain/turbo.json` and `package.json` are in #1623 |
| catalog-32 | BUILDABLE, same PR as catalog-31 | `ItemRows` has no `ItemEdited` input | `Item/ItemRows.projection.ts`, `ItemRowWrite.rules.ts`, `packages/catalog/host/src/ItemRowStore.adapter.ts`, `apps/inventory/test/server/ItemRowStore.slow.test.ts` | M | as catalog-31 |
| catalog-33 | WAITS | Decision 42 answered; reading `itemRow` would drop items stored before the model | — | L | Question 1; catalog-31/32 |
| catalog-34 | WAITS | as catalog-33; deleting `GET /items` is his (inventory "Blocked by") | — | M | Question 1, Question 2 |
| host-24 | WAITS | Items part with catalog-33/34; suggestions and assistant parts need decisions 43 and 44 (move 5) | — | M | — |
| tests-27 | BUILDABLE (`EditItem` stories) / WAITS (queries) | — | with catalog-31 | M | queries wait on catalog-33 |
| tests-28 | WAITS | needs `EditItem` and the queries | — | M | catalog-31, catalog-33 |
| tests-29 | BUILDABLE (`EditItem` half) / WAITS (queries) | — | with catalog-31 | S | — |
| web-29, web-30 | WAITS | — | — | M, S | catalog-33/34 |
| web-31 | WAITS | needs `EditItem` and `ItemsPage` to settle by | — | L | catalog-31, catalog-33 |
| web-32 | WAITS | `ItemsWritten` exists; while the legacy confirm writes `item` at once, the page is already current | — | M | catalog-33 |

**What could start now:** catalog-31 with catalog-32, with the `EditItem` halves of tests-27 and tests-29, in memory and
on D1. Until catalog-33, the Items page still reads `item`, so the edit must also keep writing it, as `ItemRows`
writes its own tables today. Order it after #1623, or rebase over it.

## Build order (BUILDABLE items)

Smallest and most independent first. Each bullet is one pull request; none touches another's files.

1. **Surface tests** (host-19, closing catalog-06's and web-09's checks; optionally catalog-29's guard): one test
   that lists `/api/v1`'s endpoints against a written list, and one that no `packages/catalog/web/src` file compares
   `confirmedAt`, `topGroup` or `lastGroup` with 0. Size S. Files: tests only, in `packages/catalog/contract/test`
   (or `apps/inventory/test/server`).
2. **Refusal words test** (catalog-03 a, web-21 b): every `Catalog.commands` and `CatalogMemberApi` rejection has a
   sentence, or is named as only met over `/api/v1`. Size S. Files: `packages/catalog/web/test/Draft/`, maybe
   `packages/catalog/web/src/Draft/ReviewActFailure.rules.ts`.
3. **Queue property** (web-19, tests-17): random orderings, one and two tabs, on `support/modelWorld.ts`. Size S-M.
   Files: a new test in `packages/catalog/web/test/Draft/`.
4. **Saved progress v2** (web-20): drop the review's decisions and undo/redo from the stored shape; read version 1 as
   none. Size M. Files: `packages/review/src/SavedProgress/*`, `packages/review/test/{Draft/DraftFormat,SavedProgress/*}`.
   Rebase over #1625 if it lands first.
5. **Review reads its inputs from the model** (catalog-12 leftover): `reviewInputOf` from `ImportReview`. Size M.
   Files: `packages/catalog/web/src/Review/{ReviewDraft,ReviewStep,LiveReview}.atoms.ts` and their tests. Look at it on
   screen.
6. **Confirm names the model's press** (web-26 b): `ImportReviewRead` carries `seen` and the digest; the confirm reads
   them there. Size M. Files: `packages/catalog/domain/src/Draft/ImportReview.query.ts`, `Confirm/ConfirmDigest.rules.ts`,
   `packages/catalog/web/src/Review/ReviewConfirm.atoms.ts`. After #1623 if `turbo.json` inputs move. Steps 5 and 6
   together take Review off `GET /imports/:id`, which unblocks web-13 and web-14 for Review (Result stays held).
7. **Move 4: `EditItem`** (catalog-31, catalog-32, tests-27 and tests-29 halves), with the aisle label in the item's
   state. Size L. Files: `packages/catalog/domain/src/Item/*`, the lock, `packages/catalog/host/src/ItemRowStore.adapter.ts`,
   `Items.handler.ts`, slow tests. After #1623.

Optional, ahead of the held answer: catalog-19's parity test of the Result's parts read from `ImportOutcomes` (S, a slow
test only).

## Questions

**Question 1 (move 4: catalog-33, 34, web-29 to 32, tests-28).** Items stored before the model have no `Item` instance
and no `itemRow`. When the Items page reads `ItemsPage` over `ItemRows`, how do those items get there? No recorded
decision answers it (Q13 covers seeds, not stored items). It may fold into the held questions about imports the model
has no record of.

- **Seed them once with `CreateItem` (Recommended).** A one-time command sends each stored item to the model, as Q13's
  seed does, so `ItemRows` is the one source and the Items page loses nothing. Their import and confirm are unknown.
- **The Items page keeps reading `item`.** `ItemRows` also writes `item`, so there are two writers of one table and
  move 4's queries read the old table.
- **Ask it with the held questions.** Move 4's queries wait for that answer.

**Question 2 (catalog-34).** The inventory says deleting `GET /items` is his. Eight test files read it.

- **Make it the query `ItemsBySku` and remove the endpoint once the screens use it (Recommended).** One read path, as
  decision 31 does for the other reads.
- **Keep the endpoint beside the query.** Nothing changes for callers, but two paths answer the same read.

Not raised as a question: the words for `StillBeingTakenBack` reached through the member Api. A person only meets it
over HTTP, where it reads as "still being taken back" (`DraftBusy`, `Imports.handler.ts:1538`). The test can name it
in its HTTP-only list.

## Not checked

- Nothing was run. No test was seen passing, and no screen was looked at.
- Layer 4 items marked DONE (web-17, web-22, web-12) were read by file and test name, not line by line.
- host-17: one Durable Object class per saga, and the case without the binding.
- Whether `ImportBatches`' outcome rows hold #1519's needs/cannot split (`UnsettledOutcome`) the way the Result
  reads it from today's tables.
- Whether anything besides the catalog's Review reads `StoredReview` or the saved undo history (the gallery, other
  screens) before web-20 drops it.
- The access-05/catalog-28 slow test and host-21's correlation test were taken from the re-audit and the file list,
  not reread.
- The 40 inventory items marked _not verified_ were judged by their "Fails without it" only.

## Answered since

Benjamin answered the two held questions and both questions above on 2026-12-10, each as recommended:
[old Result for an import the model has no record of](../../../decisions/2026-12-10-an-import-the-model-has-no-record-of-keeps-its-old-result.md),
[Activity reads both tables](../../../decisions/2026-12-10-activity-reads-both-tables-without-doubles.md),
[items stored before the model are seeded once](../../../explorations/alchemy-domain/decisions/2026-12-10-items-stored-before-the-model-are-seeded-once.md)
and [GET /items leaves](../../../explorations/alchemy-domain/decisions/2026-12-10-get-items-leaves-when-the-items-page-is-a-query.md).
