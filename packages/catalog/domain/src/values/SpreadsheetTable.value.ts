/**
 * An uploaded spreadsheet (.csv or .xlsx) read into one table: what the review and staging take, whatever the
 * format. Nothing in a file is coerced on the way in.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Column } from "../Reading/values/Column.value.ts"
import { CsvFormat } from "../Reading/values/CsvFormat.value.ts"
import { Note } from "../Reading/values/Note.value.ts"
import { Row } from "../Reading/values/Row.value.ts"
import { WorkbookFormat } from "../Reading/values/WorkbookFormat.value.ts"

/** The two formats the importer reads. `.xls` (Excel 97-2003) is refused with a way out (`fileProblem.oldExcel`). */
export const FileKind = LiteralKit(["csv", "xlsx"]).annotate({
  description: "The file's format, from its contents rather than its name: csv or xlsx."
})
/** One of the two `FileKind` names. */
export type FileKind = typeof FileKind.Type
/** `FileKind` on the wire. */
export declare namespace FileKind {
  export type Encoded = "csv" | "xlsx"
}

/**
 * An uploaded file read into one table: the shape the rest of the app imports from, whatever the format.
 * `rows.length` plus the blank rows, title rows and second-table rows named in `notes` accounts for every row.
 */
export class SpreadsheetTable extends S.Opaque<SpreadsheetTable, { readonly brand: unique symbol }>()(
  S.Struct({
    fileName: S.String,
    kind: FileKind,
    format: S.Union([CsvFormat, WorkbookFormat]),
    headerRowNumber: S.Int.annotateKey({ description: "The row the column names were found on, as in Excel." }),
    columns: S.Array(Column),
    rows: S.Array(Row),
    notes: S.Array(Note)
  }).annotate({ description: "An uploaded file read into one table, whatever its format: columns, rows and notes." })
) {}
/** `SpreadsheetTable` on the wire. */
export declare namespace SpreadsheetTable {
  export interface Encoded {
    readonly fileName: string
    readonly kind: FileKind.Encoded
    readonly format: CsvFormat.Encoded | WorkbookFormat.Encoded
    readonly headerRowNumber: number
    readonly columns: ReadonlyArray<Column.Encoded>
    readonly rows: ReadonlyArray<Row.Encoded>
    readonly notes: ReadonlyArray<Note.Encoded>
  }
}
