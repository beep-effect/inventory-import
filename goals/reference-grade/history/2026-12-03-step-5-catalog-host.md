---
type: History
title: "Step 5, catalog-host's unchecked ledger: 40 places to 1"
description: How 39 of catalog-host's 40 unchecked places took their checks back in step 5 of reference-grade, why none refuses anything new, and the one left for a change to catalog-domain's port.
from: goals/reference-grade
---

# Step 5: catalog/host, 2026-12-03

39 of the 40 places are now a `make` with its checks on. The two row codecs in `DraftStore.adapter.ts` were already
inside a decode and were never counted.

- The statements' parameters (`Scope` 17 times, `UploadScope` and `AbandonedBefore` twice each, `PageRequest`, `AsTypedRequest`,
  `CommitScope`, `TakeBackScope`, `ReopenRequest`, the removing request, `SaveWrite`, `DecisionEntry`, `ItemRead`,
  `CreatedRead`, `ItemsGuard`, the edit request, the audit line): each field is a plain string or integer, or a value already typed
  by its own schema (an `OrganizationId`, a `MemberId`, a `D1Instant`, a decision), so nothing is refused.
- `ItemPage`: `pageCount` is `Math.ceil(total / perPage)` of a counted total and the query's page size, a natural
  number.
- The confirm's `ItemInsert` rows: the insert's `id` is a plain string (a replace sends ""), and its one check,
  at most one preferred vendor, holds for every planned row, since the review asks about a row that marks two
  (`preferredCount`) and such a row is never Ready.
- `EditColumns` in the edit projection's encode: its columns are a decoded `ItemEdit`'s, with the stocking columns
  made from its stocking.
- `storedItem` (`internal/itemRow.ts`) and the staged table (`internal/importStaged.ts`): both were built from what was
  just decoded from storage. The table is checked again whole: on 5,000 rows of 20 cells that adds about 13 ms to the
  40 ms its chunks take to decode.

No refusal moves.

Left: `noFile` in `DraftStore.adapter.ts`, the table `compared` hands back when an import has no file yet. It has no
columns, and a `StagedTable` has one to 200, so it cannot be built with its checks on. Fixing it means that
`DraftCompared.table` in catalog-domain's `DraftStore.port.ts` must say "no file" itself (an `Option`, or a case of its
own), with its four readers: the review query, the projection, the confirm press and the app's models service. That
is a change to catalog-domain, for its own pull request. The ledger holds that one place.

Checked: `@inventory/catalog-host`'s type-check and its 119 tests, the app's server tests (106 fast, 202 slow, the D1
adapters among them), and `bun run unchecked:check`. The timing was a throwaway test, not committed. Nothing a person
sees changed.
