---
type: History
title: "catalog-19: the Result step reads the model"
description: What the Result step reads since catalog-19, what holds it and what is left.
---

# catalog-19: the Result step reads the model

**catalog-19** `doing`: the Result step reads the model. `resultAnswerOf`
(`packages/catalog/web/src/Result/ResultRead.atoms.ts`) asks `ImportResultCounts` with the receipts the page owes and
the import status watch's position as `atLeast` (`atLeastShown`, shared with `importReviewOf`); once `Written`, it
reads every page of `ImportOutcomes` (500 a page) and makes the two into the `ImportResult` the step takes, decoded
through its schema so `addsUp` still refuses counts that are not the rows. `Writing`, and a wait past the bound
(`ConsistencyTimeout`), say "Writing your items" with who and when and no count, and offer no take-back
(`ResultWriting.component.tsx`, catalog-23's screen half), asking again every 2 seconds
([decision](../../../decisions/2026-11-30-a-slow-write-keeps-saying-writing-your-items.md)). `ImportNotFound` and
`NotConfirmed` keep today's read, `ImportView.result` (Benjamin's answer of 2026-12-10, "An import the model has no
record of keeps its old Result", recorded on the branch `alchemy-domain-uptake/decisions-2026-12-10`). `ImportPage`
draws the step from that read (`ResultShown.component.tsx`), and `shownRowsOf` takes its rows from the same read, so
the counts and the table come from one answer. Held by `packages/catalog/web/test/Result/ResultRead.test.ts` (three
pages read in order into a result that adds up; counts the rows do not add up to refused; `ImportNotFound` gives the
stored result; `Writing` gives no rows though the stored read holds some); `ResultRows.test.ts` and
`ImportPage.test.ts` now give a model with no record of the import. Not run on the machine that wrote it: CI is the
check, and nobody has looked at the step on screen. Left: Activity reads `importLineRow` (catalog-17's next step:
both tables, each import line once, his answer of 2026-12-10); the step's read of `TakeBackPreview` in place of
`ImportView.takeBack` (catalog-21); `ImportView.result` leaves the contract once no import without a model record
remains.

catalog-23 closes with this change and needs no code of its own. The model's half is already in main: `ImportConfirmed`
names its plan, `MarkItemsWritten` records `ItemsWritten` once (`CatalogApis.api.test.ts`, the `mark-first` and
`mark-repeat` presses), `TakeBackImport` is refused `ItemsStillBeingWritten` until it is recorded
(`CatalogApis.api.test.ts:368`, `CreateItems.test.ts:289`), the rule `OnlyAConfirmWithItemsWrittenIsTakenBack` is in
the lock with its mutant, and the refusal has its sentence (`ReviewFailure.catalog.ts`). Its one hold was the Result
step's "Writing your items" read from the model, which this change makes.
