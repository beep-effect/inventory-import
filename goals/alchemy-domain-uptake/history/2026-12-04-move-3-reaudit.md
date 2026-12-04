---
type: History
title: "Move 3's open items read again, 2026-12-04"
description: The items the December 3 audit left open, read against main at 5ff6c87b, what each still lacks and what it waits for.
---

# Move 3's open items read again, 2026-12-04

Read from `origin/main` at 5ff6c87b, against the [December 3 audit](2026-12-03-move-3-audit.md), which read
cb1ddcb6. ui-grammar step 12 has closed since ([its close](../../ui-grammar/history/2026-12-03-ui-grammar-close.md)), so
`packages/catalog/web` is no longer frozen.

## Done since the audit

| Item | What closed it | What holds it |
| --- | --- | --- |
| catalog-28, access-05 | [#861](https://github.com/beep-effect/inventory-import/pull/861): the site sends `RecordSuggestion` with the acting agent in a header (`Models.service.ts`) | `test/server/SuggestionRecorded.slow.test.ts` |
| host-20 | [#870](https://github.com/beep-effect/inventory-import/pull/870): `ItemRows` emptied and rebuilt at version n+1 equals a fresh build | `test/server/ItemRowsRebuilt.slow.test.ts` |
| host-22 | [#870](https://github.com/beep-effect/inventory-import/pull/870): the staged table read while the projections are held back | `test/server/StagedTableHeld.slow.test.ts` |
| tests-25 | [#883](https://github.com/beep-effect/inventory-import/pull/883): one file through a confirm, a second import and a take-back on the memory host, with events, Result and item rows agreeing | `test/server/ImportsTwin.test.ts` |
| catalog-07, the slow test | [#877](https://github.com/beep-effect/inventory-import/pull/877): a `ColumnMatched` handed to `DraftRows` twice writes one "Matched a column" line | `test/server/DraftRowsTwice.slow.test.ts` |
| catalog-21, the model's half | [#851](https://github.com/beep-effect/inventory-import/pull/851): `TakeBackPreview` on `Catalog` and the member Api, its store hosted | `test/server/TakeBackPreviewHosted.slow.test.ts` |

## Still open

| Item | What is missing | Waits for |
| --- | --- | --- |
| catalog-07 | `POST /:id/mapping`, the handler's `match` and `ImportStore.matchColumn` remain. No screen calls the endpoint since web-24; only tests do (about 12,000 lines across `MatchAtomic.slow`, `Rematch.slow`, `StaleAccepts.slow`, `WaitedRows.slow`, the domain's `StaleDecisions`, `MatchTakeBacks`, `WaitedRows`, `WaitedRows.property`, `Endpoints` and the web's `DraftServer`) | nothing for the endpoint and the handler. The store's method is in `ImportStore.adapter.ts` (`internal/importColumns.ts`), which the Drizzle goal's step 14 converts last, so its removal is ordered with that owner |
| tests-23 | `Rematch.slow` and `StaleAccepts.slow` are not removed; the model's half is done | catalog-07's endpoint, in the same change |
| catalog-30 | `Waited.rules.ts` still judges the old save | layer 5: the old save (`PUT /:id/decisions`) leaves once web-19 retires its last caller, the fallback Review ([save callers](2026-12-03-web-19-save-callers.md)) |
| catalog-17, catalog-19, catalog-23 | Activity and the Result step still read the site's tables, not the model's | the old save's retirement, by Benjamin's two decisions of 2026-12-03 ([Result](../../../explorations/alchemy-domain/decisions/2026-12-03-the-old-save-stays-until-retired-and-gates-the-result-move.md), [Activity](../../../explorations/alchemy-domain/decisions/2026-12-03-activity-reads-the-model-s-import-lines-with-the-result-move.md)) |
| catalog-21, the screen's half | no screen reads `TakeBackPreview` | the Result move above |
| host-16 | the save still reads `revision`, `choicesJson`, `movesJson`, `takenBackJson` | layer 5 |
| tests-17 | `draftWorld.ts` keeps its server half | web-19's cutover |
| tests-22 | `ConfirmRevision.slow` keeps the older-picture cases | the old save's retirement |
| tests-21 | the local whole-flow case is built ([#888](https://github.com/beep-effect/inventory-import/pull/888)); the item is "his stage" | a test stage Benjamin deploys |

## What a retired `/mapping` takes with it

The old world's match and the model's are two paths that no longer meet. A screen's match is `MatchColumn`; the
model's `DraftRows` writes its own tables (`importDraftTakenBack` and its facts), never `importDraft.choicesJson`,
which the old save and its waited rule read. So with the endpoint gone, no match reaches the old save at all, and the
WaitedRows cases that set one up test a path no person can take. Their other cases, a save that waited across
another person's save, stay with the old save until layer 5.

## Follow-up: `ImportStore.matchColumn`

Once the endpoint is gone ([#1105](https://github.com/beep-effect/inventory-import/pull/1105)), nothing calls
`ImportStore.matchColumn`. It is removed from the port, the memory twin and `internal/importColumns.ts` in a small pull
request after the Drizzle goal's ImportStore part 3 merges, which already converts the column match. Removing it
earlier would conflict with the Drizzle owner's queued pull requests (the orchestrator's order, 2026-12-04).
