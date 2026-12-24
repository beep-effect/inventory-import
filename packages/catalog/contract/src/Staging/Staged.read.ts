/**
 * A file as it is staged for review: the fields of an item a column can fill, and the table of typed cells, its
 * columns and its notes. The one thing not to break: a staged cell is what the file said, never a corrected value.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { nullAsNone } from "@beep/schema/Wire"

import { $I } from "../internal/identity.ts"
import { RowNumber } from "../values/RowNumber.value.ts"
import { StagedColumn } from "../values/StagedColumn.value.ts"
import { StagedNote } from "./values/StagedNote.value.ts"
import { StagedRow, maxColumns } from "./values/StagedRow.value.ts"

const bounded = (max: number) => S.String.check(S.isMaxLength(max))

/**
 * The most rows one import stages. Past it the person is asked to split the file. Measured against local D1, 50,000 rows stage in 6 to 16 s, review in 0.7 s
 * and confirm in about 11 s, in 200 statements of two bound values each. Larger files were not measured.
 *
 * @category constants
 */
export const maxStagedRows = 50000

/**
 * The most items one row of a file can hold, and so the highest part a row id can carry (`row-7.9999`): the result
 * and the plan of a confirm number a row's items no higher.
 *
 * @category constants
 */
export const maxPart = 9_999

/**
 * An uploaded file as the server keeps it until the person confirms: the reader's table, trimmed to what the review needs
 *
 * **Details**
 *
 * An uploaded file as the server keeps it until the person confirms: the reader's table, trimmed to what the
 * review needs. Nothing in it is an item yet.
 *
 * @see {@link StagedTable.Encoded} for fields such as `fileName` and `kind`
 * @category models
 */
export class StagedTable extends S.Opaque<StagedTable, { readonly brand: unique symbol }>()(
  S.Struct({
    fileName: bounded(255).annotateKey({ description: "The file's name as it was chosen", examples: ["items.csv"] }),
    kind: S.Literals(["Csv", "Xlsx"]).annotateKey({ description: "What kind of file it was read as" }),
    sheet: bounded(200).pipe(nullAsNone({ description: "The sheet the table came from; null for a CSV" })),
    headerRowNumber: RowNumber.annotateKey({
      description: "The row the headings are on, as Excel numbers it",
      examples: [1]
    }),
    columns: S.Array(StagedColumn)
      .check(S.isMinLength(1), S.isMaxLength(maxColumns))
      .annotateKey({ description: `The file's columns, in order: one to ${maxColumns}` }),
    rows: S.Array(StagedRow)
      .check(S.isMaxLength(maxStagedRows))
      .annotateKey({ description: `The data rows, in file order: at most ${maxStagedRows}` }),
    // Not bounded in count here: this is also how a stored file is read, and one staged before `maxNotes` may hold more.
    // What an upload sends is bounded (`UploadHead`).
    notes: S.Array(StagedNote).annotateKey({ description: "What the reader did, skipped or noticed" })
  }).pipe(
    $I.annotate("StagedTable", {
      description:
        "An uploaded file as the server keeps it until the person confirms: the reader's table, trimmed to what the review needs"
    })
  )
) {
  static readonly is = S.is(this)
}
export declare namespace StagedTable {
  /**
   * `StagedTable` on the wire.
   *
   * @see {@link StagedTable} for the schema that checks fields such as `fileName` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly fileName: string
    readonly kind: "Csv" | "Xlsx"
    readonly sheet: string | null
    readonly headerRowNumber: number
    readonly columns: ReadonlyArray<StagedColumn.Encoded>
    readonly rows: ReadonlyArray<StagedRow.Encoded>
    readonly notes: ReadonlyArray<StagedNote.Encoded>
  }
}
