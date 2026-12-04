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

## What stays raw, so far

| Store | Statement | Reason |
| --- | --- | --- |
| `ImportResultStore` | the distinct count of `rowNumber \|\| '.' \|\| part` | no Drizzle builder for a distinct count over an expression; an `sql` fragment inside the select |
| `HeldItems` | `ORDER BY rowid` on `itemRowCopy` | `rowid` is no declared column; the write order has no other key |
| `ConfirmPlanStore` | the expiry page's row-value cursor; the piece insert's `(SELECT 1)` source | a row-value comparison and a select without a table; no builder writes either |
