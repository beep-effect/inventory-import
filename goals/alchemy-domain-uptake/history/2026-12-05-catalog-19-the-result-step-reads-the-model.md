---
type: History
title: "catalog-19: the Result step's move onto the model, held at an import the model has no record of"
description: What moving the Result step and Activity onto the model's tables needs, read against main at 5ad93a5b, and the question that holds it before any code changes.
---

# catalog-19: the Result step's move onto the model, held

Read from `origin/main` at 5ad93a5b. Nothing was built: the reading found a case no decision settles, for the Result
step and for Activity alike. No test was run; everything below was checked by reading.

## What is ready

- The condition of [the old save's decision](../../../explorations/alchemy-domain/decisions/2026-12-03-the-old-save-stays-until-retired-and-gates-the-result-move.md)
  is met: #1189 removed `PUT /:id/decisions`.
- `ImportResultCounts` and `ImportOutcomes` are on `Catalog` and the member Api, served by `ImportResultStoreD1`.
  `ResultCounts` is `NotConfirmed`, `Writing` (who and when, no count) or `Written` (the five counts, the rows and
  the fixed values, refused unless they add up). `ImportOutcomes` pages `RowOutcome` with a cursor, 500 at most.
- The screen can wait for the items without a receipt from the confirm. The confirm is still the site's
  `POST /imports/:id/commit`, which answers an `ImportView`, not a receipt. The import's status watch
  (`importMatching.shown`) carries the import's stream position, and `importReviewOf` already passes it as `atLeast`.
  `catalogModel.queried` asks again by itself after `ConsistencyTimeout` (`askedAgainWhenBack`), which is what the
  [decision on a slow write](../../../decisions/2026-11-30-a-slow-write-keeps-saying-writing-your-items.md) asks for.
- The screen needs no new number. `Written` carries everything `ResultStep` reads from `ImportResult`: who, when, the
  five counts, the fixed rows and cells, and the rows once every page is read. `view.history` and `view.takeBack` stay
  on `ImportView`, since the take-back preview is catalog-21's screen half.

## What holds it

Some confirmed imports have no record in the model. Today they still finish in D1 alone: Confirm, Take back and
Reopen fall back to the old write and log it (`Imports.handler.ts`, "The catalog's model has no record of the
import", by the
[decision of 2026-11-30](../../../decisions/2026-11-30-an-import-the-model-has-no-record-of-finishes-as-before.md)).
The same holds for every import confirmed before the confirm went through the model. The deployed copies keep these
rows: migration 0016 copies `importBatch` and `importOutcome` across.

- **The Result step.** For such an import, `ImportResultCounts` checks the model's import first, finds no
  organization and answers `ImportNotFound`. A screen that reads only the model would show no result for an import
  whose Result step reads correctly today. "Start empty" (decision 37) says no row is carried in. It does not say
  what a confirmed import shows, and the decision that keeps these imports working says only that it ends "when every
  import has a model record".
- **Activity.** `ImportBatches` has written a line to `importLineRow` for each confirm and take-back since it was
  hosted, while today's confirm and take-back also write theirs to `activity`. A read of `importLineRow` alone loses
  every earlier line, and every line for an import the model has no record of. A read of both tables shows two lines
  for each confirm since the hosting. The
  [Activity decision](../../../explorations/alchemy-domain/decisions/2026-12-03-activity-reads-the-model-s-import-lines-with-the-result-move.md)
  chose the timing. It named "a rule for older lines and failed-confirm lines" as unsettled and did not settle it.

Both are questions for Benjamin, sent up with this note. Code that reads the model and keeps the old read for these
imports would decide them, and so would code that drops them, so neither was written.

He answered both on 2026-12-10, each as recommended: the Result step keeps the old read for an import the model has no
record of ([decision](../../../decisions/2026-12-10-an-import-the-model-has-no-record-of-keeps-its-old-result.md)), and
Activity reads both tables, each import line once
([decision](../../../decisions/2026-12-10-activity-reads-both-tables-without-doubles.md)).

## What remains, once answered

1. The Result step: an atom that reads `ImportResultCounts`, then every page of `ImportOutcomes`, with the status
   watch's position as `atLeast`. The `Written` answer and the rows go into the `ImportResult` the screen already
   takes, so the schema's `addsUp` still guards the client. `Writing` shows "Writing your items" with no count.
   `ImportPage` passes that atom's answer in place of `view.result`.
2. Activity: whichever read the answer gives, plus removing the `activity` line from today's confirm and take-back in
   the same change (`internal/importConfirm.ts`, `internal/importTakeBack.ts`, `auditLine`).
3. Tests: `ResultRows.test.ts` fed from the two queries; `ImportBatchesHosted.slow.test.ts` and
   `ConfirmResult.slow.test.ts` already show 155, 0, 0 and 45 adding up to 200 through the queries, and stay as they
   are; the Activity slow tests count one line for each confirm and take-back.
