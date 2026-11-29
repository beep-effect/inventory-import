/**
 * An uploaded spreadsheet (.csv or .xlsx) read into one table: what the review and staging take, whatever the
 * format. Nothing in a file is coerced on the way in.
 *
 * @packageDocumentation
 */
import * as S from "effect/Schema"
import { Column } from "../Reading/values/Column.value.ts"
import { CsvFormat } from "../Reading/values/CsvFormat.value.ts"
import { Note } from "../Reading/values/Note.value.ts"
import { Row } from "../Reading/values/Row.value.ts"
import { WorkbookFormat } from "../Reading/values/WorkbookFormat.value.ts"

/** The two formats the importer reads. `.xls` (Excel 97-2003) is refused with a way out (`fileProblem.oldExcel`). */
export const FileKind = S.Literals(["csv", "xlsx"]).annotate({
  description: "The file's format, from its contents rather than its name: csv or xlsx."
})
/** One of the two `FileKind` names. */
export type FileKind = typeof FileKind.Type

/**
 * An uploaded file read into one table: the shape the rest of the app imports from, whatever the format.
 * `rows.length` plus the blank rows, title rows and second-table rows named in `notes` accounts for every row.
 */
export const SpreadsheetTable = S.Struct({
  fileName: S.String,
  kind: FileKind,
  format: S.Union([CsvFormat, WorkbookFormat]),
  headerRowNumber: S.Int.annotateKey({ description: "The row the column names were found on, as in Excel." }),
  columns: S.Array(Column),
  rows: S.Array(Row),
  notes: S.Array(Note)
}).annotate({ description: "An uploaded file read into one table, whatever its format: columns, rows and notes." })
/** A decoded `SpreadsheetTable`: what the review receives. */
export type SpreadsheetTable = typeof SpreadsheetTable.Type
