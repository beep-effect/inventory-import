/**
 * .xlsx bytes -> the grid of one sheet, with the XLSX reader. The upload screen runs this inside its own module worker.
 * Every sheet is counted (the chooser lists each one's rows, and the sheet with the most data is read), and only
 * the chosen sheet's rows are built. The package keeps each cell as the file holds it; here a cell becomes the
 * app's `Cell`: its type, its text without coercion and the text Excel would display.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Chunk from "effect/Chunk"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import * as Xlsx from "@beep/xlsx/Xlsx"
import { columnLetters } from "@beep/xlsx/XlsxAddress"
import { XlsxCell, XlsxFormatKind, XlsxNumberFormat, XlsxValue } from "@beep/xlsx/XlsxCell"
import type { XlsxContainer } from "@beep/xlsx/XlsxDiagnostic"
import { XlsxFatalFinding, XlsxLimit } from "@beep/xlsx/XlsxDiagnostic"
import type { XlsxParseError } from "@beep/xlsx/XlsxError"
import { XlsxLimits, XlsxReadOptions } from "@beep/xlsx/XlsxOptions"
import type { XlsxDateSystem } from "@beep/xlsx/XlsxSerial"
import { XlsxCalendar } from "@beep/xlsx/XlsxSerial"
import type { XlsxRow } from "@beep/xlsx/XlsxWorkbook"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { GridRow, MergedRange, SheetGrid } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
import { dateText, describeSheets, numberText } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
import { maxFileBytes, maxWorkbookInflatedBytes } from "@inventory/catalog-domain/Reading/Spreadsheet.rules"
import { Cell } from "@inventory/catalog-domain/Reading/values/Cell.value"
import { Note } from "@inventory/catalog-domain/Reading/values/Note.value"
import type { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import { plural } from "@inventory/catalog-domain/Words.rules"
import type { SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"
import { Invariant } from "@inventory/kernel/Invariant"

import type { ReadProgress } from "./SpreadsheetReader.rules.ts"

const options = XlsxReadOptions.make({
  limits: XlsxLimits.make({
    maxInputBytes: ByteSize.bytes(maxFileBytes.xlsx),
    maxInflatedBytes: ByteSize.bytes(maxWorkbookInflatedBytes)
  })
})

const withShown: {
  (shown: O.Option<string>, formula: O.Option<string>): (cell: Pick<Cell, "type" | "text">) => Cell
  (cell: Pick<Cell, "type" | "text">, shown: O.Option<string>, formula: O.Option<string>): Cell
} = dual(3, (cell: Pick<Cell, "type" | "text">, shown: O.Option<string>, formula: O.Option<string>): Cell => {
  const display = O.filter(shown, (text) => text !== cell.text)
  return Cell.make({
    ...cell,
    ...(O.isSome(display) ? { shown: display.value } : {}),
    ...(O.isSome(formula) ? { formula: `=${formula.value}` } : {})
  })
})

/** One cell of the package as the app's cell: its type, its text without coercion, and its displayed text. */
const toCell: {
  (system: XlsxDateSystem): (cell: XlsxRow["cells"][number]) => Cell
  (cell: XlsxRow["cells"][number], system: XlsxDateSystem): Cell
} = dual(2, (cell: XlsxRow["cells"][number], system: XlsxDateSystem): Cell => {
  const empty = (): Cell => withShown(Cell.empty, O.none(), cell.formula)
  return XlsxValue.match(cell.value, {
    Text: ({ text }) => withShown(Str.isEmpty(text) ? Cell.empty : { type: "Text", text }, O.none(), cell.formula),
    Boolean: ({ value }) => withShown({ type: "Boolean", text: value ? "TRUE" : "FALSE" }, O.none(), cell.formula),
    Error: ({ code }) => withShown({ type: "Error", text: code }, O.none(), cell.formula),
    Number: ({ value }) =>
      withShown({ type: "Number", text: numberText(value) }, XlsxCell.shown(cell, system), cell.formula),
    Date: ({ serial }) => {
      const at = XlsxCalendar.fromSerial(serial, system)
      const text = dateText({
        day: Math.floor(serial),
        y: at.year,
        m: at.month,
        d: at.day,
        H: at.hour,
        M: at.minute,
        S: at.second
      })
      return withShown({ type: "Date", text }, XlsxCell.shown(cell, system), cell.formula)
    },
    Blank: empty,
    Unreadable: empty
  })
})

/** Why the package stopped, as the problem the person is told. */
const problemOf: {
  (fileName: string, bytes: number): (error: XlsxParseError) => FileProblem
  (error: XlsxParseError, fileName: string, bytes: number): FileProblem
} = dual(3, (error: XlsxParseError, fileName: string, bytes: number): FileProblem => {
  const finding = error.fatal.finding
  if (XlsxFatalFinding.guards.LimitExceeded(finding) && XlsxLimit.is.InputBytes(finding.limit)) {
    return fileProblem.tooManyBytes({ fileName, bytes, limitBytes: maxFileBytes.xlsx, what: "workbooks" })
  }
  if (
    XlsxFatalFinding.guards.LimitExceeded(finding) &&
    (XlsxLimit.is.InflatedBytes(finding.limit) || XlsxLimit.is.PartBytes(finding.limit))
  ) {
    return fileProblem.Unreadable({
      fileName,
      why: `: it unpacks to more than ${Math.round(maxWorkbookInflatedBytes / (1024 * 1024))} MB`,
      todo: "Split it into smaller files, or delete sheets and columns that are not needed, and choose it again."
    })
  }
  return fileProblem.Unreadable({ fileName, why: ": it looks damaged or incomplete" })
})

/**
 * What an archive is, from its first bytes and the names inside: a workbook this reader takes, or which other kind of
 * file. Asked only of a file that starts as a zip archive or an older Office file does.
 *
 * @category getters
 */
export const containerOf = (bytes: Uint8Array): XlsxContainer => Xlsx.container(bytes)

/** Rows between two progress reports while a sheet's grid is built. */
const reportEvery = 2000

const listed: {
  (limit: number): (items: ReadonlyArray<string>) => string
  (items: ReadonlyArray<string>, limit: number): string
} = dual(2, (items: ReadonlyArray<string>, limit: number): string =>
  items.length <= limit ? A.join(items, ", ") : `${A.join(A.take(items, limit), ", ")} and ${items.length - limit} more`
)

const unreadableNote: {
  (unreadableRows: ReadonlyArray<number>): (unreadable: A.NonEmptyReadonlyArray<string>) => Note
  (unreadable: A.NonEmptyReadonlyArray<string>, unreadableRows: ReadonlyArray<number>): Note
} = dual(2, (unreadable: A.NonEmptyReadonlyArray<string>, unreadableRows: ReadonlyArray<number>): Note =>
  Note.make({
    kind: "UnreadableCells",
    level: "Warning",
    message: `${plural(unreadable.length, "cell", "cells")} could not be read and ${unreadable.length === 1 ? "was" : "were"} left empty: ${listed(unreadable, 5)}. The file itself holds no usable value there; open it in Excel and retype ${unreadable.length === 1 ? "it" : "them"} if ${unreadable.length === 1 ? "it matters" : "they matter"}.`,
    rows: unreadableRows
  })
)

/**
 * Reads a workbook the person chose into a table from one sheet (`sheet`, or the one with the most data). Once its
 * sheets are listed, a refusal carries the list (`RefusedFile`).
 *
 * @category programs
 */
export const readXlsx = Effect.fn("Spreadsheet.readXlsx")(function* (input: {
  readonly fileName: string
  readonly bytes: Uint8Array
  readonly sheet: O.Option<string>
  readonly notes: ReadonlyArray<Note>
  readonly onProgress: (progress: ReadProgress) => void
}): Effect.fn.Return<SpreadsheetTable, FileProblem | RefusedFile> {
  const { fileName, bytes } = input
  const failed = (error: XlsxParseError): FileProblem => problemOf(error, fileName, bytes.length)
  const outline = yield* Effect.mapError(Xlsx.outline(bytes, options), failed)
  const system = outline.dateSystem
  return yield* describeSheets({
    fileName,
    sheets: A.map(outline.sheets, (sheet) => ({
      name: sheet.count.info.name,
      visibility: sheet.count.info.state,
      rowCount: sheet.count.rowsWithValues,
      filledCells: sheet.count.cellsWithValues
    })),
    sheet: input.sheet,
    notes: input.notes,
    grid: Effect.fnUntraced(function* (
      index: number
    ): Effect.fn.Return<{ readonly grid: SheetGrid; readonly notes: ReadonlyArray<Note> }, FileProblem> {
      const sheet = yield* O.match(A.get(outline.sheets, index), {
        onNone: () => Effect.die(Invariant.make({ message: "sheet index out of range" })),
        onSome: Effect.succeed
      })
      const total = sheet.count.rows
      const kept = yield* Xlsx.rows(bytes, sheet.count.info.name, options).pipe(
        Stream.mapError(failed),
        Stream.zipWithIndex,
        Stream.tap(([, index]) =>
          (index + 1) % reportEvery === 0
            ? Effect.sync(() => input.onProgress({ rowsRead: index + 1, rowsAbout: total, exact: true }))
            : Effect.void
        ),
        Stream.map(([row]) => row),
        Stream.runCollect
      )
      input.onProgress({ rowsRead: total, rowsAbout: total, exact: true })
      // The grid runs from A1 to the last cell the sheet writes, whatever extent the file declares for itself.
      const extent = A.reduce(kept, { row: 0, column: -1 }, (extent, row) =>
        O.match(A.last(row.cells), {
          onNone: () => extent,
          onSome: (last) => ({ row: Math.max(extent.row, row.number), column: Math.max(extent.column, last.column) })
        })
      )
      const width = extent.column + 1
      const first = A.reduce(kept, HashMap.empty<number, number>(), (rows, row, index) =>
        row.number > extent.row || HashMap.has(rows, row.number) ? rows : HashMap.set(rows, row.number, index)
      )
      const selected = A.filter(kept, (row, index) =>
        first.pipe(
          HashMap.get(row.number),
          O.exists((at) => at === index)
        )
      )
      const rows = A.makeBy(extent.row, (index): GridRow => {
        const rowNumber = index + 1
        const row = first.pipe(
          HashMap.get(rowNumber),
          O.flatMap((index) => A.get(kept, index))
        )
        function* cells(): Generator<Cell> {
          let column = 0
          if (O.isSome(row)) {
            // The workbook reader returns unique cells in increasing column order.
            for (const cell of row.value.cells) {
              while (column < cell.column) {
                yield Cell.empty
                column++
              }
              yield toCell(cell, system)
              column++
            }
          }
          // Array.makeBy, used for the blank grid, produced at least one cell even on a blank sheet.
          while (column < Math.max(width, 1)) {
            yield Cell.empty
            column++
          }
        }
        return { rowNumber, cells: A.fromIterable(cells()), hidden: O.exists(row, (row) => row.hidden) }
      })
      const unreadable = A.flatMap(selected, (row) =>
        A.filterMap(
          row.cells,
          Filter.fromPredicateOption((cell) =>
            XlsxValue.guards.Unreadable(cell.value) ? O.some({ column: cell.column, row: row.number }) : O.none()
          )
        )
      )
      const notShown = Iterable.filterMap(
        Iterable.flatMap(selected, (row) => row.cells),
        Filter.fromPredicateOption((cell) =>
          XlsxValue.isAnyOf(["Number", "Date"])(cell.value) &&
          O.isNone(XlsxCell.shown(cell, system)) &&
          !XlsxFormatKind.guards.General(XlsxNumberFormat.kind(cell.format))
            ? O.some(cell.format.code)
            : O.none()
        )
      )
      const formats = Iterable.reduce(
        notShown,
        { codes: Chunk.empty<string>(), counts: HashMap.empty<string, number>() },
        ({ codes, counts }, code) =>
          counts.pipe(
            HashMap.get(code),
            O.match({
              onNone: () => ({ codes: Chunk.append(codes, code), counts: HashMap.set(counts, code, 1) }),
              onSome: (count) => ({ codes, counts: HashMap.set(counts, code, count + 1) })
            })
          )
      )
      const notes = [
        ...A.match(unreadable, {
          onEmpty: A.empty<Note>,
          onNonEmpty: (cells) => [
            unreadableNote(
              A.map(cells, ({ column, row }) => `${columnLetters(column)}${row}`),
              A.dedupe(A.map(cells, ({ row }) => row))
            )
          ]
        }),
        ...formats.codes.pipe(
          Chunk.toReadonlyArray,
          A.map((code) => {
            const cells = HashMap.getUnsafe(formats.counts, code)
            return Note.make({
              kind: "FormatNotShown",
              level: "Info",
              message: `${plural(cells, "cell has", "cells have")} the number format ${code}, which is not shown here as Excel shows it; the stored ${cells === 1 ? "value was" : "values were"} read.`,
              rows: []
            })
          })
        )
      ]
      const merges: Array<MergedRange> = A.map(sheet.merges, (range) => ({
        firstRow: range.first.row,
        lastRow: range.last.row,
        firstColumn: range.first.column,
        lastColumn: range.last.column
      }))
      return { grid: { rows, merges, hiddenColumns: sheet.hiddenColumns }, notes }
    })
  })
})
