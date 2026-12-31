/**
 * Which cells of a staged file keep their text for a review, and the file with a marker in place of the others. The
 * one thing not to break: a review over the result says, byte for byte, what one over the whole file says, under every
 * matching the result was made with.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as HashSet from "effect/HashSet"
import * as R from "effect/Record"
import * as Struct from "effect/Struct"

import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { shownText } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import type { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import type { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"

import { ColumnsText, FieldColumn } from "../Import/values/FieldColumns.value.ts"
import { isBlank, isTotalCell } from "./CellRules.rules.ts"
import { namesField } from "./Mapping.rules.ts"
import { skuKeyOfCell } from "./StoredUnderFile.rules.ts"
import type { ReviewCell } from "./values/ReviewTable.value.ts"
import { CellMarker, ReviewRow, ReviewTable } from "./values/ReviewTable.value.ts"

/**
 * The positions of the columns a review may read the text of: each one whose heading names a field, and each one a
 * matching gives to a field.
 *
 * **Details**
 *
 * A column whose heading names a field is kept whatever the matchings say. A column freed by a later matching is read
 * by its heading again, so it is never enough to keep the columns in force. A text of columns that does not read is
 * passed over, as a review passes it over.
 *
 * **Example** (Keep a column by its heading, and one by a matching)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as HashSet from "effect/HashSet"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { ColumnAt, ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
 * import { keptColumns } from "@inventory/catalog-domain/Review/ReviewTable.rules"
 *
 * const columns = [
 *   StagedColumn.make({ index: 0, letter: "A", label: "Unit cost" }),
 *   StagedColumn.make({ index: 1, letter: "B", label: "List price" }),
 *   StagedColumn.make({ index: 2, letter: "C", label: "Shelf" })
 * ]
 * const matched = ColumnsText.encodeEffect({ ...fieldColumnsOf([]), unitCost: ColumnAt.make({ index: 1 }) })
 * const kept = keptColumns({ columns, matchings: [Effect.runSync(matched)] })
 *
 * HashSet.has(kept, 0) // => true
 * HashSet.has(kept, 1) // => true
 * HashSet.has(kept, 2) // => false
 * ```
 *
 * @category getters
 */
export const keptColumns = (input: {
  readonly columns: ReadonlyArray<StagedColumn>
  readonly matchings: ReadonlyArray<string>
}): HashSet.HashSet<number> => {
  const byHeading = A.map(
    A.filter(input.columns, (column) => namesField(column.label)),
    (column) => column.index
  )
  const read = A.filterMap(
    A.dedupe(input.matchings),
    Filter.fromPredicateOption((text) => ColumnsText.decodeOption(text))
  )
  const matched = A.flatMap(read, (columns) =>
    A.map(A.filter(R.values(columns), FieldColumn.guards.Column), (column) => column.index)
  )
  return HashSet.fromIterable([...byHeading, ...matched])
}

/** What decides whether a cell keeps its text: the columns kept, and the SKU keys an item is stored under. */
type Keeping = {
  readonly kept: HashSet.HashSet<number>
  readonly keys: HashSet.HashSet<string>
}

const keepsText = (input: Keeping & { readonly cell: StagedCell; readonly index: number }): boolean =>
  HashSet.has(input.kept, input.index)
  || isTotalCell(input.cell)
  // With no key held, no cell's key is worked out.
  || (!HashSet.isEmpty(input.keys) && HashSet.has(input.keys, skuKeyOfCell(input.cell)))

const markerOf = (cell: StagedCell): CellMarker =>
  isBlank(shownText(cell)) ? CellMarker.Enum.Empty : CellMarker.Enum.Filled

/**
 * Some rows of a file as a review is given them: a cell no review reads becomes a marker, and any other stays the same
 * object.
 *
 * **When to use**
 *
 * Use on each piece of a stored file as it is decoded, so that the text of the whole file is never held at once.
 *
 * **Example** (Keep the text of the one column a review reads)
 *
 * ```ts
 * import * as HashSet from "effect/HashSet"
 * import * as O from "effect/Option"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
 * import { rowsForReview } from "@inventory/catalog-domain/Review/ReviewTable.rules"
 *
 * const sku = StagedCell.make({ text: "SHH-9574", shown: O.none() })
 * const shelf = StagedCell.make({ text: "Aisle 4", shown: O.none() })
 * const rows = rowsForReview({
 *   rows: [StagedRow.make({ rowNumber: 2, cells: [sku, shelf] })],
 *   kept: HashSet.make(0),
 *   keys: HashSet.empty()
 * })
 *
 * rows[0]?.cells[1] // => "Filled"
 * ```
 *
 * @category getters
 */
export const rowsForReview = ({
  rows,
  ...keeping
}: Keeping & { readonly rows: ReadonlyArray<StagedRow> }): ReadonlyArray<ReviewRow> =>
  A.map(rows, ({ cells, rowNumber }) =>
    ReviewRow.make({
      rowNumber,
      cells: A.map(cells, (cell, index): ReviewCell => (keepsText({ ...keeping, cell, index }) ? cell : markerOf(cell)))
    })
  )

/**
 * A whole file as a review is given it under these matchings, beside the items stored under these SKU keys.
 *
 * **When to use**
 *
 * Use when the whole file is in memory already. A store that reads it in pieces blanks each one with `rowsForReview`.
 *
 * @category getters
 */
export const tableForReview = (input: {
  readonly table: StagedTable
  readonly matchings: ReadonlyArray<string>
  readonly keys: ReadonlyArray<string>
}): ReviewTable =>
  ReviewTable.make(
    Struct.assign(input.table, {
      rows: rowsForReview({
        rows: input.table.rows,
        kept: keptColumns({ columns: input.table.columns, matchings: input.matchings }),
        keys: HashSet.fromIterable(input.keys)
      })
    })
  )
