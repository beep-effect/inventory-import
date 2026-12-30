/**
 * A column of a staged file: its position, Excel's letter and the heading as shown.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import { MAX_COLUMN } from "@beep/xlsx/XlsxAddress"

import { $I } from "../internal/identity.ts"

/**
 * Excel's last column, XFD, from 0: a column's place in a file is never past it. The workbook reader's own bound.
 *
 * @category constants
 */
export const lastColumnIndex = MAX_COLUMN

/**
 * A column of the file: its position, Excel's letter and the heading as shown
 *
 * @see {@link StagedColumn.Encoded} for fields such as `index` and `letter`
 * @category models
 */
export class StagedColumn extends S.Opaque<StagedColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    index: S.Int.check(S.isBetween({ minimum: 0, maximum: lastColumnIndex })).annotateKey({
      description: "The column's place in the table's rows, from 0; never past Excel's last column, XFD",
      examples: [3]
    }),
    letter: S.String.check(S.isPattern(/^[A-Z]{1,3}$/)).annotateKey({
      description: "The column's letter in the file, as Excel shows it: A, B, AA, one to three capitals",
      examples: ["D"]
    }),
    label: S.String.check(S.isMaxLength(32767)).annotateKey({
      description: "The heading as the file shows it",
      examples: ["Unit"]
    })
  }).pipe(
    $I.annotate("StagedColumn", {
      description: "A column of the file: its position, Excel's letter and the heading as shown"
    })
  )
) {
  static readonly isLabel = S.is(this.fields.label)

  static readonly Collection = this.pipe(
    S.Array,
    withStatics((schema) => ({ is: S.is(schema) }))
  )
}

export declare namespace StagedColumn {
  /**
   * The encoded value of `StagedColumn`, written out.
   *
   * @see {@link StagedColumn} for the schema that checks fields such as `index` and `letter`
   * @category models
   */
  export interface Encoded {
    readonly index: number
    readonly letter: string
    readonly label: string
  }
}
