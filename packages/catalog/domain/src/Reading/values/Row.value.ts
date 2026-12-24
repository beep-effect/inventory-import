/**
 * One data row of a read file, numbered as the person sees it in Excel.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { emptyWhenLeftOut } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { Cell } from "./Cell.value.ts"
import { ExtraCell } from "./ExtraCell.value.ts"

/**
 * One data row, numbered as the person sees it in Excel, with one cell per column.
 *
 * **Details**
 *
 * One data row. Blank rows are not rows; they are listed in a Note.
 *
 * @see {@link Row.Encoded} for fields such as `rowNumber` and `cells`
 * @category models
 */
export class Row extends S.Opaque<Row, { readonly brand: unique symbol }>()(
  S.Struct({
    rowNumber: S.Int.annotateKey({
      description:
        "The row number the person sees when they open the file in Excel, so 'row 56' in a message is findable. For a " +
        "CSV it counts items: a line break inside quotes stays in its row, as Excel shows it."
    }),
    cells: S.Array(Cell).annotateKey({ description: "One cell per column, in column order." }),
    extra: ExtraCell.pipe(
      S.Array,
      S.annotateKey({ description: "Non-empty cells beyond the named columns, when the row has any." }),
      emptyWhenLeftOut({ empty: A.empty<ExtraCell>(), isEmpty: A.isReadonlyArrayEmpty })
    ),
    hidden: S.Boolean.pipe(
      S.annotateKey({ description: "True when the row is hidden in Excel." }),
      emptyWhenLeftOut({ empty: false, isEmpty: (hidden) => !hidden })
    )
  }).pipe(
    $I.annotate("ReadingRow", {
      description: "One data row, numbered as the person sees it in Excel, with one cell per column."
    })
  )
) {}
export declare namespace Row {
  /**
   * The `Row` shape as it is encoded.
   *
   * @see {@link Row} for the schema that checks fields such as `rowNumber` and `cells`
   * @category models
   */
  export interface Encoded {
    readonly rowNumber: number
    readonly cells: ReadonlyArray<Cell.Encoded>
    readonly extra?: ReadonlyArray<ExtraCell.Encoded>
    readonly hidden?: boolean
  }
}
