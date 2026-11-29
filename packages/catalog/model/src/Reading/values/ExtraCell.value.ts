/**
 * A cell past the named columns, kept so nothing in the file is lost.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"
import { Cell } from "./Cell.value.ts"

/** A non-empty cell outside the named columns, kept so nothing in the file disappears. */
export const ExtraCell = S.Struct({
  letter: S.String.annotateKey({
    description: "The spreadsheet's column letter of the cell (H), past the last named column."
  }),
  cell: Cell
}).annotate({ description: "A non-empty cell to the right of the named columns, kept so nothing in the file is lost." })
/** A decoded `ExtraCell`. */
export type ExtraCell = typeof ExtraCell.Type
