---
type: History
title: "data-table, step 5: Result on the new table"
description: Result moves from RecordsTable onto HeldTable from an annotated ResultRow schema, read only, preserving its five columns, outcome counts and split row numbers.
---

# Step 5: Result on the new table

Branched from `origin/data-table/step-4-people` (`d2fe86e4e9`) because Step 5 uses `HeldTable` and `heldTableOf` introduced in Step 4.

## What moved

- Added `ResultRow` (`packages/catalog/contract/src/Import/values/ResultRow.value.ts`) with `@beep/table-schema` column and table annotations: `name` (300px, always shown), `status` (140px, listed quick facet), `reason` (flex), `sku` (title `"SKU"`, 190px), and `row` (80px, right-aligned Excel row number with split part).
- Updated `packages/catalog/web/src/Result/ResultTable.component.tsx` so `ResultTableName`, `ResultTableStatus`, `ResultTableSku`, and `ResultTableRowNumber` implement `@inventory/data-table` named cells while keeping `ResultTableText` and `ResultTableOutcome`.
- Replaced `RecordColumn` in `packages/catalog/web/src/Result/ResultTable.data.ts` with `resultKit`, `resultKeep` (`TableKeep.Local`), `resultMetadata`, `resultDefinition`, `resultTable`, and `resultWords`.
- Added `packages/catalog/web/src/Result/ResultTable.atoms.ts` (`resultRowOf`, `resultTableRowsOf`, `resultBindingOf`) keyed per `ImportId`.
- Replaced `RecordsTable` in `packages/catalog/web/src/Result/ResultStep.screen.tsx` with `HeldTable` while keeping `PageHeader`, `ResultActions`, `ResultNotices`, `Views`, and `ResultParts` untouched so the five outcomes still sum to the rows in the file.
- Extended `packages/catalog/web/test/Result/ResultTable.test.ts` with `checkDefinition` (no problems), opening columns/widths/quickFacets/alwaysShown/order, read-only guarantee (`marksAnEdit === false`, `edit === None`), and `ResultRow` projection and cell rendering.

## Verification

- Hosted CI pending on the Step 5 pull request.
- Hosted preview proof pending (Result beside `main` at 1440x900 and 390x844, fresh messy-sample import outcomes summing to the file's rows, column menu, facet count, totals row, grouping, Format menu, and Enter/F2/double-click opening nothing).
