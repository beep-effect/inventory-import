/**
 * The staged file as a review is given it: the text of the cells a review reads, and of every other cell only whether
 * it shows anything. The one thing not to break: it is a type of its own, so it never goes where the whole file is
 * asked for, such as the download of the rows not imported.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"

import { $I } from "../../internal/identity.ts"
import { rowsWithinLimit } from "../../internal/rowsWithinLimit.ts"

/**
 * What is left of a cell whose text no review reads: whether it shows anything
 *
 * @see {@link CellMarker.Encoded} for the input alternatives `"Filled"` and `"Empty"`
 * @see {@link ReviewCell} for the union with a cell that kept its text
 * @category models
 */
export const CellMarker = LiteralKit(["Filled", "Empty"]).pipe(
  $I.annotate("CellMarker", {
    description: "What is left of a cell whose text no review reads: whether it shows anything"
  })
)
export type CellMarker = typeof CellMarker.Type
export declare namespace CellMarker {
  /**
   * The `CellMarker` shape as it is encoded.
   *
   * @see {@link CellMarker} for the schema that distinguishes the cases `"Filled"` and `"Empty"`
   * @category models
   */
  export type Encoded = "Filled" | "Empty"
}

/**
 * A cell as a review is given it: the staged cell, or a marker in its place
 *
 * @see {@link ReviewCell.Encoded} for the input alternatives `StagedCell.Encoded` and `CellMarker.Encoded`
 * @category models
 */
export const ReviewCell = S.Union([StagedCell, CellMarker]).pipe(
  $I.annotate("ReviewCell", {
    description: "A cell as a review is given it: the staged cell, or a marker in its place"
  })
)
export type ReviewCell = typeof ReviewCell.Type
export declare namespace ReviewCell {
  /**
   * The `ReviewCell` shape as it is encoded.
   *
   * @see {@link ReviewCell} for the schema that checks each alternative
   * @category models
   */
  export type Encoded = StagedCell.Encoded | CellMarker.Encoded
}

/** The type is the proof that each cell was checked: a cell is a decoded `StagedCell` or a marker. */
const isReviewCells = (input: unknown): input is ReadonlyArray<ReviewCell> => A.isArray(input)

const KeptCells = S.declare(isReviewCells, {
  expected: "cells that are decoded already",
  toCodecArbitrary: () =>
    S.link<ReadonlyArray<ReviewCell>>()(ReviewCell.pipe(S.Array, S.toType), SchemaTransformation.passthrough())
})

/**
 * One row of the file as a review is given it
 *
 * **Details**
 *
 * It has a cell or a marker for each cell of the staged row, in the same order, so a column's position is the same.
 *
 * @see {@link ReviewRow.Encoded} for the `rowNumber` and `cells` fields
 * @category models
 */
export class ReviewRow extends S.Opaque<ReviewRow, { readonly brand: unique symbol }>()(
  S.Struct({
    rowNumber: StagedRow.fields.rowNumber,
    cells: KeptCells.annotateKey({ description: "The row's cells and markers, in the order of the file's columns" })
  }).pipe($I.annotate("ReviewRow", { description: "One row of the file as a review is given it" }))
) {}
export declare namespace ReviewRow {
  /**
   * `ReviewRow` as `make` is given it: its cells are never decoded or encoded through it.
   *
   * @see {@link ReviewRow} for the schema that checks the `rowNumber` field
   * @category models
   */
  export interface Encoded {
    readonly rowNumber: number
    readonly cells: ReadonlyArray<ReviewCell>
  }
}

const isReviewRows = (input: unknown): input is ReadonlyArray<ReviewRow> => A.isArray(input)

const KeptRows = S.declare(isReviewRows, {
  expected: "rows that are decoded already",
  toCodecArbitrary: () =>
    S.link<ReadonlyArray<ReviewRow>>()(ReviewRow.pipe(S.Array, S.toType), SchemaTransformation.passthrough())
})

/**
 * The staged file as a review is given it: whole but for the cells whose text no review reads
 *
 * **When to use**
 *
 * Use for a review and for what is worked out beside one. Ask for a `StagedTable` where the file's own text goes
 * further: the table a screen shows, the rows not imported, the columns a model is asked about.
 *
 * **Details**
 *
 * The name, the headings, the notes and the number of rows are the file's. A cell keeps its text when a review can
 * read it: it is in a column a heading or a matching gives to a field, it says only "Total", or it names the SKU of a
 * stored item. In place of any other cell is a `CellMarker`.
 *
 * **Gotchas**
 *
 * It is never stored or sent, so it is for `make` alone. Which cells kept their text depends on the matchings and the
 * stored SKUs it was made with. A review under another matching can ask for a cell that is a marker, which is a defect.
 *
 * @see {@link StagedTable} for the whole file
 * @see {@link ReviewTable.Encoded} for the head's fields and the `rows` a caller supplies
 * @category models
 */
export class ReviewTable extends S.Opaque<ReviewTable, { readonly brand: unique symbol }>()(
  S.Struct({
    ...StagedTable.fields,
    rows: rowsWithinLimit(KeptRows).annotateKey({
      description: "The data rows, in file order, with a marker for a cell not read"
    })
  }).pipe(
    $I.annotate("ReviewTable", {
      description: "The staged file as a review is given it: whole but for the cells whose text no review reads"
    })
  )
) {}
export declare namespace ReviewTable {
  /**
   * `ReviewTable` as `make` is given it: a `StagedTable`'s head, and rows never decoded or encoded through it.
   *
   * @see {@link ReviewTable} for the schema that keeps the rows
   * @category models
   */
  export interface Encoded extends Omit<StagedTable.Encoded, "rows"> {
    readonly rows: ReadonlyArray<ReviewRow>
  }
}

/**
 * A row a review can read: a `StagedRow` or a `ReviewRow`.
 *
 * @category models
 */
export type RowToReview = {
  readonly rowNumber: number
  readonly cells: ReadonlyArray<ReviewCell>
}

/**
 * A file a review can read: a `StagedTable` or a `ReviewTable`. Neither can be had back from it.
 *
 * @category models
 */
export type TableToReview = Pick<
  StagedTable,
  "fileName" | "kind" | "sheet" | "headerRowNumber" | "columns" | "notes"
> & {
  readonly rows: ReadonlyArray<RowToReview>
}
