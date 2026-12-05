---
type: History
title: "Step 14: catalog's stores on Drizzle"
description: "Catalog's stores moved to Drizzle one pull request a store, the read-only ones first: what each moved, what stays raw and why, and what was checked."
---

# Step 14, from 2026-12-04: catalog's stores on Drizzle

Each store follows step 13 ([history](2026-12-03-step-13-access-stores.md)). Reads go through `Drizzle.query`, still
inside `SqlSchema`, so every row decodes through the same row schema as before. `internal/reads.ts` is catalog-host's
copy of access-host's bound reader. Writes go through `Drizzle.statement` in the same `D1.batch` calls. A store
provides `Drizzle.layer` itself, so it requires `D1Client` where it required `SqlClient`.

## ImportResultStore

- **Moved:** all three reads.
  - The newest confirm from `importBatchRow`. Its columns are selected under the result's names, as the raw
    `AS` did.
  - The outcome rows from `importOutcomeRow`.
  - The counts of values a rule fixed: `importChangeRow` joined to `importOutcomeRow`.
- **Stays raw, with a reason:** only the `count(distinct rowNumber || '.' || part)` expression. Drizzle has no
  builder for a distinct count over a concatenation, so it is an `sql` fragment inside the builder.
- **Outside the store:**
  - `catalog-host` and `apps/model` depend on `@effect/sql-d1`, for the `D1Client` type.
  - `catalogStoresOn` now takes a database giving `D1 | D1Client | SqlClient`. Its narrower type would have hidden
    the client every caller's layer already gives.
  - Two slow tests now name `D1Client` in their requirements.
- **Checked:**
  - `catalog-host`, `apps/model` and `apps/inventory` type-check.
  - Slow tests pass: `ImportBatchStore`, `ImportBatchesHosted`, `ItemRowsRebuilt`, `ConfirmResult`, `TakeBack`,
    `ConfirmReplaceChanged` (20 tests).
  - `apps/model`'s fast tests pass (110).
- **Not checked:** the Result screen on screen. Hosted CI's journeys cover it.

## ItemRowStore

- **Moved:** every statement.
  - The version lookup.
  - The projection's writes: create (`ON CONFLICT … DO UPDATE` from `excluded`), the replaced copy, the restore mark,
    the removal, the record of fields and version, and the projection marker.
  - Each write is one `Drizzle.statement`, resolved once, with the organization, the event's place and the item in
    its request. The raw store made a statement per write.
  - The guard that the event was not written yet is a Drizzle `NOT EXISTS` select over `projectionMarker` in every
    statement, as before.
- **Stays raw, with a reason:**
  - The version lookup's `item IN (SELECT value FROM json_each(?))`: one bound value for up to 500 items, which
    keeps a piece under D1's 100 bound values.
  - The create's and the copy's `(SELECT 1)` source.
  - The create's `excluded.<column>` values.
  - The restore's `(SELECT version …)` scalar subquery, wrapped in `sql` for its parentheses.
- **Checked:**
  - Type-checks pass.
  - Slow tests pass: `ItemRowStore`, `ItemRowsRebuilt`, `HeldItems`, `TakeBack`, `TakeBackPreviewHosted`,
    `ConfirmReplaceChanged` (23 tests).
  - catalog-host's tests pass (213), and `apps/model`'s fast tests (111).

## HeldItems

- **Moved:** both reads.
  - The created rows of an import from `itemRow`.
  - The copies of an import not put back from `itemRowCopy`.
- **Stays raw, with a reason:** the copies' `ORDER BY rowid`, the order they were written in. No column declares
  SQLite's `rowid`, so it is an `sql` fragment in `orderBy`.
- **Checked:**
  - `catalog-host`, `apps/model` and `apps/inventory` type-check.
  - Slow tests pass: `HeldItems`, `TakeBack`, `ItemRowsRebuilt`, `TakeBackPreviewHosted` (13 tests).
  - `apps/model`'s fast tests pass.

## SuggestionStore and AssistantLog

Only these two stores use catalog's `internal/auditLine.ts`, so they moved together.

- **Moved:**
  - `auditLine` is now a `Drizzle.statement` of `db.insert(activity).values(…)`, on access-host's `activity`
    table. It is an Effect resolved where a store's Layer is built.
  - The suggestion list is a Drizzle select. Its columns are selected under the suggestion's names, as the raw
    `AS` did.
  - The suggestion insert is `INSERT … SELECT` from `importDraft`, with every value an aliased `sql` field.
    - `(organizationId, id)` is the draft's key, so the select answers at most the open draft's one row. That
      writes exactly when the raw `WHERE EXISTS` wrote.
    - It keeps `ON CONFLICT (organizationId, importId, rowId, field) DO NOTHING RETURNING id`.
- **Stays raw, with a reason:**
  - The whole-suggestion condition is an `sql` fragment over the table's columns (`wholeSuggestionWhere`). It is a
    `CASE` with a fixed length cap, which no builder writes.
  - The raw `wholeSuggestion` stays for `internal/importLists.ts`, ImportStore's, until that moves.
- **Checked:**
  - Type-checks pass.
  - catalog-host's `Suggestions`, `DraftStore`, `StorageLogging`, `TakeBack` and `Confirm` pass (14 tests).
  - The app's slow `Assistant`, `SuggestionRecorded` and `Suggestions` pass (12 tests), and fast `Suggestions`
    passes (4 tests).

## ConfirmPlanStore

- **Moved:** every statement, all of them `Drizzle.statement` in the same `D1.batch` calls as before.
  - The header read and the piece reads.
  - The seal (`ON CONFLICT (organizationId, commandId) DO NOTHING`).
  - The piece inserts.
  - The expiry page, the keep and the removal.
- **The piece insert:**
  - It is `INSERT … SELECT … FROM (SELECT 1) WHERE NOT EXISTS (the sealed plan)`, as the raw SQL was.
  - Each piece's JSON is now encoded before the statement is built, so the statement's request is plain text. One
    statement per piece kind is resolved once, where it was made per piece; a generic payload schema hid the
    request's fields from the builder.
  - A piece that cannot be encoded is still a `D1Error` at encode, and nothing is sent.
- **Stays raw, with a reason:**
  - The page cursor `(organizationId, stagedAt, commandId) > (…)`. It is a row-value comparison, which no builder
    writes.
  - The `(SELECT 1)` source of the piece insert. Drizzle has no select without a source.
- **Checked:**
  - Type-checks pass.
  - Slow tests pass: `ConfirmPlanStore`, `ImportBatchStore`, `ConfirmBehind`, `ConfirmResult`, `ConfirmRevision`,
    `ConfirmRefusedAfterModel` (31 tests).
  - catalog-host's tests pass (213), and `apps/model`'s fast tests (111).

## ItemStore

- **Moved:** every statement.
  - The page and its count, in one `D1.batch` as before. Each is a `Drizzle.statement` resolved where the page is
    read, on the store's own `Drizzle`, because its conditions and order are the page's own.
  - The facets: the counts of each category, unit and flag, and the totals, in one `D1.batch`.
  - The words-as-typed lookup and the item read after an edit wrote nothing, through `Drizzle.query`.
  - The edit: the audit line, an `INSERT … SELECT` into access-host's `activity`, then the `UPDATE … RETURNING`,
    both under the same `EXISTS` guard, built with `exists` over `item`.
  - Every column a filter or a sort names is now `item`'s own Drizzle column, so a column that does not exist is
    still a type error.
- **Outside the store:**
  - `Drizzle.statement` now accepts an expression answered under its own `.as` name, keyed by that name. Drizzle
    writes `<expression> as "<key>"`, so D1 answers it under the key, as a column under its stored name. The
    counts, the minimums and the maximums need it. A column under another key, or an expression without `.as`
    or under another key, is still refused. A fast test refuses an expression under another key, and the slow test
    counts rows through one.
  - `internal/itemRow.ts` gains `itemSelection`, `item`'s columns keyed by their stored names. `itemColumns` stays
    for `internal/importReads.ts`, ImportStore's, until that moves.
- **Stays raw, with a reason:**
  - The full-text search: `rowid IN (SELECT rowid FROM itemSearch WHERE itemSearch MATCH …)`, and the
    words-as-typed lookup's `EXISTS (… MATCH value …)` over `json_each`. The FTS5 table is not declared, by step 7.
  - The `json_each` lists: a search word's LIKE patterns and a filter's list of values, one bound value each.
  - The filters' text: `instr(lower(…))`, `IS NOT`, the empty tests and `CAST(unitCost AS REAL)`. Each is an `sql`
    fragment over `item`'s columns, with every value bound.
  - The orders: `COLLATE NOCASE`, `CAST … AS REAL` and `(column IS NULL) ASC`.
  - The audit line's `json_object(…)` fact and its fixed `'ItemEdited'` and `''`.
- **Checked:**
  - `@beep/d1`, `catalog-host` (source and tests) and `apps/model` type-check.
  - Both packages lint clean. The laws for defaults, dual, fn-return, schema-types, identity, imports,
    boundaries, comment paths, collections, hazards and format pass.
- **Not checked here:** no suite ran locally. Hosted CI runs the Items slow tests, the d1 slow test and the
  journeys.

## ImportBatchStore

- **Moved:** every statement.
  - The six reads go through `Drizzle.query`: the import's organizations (a `UNION … LIMIT 2` of `importFileRow`
    and `importBatchRow`), its file, the event's marker, the confirmer, the take-back's confirms and the outcomes.
  - The writes are `Drizzle.statement`s, each resolved once where the Layer is built. The raw store made one per
    write. The writes are the file, the confirm, the counts, the take-back, the walk's counts, the outcome and
    change pieces, the Activity line and the marker. Each runs in the same `D1.batch` as before.
  - Every write's request carries `MarkedAt`: its organization, its import and its event. The guard that the event
    was not written yet is a Drizzle `NOT EXISTS` over `projectionMarker` in every statement, as in `ItemRowStore`.
- **Stays raw, with a reason:**
  - The outcome and change pieces' `json_each(?)` source and their `json_extract(value, …)` fields. One bound value
    carries up to 500 rows.
  - The outcome's `CASE WHEN json_type(…) = 'object' THEN 'Case' ELSE NULL END` reason format.
  - The `(SELECT 1)` source of the file, confirm and line inserts, and the `excluded.<column>` values of the
    outcome and file upserts.
- **Checked:**
  - `catalog-host` (source and tests), `apps/model` and `apps/inventory` type-check.
  - `catalog-host` lints clean. The laws for defaults, dual, fn-return, schema-types, identity, imports,
    boundaries, comment paths, collections, hazards and format pass.
- **Not checked here:** no suite ran locally. Hosted CI runs `ImportBatchStore`, `ImportBatchesHosted` and the
  journeys.

## DraftStore

Built on `ItemStore`'s pull request: the batched reads answer aliased columns, which only the widened
`Drizzle.statement` accepts.

- **Moved:** every statement.
  - The owner lookup (`organization` with two correlated `EXISTS`), the facts, the steps and the undo level go
    through `Drizzle.query`. The steps' cursor is an optional `latestChange <` condition, and their limit is -1
    for no limit, as before.
  - The start, decisions, taken-back parts and place are `Drizzle.statement`s in the same `D1.batch`, each column
    under the name its row schema reads (`draftUploadJson` as `activity`, `rowId` as `row`, and the rest).
  - The upload and its pieces (a join of `importUploadChunk` and `importUpload`) are one batch, as before.
  - Every write is a `Drizzle.statement` resolved once, where the raw store made one per write. They are the
    draft's start, the upload's move (chunks copied, then both deleted), the Activity lines, the journal, the
    decisions, the cleared rows, the parts, the history, the place, the removal and the marker. A write's request
    carries `DraftAt`: its organization, its import, its event, and the member whose upload a staging must still
    find.
  - The removal clears the same ten tables, one statement each, resolved once.
- **One change in the SQL text:** a write that is not a staging from an upload was guarded by `fresh` alone. It
  is now `fresh AND 1`, from one guard for every write. The rows it writes are the same.
- **Stays raw, with a reason:**
  - `ORDER BY rowid` on `importDraftTakenBack` and `importDraftFact`: the write order has no declared column.
  - The `(SELECT 1)` sources, and the `excluded.<column>` values of the draft and decision upserts.
  - The member name and the upload's `headJson` and `rowCount`, as scalar subqueries wrapped in `sql` for their
    parentheses, the last two inside `COALESCE`.
  - The fixed `'Open'` status.
- **Checked:**
  - `catalog-host` (source and tests), `apps/model` and `apps/inventory` type-check.
  - `catalog-host` lints clean.
  - The laws for defaults, dual, fn-return, schema-types, identity, imports, boundaries, comment paths,
    collections, hazards and format pass.
- **Not checked here:** no suite ran locally. Hosted CI runs the `DraftStore` slow tests and the journeys.

## ImportStore, part 1: the kit and the reads

`ImportStore` is built of parts in `internal/` that share one kit, and it holds about a hundred and ten raw
statements. It moves in three pull requests, the confirm and the take-back last: the kit and the reads; the uploads,
the removal and the failed lines; then the lists, the columns, the confirm, the take-back and
`TakeBackPreviewStore`, when the kit drops `sql` (the lists hold the guard the confirm checks, so they move together).

- **Moved:** the fourteen reads of `internal/importReads.ts`, through `Drizzle.query`.
  - The draft's columns are one selection. The confirm stamp is a `CASE … json_object(…)`, and the flag of a staged
    model is `draftUploadJson IS NOT NULL`, both `sql` fields over the draft's columns.
  - The changes read joins `importChange` to `importDraft` and `importBatch`. A value taken back is
    `takeBackId IS NOT NULL` and two correlated `NOT EXISTS`, over `item` and `importReplaced`.
  - Items are read with `itemSelection`. `itemColumns` had no reader left and is gone.
- **Outside the reads:**
  - The kit gains `query` (the bound Drizzle reader). It requires `Drizzle`, so `ImportStoreD1` and
    `TakeBackPreviewStoreD1` provide `Drizzle.layer` and require `D1Client`.
  - Seven functions of the other parts name `D1Error` beside `SqlError`, since a read they call now fails with it.
  - The app's test support lets a stand-in store need `D1Client`.
- **Stays raw, with a reason:**
  - `rowid` in the order of the open drafts and of the confirms: no declared column holds the write order.
  - `skuKey IN (SELECT value FROM json_each(?))`: one bound value for a piece of keys.
  - The confirm stamp's `CASE` and the staged flag.
- **Checked:**
  - `catalog-host` (source and tests), `apps/model` and `apps/inventory` (app, tests, worker) type-check.
  - `catalog-host` lints clean. The laws for defaults, dual, fn-return, schema-types, identity, imports,
    boundaries, comment paths, collections, hazards and format pass.
- **Not checked here:** no suite ran locally. Hosted CI runs the import slow tests and the journeys.

## ImportStore, part 2: the uploads, the removal and the failed lines

- **Moved:** every statement of `internal/importUploads.ts`, `internal/importRemoving.ts` and
  `internal/importFailed.ts`, through `Drizzle.statement`, each resolved once where `ImportStoreD1` is built.
  - Each part is now an `Effect.fnUntraced` that needs `Drizzle` and returns its `Pick` of `ImportStoreShape`.
  - The guards are Drizzle conditions: `stillUploading` an `exists` over `importUpload`; `removable` the open draft's
    `exists` and two `notExists`, over `item` and over `importReplaced` joined to `importBatch`.
  - `stillOpen` moved from the uploads to the removal, its only reader. The removal deletes the seven children
    through one statement over each table, in the same order, the draft last.
  - The begin's insert is `onConflictDoNothing` on the upload's key; a piece's is an insert from a source-less select
    under the upload guard, `onConflictDoNothing` on its place.
  - The finish copies the upload into `importDraft` and its pieces into `importChunk` by insert from select.
  - A failed attempt's line is an insert from `importDraft` with `notExists` over the attempt's own write.
- **Outside the statements:** the kit drops the `drizzle` it carried for these parts, which take it from context.
- **Changed in the SQL text:** the draft's status `'Open'` in the removal guard is a bound value, not a literal.
- **Stays raw, with a reason:**
  - The `(SELECT 1)` sources of the piece insert and the `Uploaded` and `Removed` lines: no builder writes a select
    without a table.
  - The literal fields of the activity lines and the failed line's `json_object` fact.
  - The confirms' `json_each` in the failed confirm's guard: one bound value for the confirms it sent.
- **Checked:**
  - `catalog-host` (source and tests) and `apps/inventory` (app, tests, worker) type-check.
  - `catalog-host` lints clean. The laws for defaults, dual, fn-return, schema-types, identity, imports,
    boundaries, comment paths, collections, hazards and format pass.
- **Not checked here:** no suite ran locally. Hosted CI runs the import slow tests and the journeys.

## ImportStore, part 3: the lists, the columns, the confirm and the take-back

- **Moved:** every statement of `internal/importLists.ts`, `internal/importColumns.ts`, `internal/importConfirm.ts`
  and `internal/importTakeBack.ts`, and the download line in `ImportStore.adapter.ts`, through `Drizzle.statement`
  (writes and the batched reads) or `Drizzle.query` (the past imports and their count, and the fixed count). Each
  part is an `Effect.fnUntraced` that needs `Drizzle`, resolved once where `ImportStoreD1` or
  `TakeBackPreviewStoreD1` is built.
  - The guards are Drizzle conditions over the declared tables. The save's guard (`itemsAsRead`) and `guardOf` are
    module functions of `importLists.ts`, and the match and the confirm import them.
  - Upserts use `onConflictDoUpdate` with `excluded.*` fields; the save's `IS NOT excluded.decisionJson` is its
    `setWhere`. The rowid rewrites (decisions at a match, items at a replace) are Drizzle updates with `.from` over
    the `json_each` source.
  - The changed and kept items are a Drizzle `union`; the restore is an update `.from(importReplaced)`.
- **Outside the statements:** the kit drops `sql`, so `ImportStoreD1` and `TakeBackPreviewStoreD1` no longer need
  `SqlClient`. `wholeSuggestion`'s raw form had no reader left and is gone; `wholeSuggestionWhere` stays.
- **Changed in the SQL text:** the identifiers are quoted and qualified, and the table aliases (`w`, `p`, `i`, `d`)
  are table names. Fixed words (`'Open'`, `'Created'`, the take-back's outcome) stay literals, so each statement
  binds the values it bound before.
- **Stays raw, with a reason:**
  - Every `json_each` source and its `json_extract` fields: one bound value a piece.
  - The `(SELECT 1)` sources of the confirm's row and the audit lines, and the save's `(SELECT ? AS actor)`.
  - The `CASE` fields (an outcome's words, the confirm's kept decision columns, the take-back's draft status, the
    staged-items flag), `COUNT(DISTINCT …)`, `COALESCE(SUM(…), 0)` and the `json_object` facts.
  - The `CROSS JOIN … LIMIT -1` sources of the rowid rewrites, and `rowid` itself (no declared column holds the
    write order).
- **Checked:**
  - `catalog-host` (source and tests), `apps/model` and `apps/inventory` (app, tests, worker) type-check.
  - `catalog-host` lints clean. The laws for defaults, dual, fn-return, schema-types, identity, imports,
    boundaries, comment paths, collections, hazards, service-shape and format pass.
- **Not checked here:** no suite ran locally. Hosted CI runs the import slow tests and the journeys, which exercise
  every statement above against D1.

## What stays raw, so far

| Store | Statement | Reason |
| --- | --- | --- |
| `ImportResultStore` | the distinct count of `rowNumber \|\| '.' \|\| part` | no Drizzle builder for a distinct count over an expression; an `sql` fragment inside the select |
| `ItemRowStore` | `json_each` lookup; `(SELECT 1)` sources; `excluded.*`; the version scalar subquery | one bound value per piece; no builder for a source-less select or `excluded`; a subquery as a value needs its parentheses |
| `HeldItems` | `ORDER BY rowid` on `itemRowCopy` | `rowid` is no declared column; the write order has no other key |
| `SuggestionStore` | the whole-suggestion condition | a `CASE` with a fixed cap; an `sql` fragment over the table's columns |
| `ConfirmPlanStore` | the expiry page's row-value cursor; the piece insert's `(SELECT 1)` source | a row-value comparison and a select without a table; no builder writes either |
| `ItemStore` | the FTS5 `MATCH` subqueries; `json_each` lists; filter and order fragments; the audit fact's `json_object` | `itemSearch` is not declared; one bound value per list; `instr`, `COLLATE NOCASE`, `CAST` and `IS NULL` ordering have no builder; all over `item`'s columns |
| `ImportBatchStore` | the pieces' `json_each` source and `json_extract` fields; the reason-format `CASE`; `(SELECT 1)` sources; `excluded.*` | one bound value per piece of 500 rows; no builder for a JSON table source, a `CASE`, a source-less select or `excluded` |
| `DraftStore` | `ORDER BY rowid` twice; `(SELECT 1)` sources; `excluded.*`; the member-name and upload scalar subqueries; `'Open'` | no declared column holds the write order; no builder for a source-less select, `excluded` or a subquery as a value |
| `ImportStore` (reads) | `rowid` order twice; the keys' `json_each`; the confirm stamp's `CASE … json_object`; the staged flag | no declared column holds the write order; one bound value per piece; no builder for a `CASE` or `IS NOT NULL` as a value |
| `ImportStore` (uploads, removal, failed lines) | `(SELECT 1)` sources; the activity lines' literal fields and `json_object` fact; the confirms' `json_each` | no builder for a select without a table or a literal field; one bound value for the confirms a failed confirm sent |
| `ImportStore` (lists, columns, confirm, take-back) | `json_each` sources and `json_extract` fields; `(SELECT 1)` and `(SELECT ? AS actor)` sources; the `CASE` fields, `COUNT(DISTINCT …)`, `COALESCE(SUM(…))` and `json_object` facts; the `CROSS JOIN … LIMIT -1` rowid sources | one bound value a piece; no builder for a select without a table, a `CASE`, those aggregates or a JSON table source; `rowid` is no declared column |
