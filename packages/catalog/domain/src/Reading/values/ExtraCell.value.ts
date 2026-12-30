/**
 * A cell past the named columns, kept with its row so a note can say it is not imported.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Cell } from "./Cell.value.ts"

/**
 * A non-empty cell to the right of the named columns, kept with its row so a note can say it is not imported.
 *
 * **Details**
 *
 * `letter` is the spreadsheet's column letter of the cell, past the last named column.
 *
 * @see {@link ExtraCell.Encoded} for the `letter` and `cell` fields
 * @category models
 */
export class ExtraCell extends S.Opaque<ExtraCell, { readonly brand: unique symbol }>()(
  S.Struct({
    letter: S.String.annotateKey({
      description: "The spreadsheet's column letter of the cell (H), past the last named column."
    }),
    cell: Cell
  }).pipe(
    $I.annotate("ExtraCell", {
      description:
        "A non-empty cell to the right of the named columns, kept with its row so a note can say it is not imported."
    })
  )
) {}
export declare namespace ExtraCell {
  /**
   * The `ExtraCell` shape as it is encoded.
   *
   * @see {@link ExtraCell} for the schema that checks the `letter` and `cell` fields
   * @category models
   */
  export interface Encoded {
    readonly letter: string
    readonly cell: Cell.Encoded
  }
}
