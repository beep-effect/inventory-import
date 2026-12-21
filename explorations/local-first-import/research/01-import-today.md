---
type: Research
title: What survives a lost connection today
description: The operator’s path from the file reader to stored results, the server dependencies and the tests run on the exploration base.
---

# What survives a lost connection today

At `fd11af8f56` a browser can keep the original file and retry a review action after a reload. It still needs the server to turn the file into an import, reopen the workspace and establish which inventory items already exist. [Benjamin wants a new file to reach Review while disconnected](../../../decisions/2026-12-21-offline-import-scope.md).

## Follow one item

The first data row of [items_clean.csv](../../../apps/inventory/public/samples/items_clean.csv) is SHH-9574, Oak Foam Insert, 3,845 on hand at 12.33 each, with two vendors. It is one of 25 rows. Suppose a colleague changed just this item’s cost while the operator was away. The copy on the device can explain its last comparison. Only the fresh check can establish what the operator would replace now.

| Step | What exists | Work the offline path needs |
| --- | --- | --- |
| Enter | [Session atoms](../../../packages/access/web/src/Session/Session.atoms.ts) retain a previous actor on refresh failure. Before the first session response there is no actor. The [shell](../../../apps/inventory/src/web/Shell/Shell.atoms.ts) counts unsent work before leaving. | Recognize a prepared browser after a restart. Validate its account, organization and offline deadline before exposing rows. Keep live requests blocked until the server confirms membership. |
| Choose | [sendFile](../../../packages/catalog/web/src/Upload/UploadStep.runtime.ts) keeps the chosen Blob in [IndexedDB](../../../packages/review/src/SavedProgress/SavedFile.browser.ts) alongside progress. Continue can reread it. The sample button fetches a file. | Exercise actual local CSV and XLSX selection. Preserve sheet choice and a recoverable source until local staging is durable. Account for storage denial and cancellation. |
| Parse | [The reader worker](../../../packages/catalog/web/src/Reading/Reader.main.ts) returns a head, workbook information and numbered pieces. [Input limits](../../../packages/catalog/domain/src/Reading/Spreadsheet.rules.ts) include 10 MiB for CSV, 3 MiB for XLSX and 64 MiB expanded. [Chunking](../../../packages/catalog/domain/src/Staging/Upload.rules.ts) limits encoded pieces. | Keep this parser, schema decoding, limits and progress. Store each completed piece and verify counts before declaring the local table complete. Make the worker and lazy reader code available offline. |
| Stage | [Upload atoms](../../../packages/catalog/web/src/Upload/Upload.atoms.ts) mint an upload key on Head and call `beginUpload`, `putChunk` and `finishUpload`. [The handler](../../../packages/catalog/domain/src/Import/Imports.handler.ts) checks the editor, counts and sequence. It returns a finished draft on a repeat finish. [StageImport](../../../apps/inventory/src/server/Models.service.ts) coordinates the model and projection. | A new offline file has no server ID yet. Keep a local draft ID, original upload key, piece sequence and durable binding to the returned ID. Retry the same request after an ambiguous response. Send parsed rows through the current protocol. |
| Match | [Column matching](../../../packages/catalog/web/src/Match/ColumnMatch.rules.ts) uses the header and choices. [Import atoms](../../../packages/catalog/web/src/Import/Imports.atoms.ts) predict and send a command. | Persist the effective mapping and its order relative to edits. A new mapping can invalidate an earlier decision. Matching does not currently share Review’s durable queue. |
| Review | [The review function](../../../packages/catalog/domain/src/Review/Review.rules.ts) combines table, choices, decisions, stored items, created row IDs, suggestions, formatters and the row reader. [ImportReview](../../../packages/catalog/domain/src/Draft/ImportReview.query.ts) supplies decisions and a confirmation picture. The table travels separately. | Supply the same inputs locally. Compare both original and edited SKUs. Keep provisional comparisons visibly dated. An incomplete inventory copy cannot prove a missing SKU is new. Run deterministic checks without waiting for remote suggestions. |
| Save and undo | [Live Review](../../../packages/catalog/web/src/Review/LiveReview.atoms.ts) overlays a tab’s pending actions on the shared read and persists actions before sending. [Undo](../../../packages/catalog/web/src/Draft/ReviewHistoryAct.rules.ts) relies on the person’s server steps. | Retain tab ownership, claim abandoned work once, and distinguish a never-sent edit from a send whose reply was lost. Reconcile local undo with server history. |
| Confirm and Result | [commitReview](../../../packages/catalog/web/src/Review/ReviewBody.runtime.ts) waits for a ready, empty queue and aligned read. [The request](../../../packages/catalog/web/src/Review/ReviewConfirm.atoms.ts) names the press, `seen`, `shown` and revision. [prepareConfirm](../../../apps/inventory/src/server/Models.service.ts) reads current data before `ConfirmImport`. [Stored outcomes](../../../packages/catalog/host/src/ImportResultStore.adapter.ts) supply the result. | On reconnect, finish staging, reconcile edits and reread before asking the person. A press on a stale plan can still fail. Never queue Confirm or infer success from a local count or a sync cursor. |

## What must survive the change

- [The import rules](../../../CLAUDE.md#rules-for-an-import) require visible fixes, reversible choices and five row outcomes. Ready, Needs a decision, Cannot import, Left out and Already there still add up to the file. A pending comparison describes confidence in the preview separately from these outcomes.
- [Review decisions](../../alchemy-domain/DECISIONS.md) keep pending actions across reloads and separate live tabs. [Receipts](../../alchemy-domain/decisions/2026-11-27-retain-command-receipts.md) are retained for retries. The queue rereads `ImportReview` with `atLeast: receipt.commits`, including the group’s streams, before acknowledging an action.
- [Refusal handling](../../../packages/catalog/web/src/Draft/ReviewActOutcome.rules.ts) distinguishes competing decisions, changed group membership, a rematch, permission loss and a closed import. [Rematch recovery](../../../packages/catalog/web/src/Draft/RetryQueuedReviewAct.rules.ts) keeps surviving choices. A single last-write-wins rule would lose this information. Verify that choices excluded by a colleague’s Confirm are named even on a cold start into Result.
- [An earlier ruling](../../../decisions/2026-11-30-of-two-confirms-at-once-only-the-model-s-press-is-written.md) ties the winning press to the stored write. The handler still accommodates older imports and recovery. [Result counts](../../../docs/standards/after-confirm.md) come from what was stored. Check both the model path and compatibility cases.
- [Signing out](../../../decisions/2026-12-03-sign-out-erases-what-the-browser-kept-and-asks-if-something-is-unsent.md) names unsent files and decisions and offers a way to stay. [Switching organizations](../../../decisions/2026-12-01-switching-organization-locks-until-the-session-answers.md) cannot move work to the next member. Carry both rules into the worker, stored copies and queue.

## Checks run on 2026-12-21

From [catalog web](../../../packages/catalog/web/package.json), `bun run test test/Draft/` passed 84 tests in 15 files. This includes queue order, refusal recovery, storage failure and tab scope. From [catalog domain](../../../packages/catalog/domain/package.json), `bun run test` passed 125 tests in eight files with these arguments.

```text
test/ReviewFold.property.test.ts test/ReviewChoices.property.test.ts test/ConfirmChanged.test.ts
test/ReviewSums.test.ts test/ImportReview.api.test.ts test/Review.story.test.ts
test/ConfirmPress.api.test.ts test/Upload.story.test.ts
```

These tests exercise existing code. They do not prove a disconnected browser restart, offline file staging or synchronization to a real server.
