/**
 * CSV bytes -> a grid of text cells, with @beep/csv. The upload screen runs this inside its own module worker
 * (packages/catalog/web/src/Upload.atoms.ts). A CSV has no types, so every cell is text or empty; the app decides what "12" or
 * "03/04/2026" means. The reader's findings become the same Notes and problems the person saw before.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import * as Csv from "@beep/csv/Csv"
import { CsvFatalFinding, CsvWarningFinding } from "@beep/csv/CsvDiagnostic"
import { CsvReadOptions, delimiterName } from "@beep/csv/CsvOptions"
import { CsvRead } from "@beep/csv/CsvRead"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { GridRow } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
import { describeCsv, describeRows } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
import { Cell } from "@inventory/catalog-domain/Reading/values/Cell.value"
import { Note } from "@inventory/catalog-domain/Reading/values/Note.value"
import { rowsAbout } from "@inventory/catalog-domain/Staging/Upload.rules"
import type { SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"

import type { ReadProgress } from "./read.ts"

const textCell = (text: string): Cell =>
  Str.isEmpty(text)
    ? Cell.make({ type: "empty", text: "" }, { disableChecks: true })
    : Cell.make({ type: "text", text }, { disableChecks: true })

/** Characters of text read at a time: about 3,000 rows of a usual item list, a few milliseconds each. */
export const pieceChars = 256 * 1024

/** Reads a CSV the person chose into a table. `bytes` are the whole file. */
export const readCsv = Effect.fn("Spreadsheet.readCsv")(function* (input: {
  readonly fileName: string
  readonly bytes: Uint8Array
  readonly notes: ReadonlyArray<Note>
  readonly onProgress: (progress: ReadProgress) => void
  /** Characters per piece; tests vary it to prove pieces never change the result. */
  readonly pieceChars: number
}): Effect.fn.Return<SpreadsheetTable, FileProblem> {
  const report = input.onProgress
  const result = Csv.parseBytesInPiecesResult(input.bytes, {
    options: CsvReadOptions.default,
    pieceChars: input.pieceChars,
    onPiece: dual(3, (rowsRead: number, charsRead: number, charsTotal: number): void =>
      report({ rowsRead, rowsAbout: rowsAbout({ rowsRead, charsRead, charsTotal }), exact: charsRead >= charsTotal })
    )
  })
  if (Result.isFailure(result)) {
    const first = A.headNonEmpty(result.failure.diagnostics).finding
    const why = CsvFatalFinding.guards.UnterminatedQuote(first)
      ? ` past row ${first.record + 1}: a quote (") there is never closed, so the rest of the file would run into one cell`
      : `: ${result.failure.message}`
    return yield* Effect.fail(
      fileProblem.unreadable({ fileName: input.fileName, why, todo: "Fix that row in the file and choose it again." })
    )
  }
  const read = result.success
  const grid: Array<GridRow> = A.map(read.table.records, (fields, i) => ({
    rowNumber: i + 1,
    cells: A.map(fields, textCell),
    hidden: false
  }))
  const delimiter = read.delimiter.delimiter
  const encoding =
    read.source.input === "bytes" && read.source.encoding.encoding === "windows-1252" ? "windows-1252" : "utf-8"

  const notes: Array<Note> = [...input.notes]
  if (delimiter !== ",") {
    notes.push(
      Note.make(
        {
          kind: "delimiter",
          level: "info",
          message: `Columns are separated by ${delimiterName(delimiter)}.`,
          rows: []
        },
        { disableChecks: true }
      )
    )
  }
  if (encoding === "windows-1252") {
    const rows = A.map(
      A.filter(grid, (row) => A.some(row.cells, (cell) => /[^\x00-\x7f]/.test(cell.text))),
      (row) => row.rowNumber
    )
    notes.push(
      Note.make(
        {
          kind: "notUtf8",
          level: "warning",
          message:
            'The file is not UTF-8, so it was read as Windows-1252, the encoding Excel uses for "CSV (Comma delimited)". ' +
            (A.isReadonlyArrayEmpty(rows)
              ? "No accented letters or symbols were found."
              : `Check accented letters and symbols in ${describeRows(rows)}. Saving as "CSV UTF-8" avoids this.`),
          rows
        },
        { disableChecks: true }
      )
    )
  }
  // papaparse reported a closing quote followed by text ("InvalidQuotes"); a quote inside an unquoted field it never
  // reported, so that finding gets no Note yet.
  const stray = A.filterMap(CsvRead.warnings(read), (warning) =>
    CsvWarningFinding.guards.TextAfterClosingQuote(warning.finding)
      ? Result.succeed(warning.finding.record + 1)
      : Result.failVoid
  )
  if (A.isReadonlyArrayNonEmpty(stray)) {
    notes.push(
      Note.make(
        {
          kind: "strayQuote",
          level: "warning",
          message: `${Str.replace(/^r/, "R")(describeRows(stray))} ${stray.length === 1 ? "has" : "have"} a quote (") in an odd place; check how ${stray.length === 1 ? "it was" : "they were"} split into columns.`,
          rows: stray
        },
        { disableChecks: true }
      )
    )
  }
  return yield* describeCsv({
    fileName: input.fileName,
    delimiter,
    encoding,
    grid: { rows: grid, merges: [], hiddenColumns: [] },
    notes
  })
})
