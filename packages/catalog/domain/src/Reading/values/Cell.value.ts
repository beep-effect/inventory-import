/**
 * One cell of a read file, its text with nothing coerced. `shown` and `formula` stay keys left out: a table
 * crosses the reader's worker by postMessage, where an Option loses its prototype (`shownOf`, `formulaOf`).
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { CellType } from "./CellType.value.ts"

/**
 * One cell as the file holds it: its type, its text with nothing coerced, and how it shows.
 *
 * **Details**
 *
 * One cell, as the file holds it. A plain object at run time, not a class instance: a 50,000-row file has hundreds of
 * thousands.
 *
 * @see {@link Cell.Encoded} for fields such as `type` and `text`
 * @category models
 */
export class Cell extends S.Opaque<Cell, { readonly brand: unique symbol }>()(
  S.Struct({
    type: CellType,
    text: S.String.annotateKey({
      description:
        "The value as text, with nothing coerced. text: exactly as stored, spaces kept. number: plain decimal at the " +
        "15 significant digits Excel keeps, no exponent and no floating-point noise (0.1+0.2 is 0.3, 12.5 stays 12.5). " +
        "date: ISO 8601 from the stored date value, so day and month are never guessed (2026-03-04, 2026-03-04T14:30:00, " +
        "or 14:30:00 for a time alone). boolean: TRUE or FALSE. error: the spreadsheet's code (#N/A). empty: ''."
    }),
    shown: S.optionalKey(S.String).annotateKey({
      description:
        "What the spreadsheet displays with the cell's number format ($12.50, 00123, 3/4/2026), when that differs " +
        "from text. Workbooks only. Use it for codes: a SKU stored as 123 with format 00000 is shown as 00123."
    }),
    formula: S.optionalKey(S.String).annotateKey({
      description: "The cell's formula (=C5*D5) when it has one. `text` is the result the file stored for it."
    })
  }).pipe(
    $I.annotate("Cell", {
      description: "One cell as the file holds it: its type, its text with nothing coerced, and how it shows."
    })
  )
) {
  /** A blank cell, as the reader represents it. */
  static readonly empty = this.make({ type: "Empty", text: "" })
}
export declare namespace Cell {
  /**
   * The `Cell` shape as it is encoded.
   *
   * @see {@link Cell} for the schema that checks fields such as `type` and `text`
   * @category models
   */
  export interface Encoded {
    readonly type: CellType.Encoded
    readonly text: string
    readonly shown?: string
    readonly formula?: string
  }
}
