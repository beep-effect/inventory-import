/**
 * A cell past the named columns, kept so nothing in the file is lost.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Cell } from "./Cell.value.ts"

/**
 * A non-empty cell outside the named columns, kept so nothing in the file disappears.
 *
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
      description: "A non-empty cell to the right of the named columns, kept so nothing in the file is lost."
    })
  )
) {}
export declare namespace ExtraCell {
  export interface Encoded {
    readonly letter: string
    readonly cell: Cell.Encoded
  }
}
