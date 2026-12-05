---
type: Decision
title: "Stored import records: new writes are checked, stored ones read leniently"
date: 2026-12-01
state: answered
governs:
  - packages/catalog/contract/src/Import/values/MatchTakeBack.value.ts
  - packages/catalog/contract/src/Import/values/ColumnMove.value.ts
  - packages/catalog/contract/src/Suggestion/values/Suggestion.value.ts#suggestionFromStored
  - packages/catalog/contract/test/StoredRecordsRead.test.ts
---

**Decision:** 7 findings in catalog-contract on stored import records, for example UploadHead.value.ts:28: an upload head can name two columns at the same index, and the Match step offers only the first, so the person cannot pick the second heading. A column letter can disagree with its index (StagedColumn.value.ts:21). A column move can point at itself (ColumnMove.value.ts:35), which silently changes which decisions apply. Note rows and take-back entries can repeat. One stored suggestion with an over-long model name aborts the read, and the review loses every suggestion (Suggestion.value.ts:213). Which rule for these records? Held by the package quality loop; shortlist round 2 ([shortlist](../goals/package-quality-loop/shortlist.md), "Upload rows").

**Answer:** Check new, read old leniently. New uploads and writes are refused when they break these rules. Stored records keep reading as they are, and a single bad stored suggestion is dropped instead of hiding all of them. I chose; the agent recommended the same.

**Why:** New records cannot mislead the Match step or the review, and an import stored before the rule still opens; one bad stored suggestion no longer hides the rest. Rejected: Check on read too (A stored import with one bad entry fails to open until someone repairs it); Leave as is (These cases can still mislead the Match step and the review).

**Where:** `packages/catalog/contract/src/Staging/values/UploadHead.value.ts:28`, `packages/catalog/contract/src/values/StagedColumn.value.ts:21`, `packages/catalog/contract/src/Import/values/ColumnMove.value.ts:35`, `packages/catalog/contract/src/Suggestion/values/Suggestion.value.ts:213`, `packages/catalog/contract/src/Staging/values/StagedNote.value.ts:25`, `packages/catalog/contract/src/Import/values/ChangeRecord.value.ts:21 (part at 22)`, `packages/catalog/contract/src/Import/values/MatchTakeBack.value.ts:51`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
