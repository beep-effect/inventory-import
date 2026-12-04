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

## What stays raw, so far

| Store | Statement | Reason |
| --- | --- | --- |
| `ImportResultStore` | the distinct count of `rowNumber \|\| '.' \|\| part` | no Drizzle builder for a distinct count over an expression; an `sql` fragment inside the select |
| `HeldItems` | `ORDER BY rowid` on `itemRowCopy` | `rowid` is no declared column; the write order has no other key |
