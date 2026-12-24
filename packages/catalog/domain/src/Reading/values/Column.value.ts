/**
 * A column of a read file, named by its header row.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A column of the table: where it is in the file, its header as found, and a unique label.
 *
 * **Details**
 *
 * A column of the table, named by the header row. Columns are positions; two may share a name.
 *
 * @see {@link Column.Encoded} for fields such as `index` and `letter`
 * @category models
 */
export class Column extends S.Opaque<Column, { readonly brand: unique symbol }>()(
  S.Struct({
    index: S.Int.annotateKey({ description: "Zero-based position among the table's columns." }),
    letter: S.String.annotateKey({
      description: "The spreadsheet's own column letter (C), so a message can say where."
    }),
    header: S.String.annotateKey({ description: "The header cell's text exactly as found, spaces kept; '' if empty." }),
    label: S.String.annotateKey({
      description:
        "A name to show: the header trimmed, 'Column D' when it is empty, and 'Quantity (column E)' for the second of " +
        "two columns with the same name. Unique within the table."
    })
  }).pipe(
    $I.annotate("Column", {
      description: "A column of the table: where it is in the file, its header as found, and a unique label."
    })
  )
) {}
export declare namespace Column {
  /**
   * The `Column` shape as it is encoded.
   *
   * @see {@link Column} for the schema that checks fields such as `index` and `letter`
   * @category models
   */
  export interface Encoded {
    readonly index: number
    readonly letter: string
    readonly header: string
    readonly label: string
  }
}
