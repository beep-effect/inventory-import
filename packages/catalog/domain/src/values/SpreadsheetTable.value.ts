/**
 * An uploaded spreadsheet (.csv or .xlsx) read into one table: what the review and staging take, whatever the
 * format. Nothing in a file is coerced on the way in.
 *
 * @packageDocumentation
 */

import * as Match from "effect/Match"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Column } from "../Reading/values/Column.value.ts"
import { CsvFormat } from "../Reading/values/CsvFormat.value.ts"
import { Note } from "../Reading/values/Note.value.ts"
import { Row } from "../Reading/values/Row.value.ts"
import { WorkbookFormat } from "../Reading/values/WorkbookFormat.value.ts"
import { $I } from "../internal/identity.ts"

/**
 * The file's format, from its contents rather than its name: csv or xlsx.
 *
 * **Details**
 *
 * The two formats the importer reads. `.xls` (Excel 97-2003) is refused with a way out (`fileProblem.oldExcel`).
 *
 * @see {@link FileKind.Encoded} for the input alternatives `"Csv"` and `"Xlsx"`
 * @category models
 */
export const FileKind = LiteralKit(["Csv", "Xlsx"]).pipe(
  $I.annotate("FileKind", {
    description: "The file's format, from its contents rather than its name: csv or xlsx."
  })
)
export type FileKind = typeof FileKind.Type
export declare namespace FileKind {
  /**
   * The `FileKind` shape as it is encoded.
   *
   * @see {@link FileKind} for the schema that distinguishes the cases `"Csv"` and `"Xlsx"`
   * @category models
   */
  export type Encoded = "Csv" | "Xlsx"
}

const Format = S.Union([CsvFormat, WorkbookFormat]).pipe(
  withStatics(() => ({ match: Match.typeTags<CsvFormat | WorkbookFormat>() }))
)

/**
 * An uploaded file read into one table, whatever its format: columns, rows and notes.
 *
 * **Details**
 *
 * An uploaded file read into one table: the shape the rest of the app imports from, whatever the format.
 * `rows.length` plus the blank rows, title rows and second-table rows named in `notes` accounts for every row.
 *
 * @see {@link SpreadsheetTable.Encoded} for fields such as `fileName` and `kind`
 * @category models
 */
export class SpreadsheetTable extends S.Opaque<SpreadsheetTable, { readonly brand: unique symbol }>()(
  S.Struct({
    fileName: S.String,
    kind: FileKind,
    format: Format,
    headerRowNumber: S.Int.annotateKey({ description: "The row the column names were found on, as in Excel." }),
    columns: S.Array(Column),
    rows: S.Array(Row),
    notes: S.Array(Note)
  })
    // A csv table read as a workbook, or the other way round, is never built: staging takes the kind from one field and
    // the sheet from the other, so the two are made to agree. Nothing stores this table, so there is no older value to
    // read leniently: staging stores the `StagedTable` made from it.
    // decision: 2026-12-01-schemas-admitting-impossible-states-tightened-stored-data-read-leniently
    .check(
      S.makeFilter(
        ({ kind, format }) =>
          Format.match({ Csv: () => FileKind.is.Csv(kind), Xlsx: () => FileKind.is.Xlsx(kind) })(format),
        {
          title: "A table's kind and its format agree",
          description: "A csv table has a csv format and an xlsx table a workbook format"
        }
      )
    )
    .pipe(
      $I.annotate("SpreadsheetTable", {
        description: "An uploaded file read into one table, whatever its format: columns, rows and notes."
      })
    )
) {
  static readonly Format = Format

  static readonly encodeEffect = S.encodeEffect(this)
  static readonly is = S.is(this)
}
export declare namespace SpreadsheetTable {
  /**
   * The `SpreadsheetTable` shape as it is encoded.
   *
   * @see {@link SpreadsheetTable} for the schema that checks fields such as `fileName` and `kind`
   * @category models
   */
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
