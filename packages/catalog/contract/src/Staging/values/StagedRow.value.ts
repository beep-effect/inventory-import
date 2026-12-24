/**
 * One data row of a staged file, and the most columns a staged file may have. The one thing not to break: a row's
 * cells are what the file said, never a corrected value.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { RowNumber } from "../../values/RowNumber.value.ts"
import { StagedCell } from "./StagedCell.value.ts"

/**
 * The most columns a staged file may have. A wider file is refused before anything is sent (`stagingProblem`), so a
 * staged row never has more cells than this, nor a staged head more columns.
 *
 * @category constants
 */
export const maxColumns = 200

/**
 * One data row of the file
 *
 * **Details**
 *
 * `rowNumber` is the row the person sees in Excel: a row's identity, and, with its part,
 * the identity of each item the row holds (`rowId`). Never offset to tell a row's items apart.
 *
 * @see {@link StagedRow.Encoded} for the `rowNumber` and `cells` fields
 * @category models
 */
export class StagedRow extends S.Opaque<StagedRow, { readonly brand: unique symbol }>()(
  S.Struct({
    rowNumber: RowNumber.annotateKey({
      description: "The row number Excel shows, so 'row 56' on a screen is findable"
    }),
    cells: S.Array(StagedCell)
      .check(S.isMaxLength(maxColumns))
      .annotateKey({ description: `The row's cells, in the order of the file's columns: at most ${maxColumns}` })
  }).pipe($I.annotate("StagedRow", { description: "One data row of the file" }))
) {
  static readonly encodeEffect = S.encodeEffect(this)

  /** An ordered group of staged rows. */
  static readonly Collection = this.pipe(
    S.Array,
    withStatics((items) => ({
      FromJson: items.pipe(
        S.fromJsonString,
        withStatics((wire) => ({ encodeEffect: S.encodeEffect(wire) }))
      )
    }))
  )
}
export declare namespace StagedRow {
  /**
   * `StagedRow` on the wire.
   *
   * @see {@link StagedRow} for the schema that checks the `rowNumber` and `cells` fields
   * @category models
   */
  export interface Encoded {
    readonly rowNumber: number
    readonly cells: ReadonlyArray<StagedCell.Encoded>
  }
}
