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
 * The most data rows one import takes, online and offline. Past it the person is asked to split the file. This is the one
 * number to change for a higher limit.
 *
 * **Details**
 *
 * The server's memory sets it. In a server held to 128 MB with 50,000 items in stock, a file of 3,000 rows and 6 columns
 * reached 103 MB at the end of its upload, 4,000 rows reached 125 MB, and with 5,000 rows the server ran out.
 *
 * A data row is any row under the heading that holds something, so a total row counts too. The heading and blank rows do
 * not.
 *
 * **Gotchas**
 *
 * It bounds what a new import may send, never what is read back: a stored import or a saved draft may hold up to
 * {@link maxStoredRows}.
 *
 * @category constants
 */
export const maxStagedRows = 3_000

/**
 * The most rows a stored import or a draft saved on a device may hold.
 *
 * **Gotchas**
 *
 * It is higher than {@link maxStagedRows} because imports and drafts made under the earlier limit of 50,000 rows still
 * open, are confirmed and are removed. Lowering it makes those unreadable. Every schema that reads a stored thing takes
 * this bound, and so does the wire, so that a file over the import limit is refused in words and not as a bad request.
 *
 * @category constants
 */
export const maxStoredRows = 50_000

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
      .check(S.isMaxLength(maxStoredRows))
      .annotateKey({ description: `The data rows, in file order: at most ${maxStoredRows}` }),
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
