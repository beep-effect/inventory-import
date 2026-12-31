/**
 * How a grid of cells (from a CSV or one sheet of a workbook) becomes a table: which row holds the column names,
 * which rows are data, and a Note for everything set aside or worth a look. Pure, so the same rules hold in the
 * browser, in a Worker and in tests. Do not break: a row is never dropped or a value changed without a Note.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { columnLetters } from "@beep/xlsx/XlsxAddress"
import { XlsxSheetState } from "@beep/xlsx/XlsxWorkbook"

import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { Invariant } from "@inventory/kernel/Invariant"

import { plural } from "../Words.rules.ts"
import { SpreadsheetTable } from "../values/SpreadsheetTable.value.ts"
import { formulaOf, shownOf } from "./Spreadsheet.rules.ts"
import { Cell } from "./values/Cell.value.ts"
import { CellType } from "./values/CellType.value.ts"
import { Column } from "./values/Column.value.ts"
import { CsvFormat } from "./values/CsvFormat.value.ts"
import { ExtraCell } from "./values/ExtraCell.value.ts"
import { Note } from "./values/Note.value.ts"
import { RefusedFile } from "./values/RefusedFile.value.ts"
import { Row } from "./values/Row.value.ts"
import { SheetChoice } from "./values/SheetChoice.value.ts"
import { SheetChoiceReason } from "./values/SheetChoiceReason.value.ts"
import { SheetSummary } from "./values/SheetSummary.value.ts"
import { WorkbookFormat } from "./values/WorkbookFormat.value.ts"
/**
 * One row of the grid as read, before the header is known. `cells[i]` is spreadsheet column `i` (0 = A).
 *
 * @category models
 */
export interface GridRow {
  readonly rowNumber: number
  readonly cells: ReadonlyArray<Cell>
  readonly hidden: boolean
}

/**
 * A block of merged cells. Rows are 1-based as in Excel, columns 0-based.
 *
 * @category models
 */
export interface MergedRange {
  readonly firstRow: number
  readonly lastRow: number
  readonly firstColumn: number
  readonly lastColumn: number
}

/**
 * One sheet's cells in file order, plus what Excel knows about them that the cells do not say.
 *
 * @category models
 */
export interface SheetGrid {
  readonly rows: ReadonlyArray<GridRow>
  readonly merges: ReadonlyArray<MergedRange>
  readonly hiddenColumns: ReadonlyArray<number>
}

/**
 * A workbook sheet handed to `describeWorkbook`.
 *
 * @category models
 */
export interface WorkbookSheet {
  readonly name: string
  readonly visibility: SheetSummary["visibility"]
  readonly grid: SheetGrid
}

/**
 * How far down a sheet the column names are looked for: the first 20 rows that hold anything. Title blocks above a
 * table are rarely longer; a header further down is reported (`fileProblem.noHeaderRow`) rather than guessed.
 *
 * @category constants
 */
export const headerSearchRows = 20

/**
 * The empty cell, shared by every blank position: a 50,000-row sheet has many, and one object serves them all.
 *
 * @category constructors
 */

const plainNumber = new Intl.NumberFormat("en-US", { useGrouping: false, maximumSignificantDigits: 15 })

/**
 * A stored number as plain decimal text at the 15 significant digits Excel keeps and shows: no exponent and no
 * floating-point noise, so money can be read as cents from the digits.
 *
 * **Example** (Dropping floating-point noise from a decimal)
 *
 * ```ts
 * import { numberText } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
 *
 * numberText(0.30000000000000004)
 * // => "0.3"
 * ```
 *
 * **Example** (Writing a large number to fifteen significant digits)
 *
 * ```ts
 * import { numberText } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
 *
 * numberText(123456789012345680)
 * // => "123456789012346000"
 * ```
 *
 * @category formatting
 */
export const numberText = (value: number): string => (value === 0 ? "0" : plainNumber.format(value))

const two = (n: number): string => Str.padStart(2, "0")(String(n))

/**
 * A spreadsheet date as ISO 8601 text, from its stored parts, so day and month are never guessed from a display
 * format. A whole day is `2026-03-04`; with a time `2026-03-04T14:30:00`; a time alone (day 0) is `14:30:00`.
 *
 * **Example** (Writing a date with no time of day)
 *
 * ```ts
 * import { dateText } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
 *
 * dateText({ day: 46085, y: 2026, m: 3, d: 4, H: 0, M: 0, S: 0 })
 * // => "2026-03-04"
 * ```
 *
 * **Example** (Writing the time from a time-only cell)
 *
 * ```ts
 * import { dateText } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
 *
 * dateText({ day: 0, y: 1899, m: 12, d: 30, H: 14, M: 30, S: 0 })
 * // => "14:30:00"
 * ```
 *
 * @category formatting
 */
export const dateText = (parts: {
  readonly day: number
  readonly y: number
  readonly m: number
  readonly d: number
  readonly H: number
  readonly M: number
  readonly S: number
}): string => {
  const time = `${two(parts.H)}:${two(parts.M)}:${two(parts.S)}`
  if (parts.day === 0) return time
  const date = `${Str.padStart(4, "0")(String(parts.y))}-${two(parts.m)}-${two(parts.d)}`
  return parts.H === 0 && parts.M === 0 && parts.S === 0 ? date : `${date}T${time}`
}

/**
 * The spreadsheet's column letter for a zero-based index.
 *
 * **Example** (Naming the first column from index zero)
 *
 * ```ts
 * import { columnLetter } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
 *
 * columnLetter(0)
 * // => "A"
 * ```
 *
 * **Example** (Naming a column past Z)
 *
 * ```ts
 * import { columnLetter } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
 *
 * columnLetter(27)
 * // => "AB"
 * ```
 *
 * @category formatting
 */
export const columnLetter = columnLetters

/** Column letters in the spreadsheet's order: Z before AA. */
const byColumn = Order.combine(Order.mapInput(Order.Number, Str.length), Order.String)

const isBlank = (row: GridRow): boolean => A.every(row.cells, (cell) => CellType.is.Empty(cell.type))
const filledCount = (row: GridRow): number =>
  A.reduce(row.cells, 0, (n, cell) => (CellType.is.Empty(cell.type) ? n : n + 1))
/** The place of a row's first cell that holds anything. */
const firstFilled = (row: GridRow): O.Option<number> =>
  A.findFirstIndex(row.cells, (cell) => !CellType.is.Empty(cell.type))
const isNumberLike = S.is(S.String.check(S.isPattern(/^[\s\d.,+\-$€£%()]*$/)))
const hasDigit = S.is(S.String.check(S.isPattern(/\d/)))
/** A header cell is words: text that is not a number in disguise. */
const isLabel = (cell: Cell): boolean =>
  CellType.is.Empty(cell.type) || (CellType.is.Text(cell.type) && !(isNumberLike(cell.text) && hasDigit(cell.text)))
const totalWord = /^\s*(grand\s+|sub-?)?totals?\b/i

/**
 * Row numbers as words for a message, at most three of them named, so a long list stays one readable sentence.
 *
 * **Example** (Naming one row)
 *
 * ```ts
 * import { describeRows } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
 *
 * describeRows([9])
 * // => "row 9"
 * ```
 *
 * **Example** (Joining two row numbers with and)
 *
 * ```ts
 * import { describeRows } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
 *
 * describeRows([9, 12])
 * // => "rows 9 and 12"
 * ```
 *
 * **Example** (Naming the first three rows and counting the rest)
 *
 * ```ts
 * import { describeRows } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
 *
 * describeRows([9, 12, 15, 21, 30, 31, 40])
 * // => "rows 9, 12, 15 and 4 more"
 * ```
 *
 * @category formatting
 */
export const describeRows = (rows: ReadonlyArray<number>): string =>
  `${rows.length === 1 ? "row" : "rows"} ${listUpTo(A.map(rows, String), shownInList)}`

/** "Row 9", "Rows 9 and 12": `describeRows` at the start of a sentence. */
const Rows = (rows: ReadonlyArray<number>): string => Str.capitalize(describeRows(rows))

/**
 * Items as words for a message, at most `limit` of them named and the rest counted: "a, b and c", "a, b, c and 4
 * more". A message names a list only when it has something in it; an empty one reads "none".
 */
const listUpTo: {
  (limit: number): (items: ReadonlyArray<string>) => string
  (items: ReadonlyArray<string>, limit: number): string
} = dual(2, (items: ReadonlyArray<string>, limit: number): string => {
  const shown = A.take(items, limit)
  const more = items.length - shown.length
  if (more > 0) return `${A.join(shown, ", ")} and ${more} more`
  return A.matchRight(shown, {
    onEmpty: () => "none",
    onNonEmpty: (init, last) => (A.isReadonlyArrayNonEmpty(init) ? `${A.join(init, ", ")} and ${last}` : last)
  })
})

/** How many items a message names before it counts the rest. */
const shownInList = 3

/** `listUpTo` with the usual three named. */
const listOf = (items: ReadonlyArray<string>): string => listUpTo(items, shownInList)

const note = (input: Parameters<typeof Note.make>[0]): Note => Note.make(input)

const noteWhen: {
  (make: () => Note): (condition: boolean) => O.Option<Note>
  (condition: boolean, make: () => Note): O.Option<Note>
} = dual(2, (condition: boolean, make: () => Note): O.Option<Note> => (condition ? O.some(make()) : O.none()))

/** How much of a cell a message quotes before it cuts the text. */
const quotedLength = 60

/** A text in quotes for a message, cut at `max` characters with "...". */
const quoteUpTo: {
  (max: number): (text: string) => string
  (text: string, max: number): string
} = dual(
  2,
  (text: string, max: number): string => `"${text.length > max ? `${Str.trimEnd(Str.slice(0, max)(text))}...` : text}"`
)

/** `quoteUpTo` at the usual length. */
const quote = (text: string): string => quoteUpTo(text, quotedLength)

/** The header row, the columns it names and the data rows under it, with Notes. Shared by CSV and workbook. */
interface Layout {
  readonly headerRowNumber: number
  readonly columns: ReadonlyArray<Column>
  readonly rows: ReadonlyArray<Row>
  readonly notes: ReadonlyArray<Note>
}

const layoutSheet = Effect.fn("SheetLayout.layoutSheet")(function* (input: {
  readonly fileName: string
  readonly sheetName: O.Option<string>
  readonly grid: SheetGrid
}): Effect.fn.Return<Layout, FileProblem> {
  const { grid } = input
  const where = O.match(input.sheetName, { onNone: () => "the file", onSome: (name) => `the sheet "${name}"` })
  const filled = A.filter(grid.rows, (row) => !isBlank(row))
  if (A.isReadonlyArrayEmpty(filled)) {
    return yield* Effect.fail(
      fileProblem.noValues({ fileName: input.fileName, sheet: input.sheetName, where: `in ${where}` })
    )
  }
  const widest = A.reduce(A.take(filled, 50), 0, (n, row) => Math.max(n, filledCount(row)))
  const need = widest === 1 ? 1 : Math.max(2, Math.ceil(widest / 2))
  const header = A.findFirst(
    A.take(filled, headerSearchRows),
    (row) => filledCount(row) >= need && A.every(row.cells, isLabel)
  )
  if (O.isNone(header)) {
    return yield* Effect.fail(
      fileProblem.NoHeaderRow({
        fileName: input.fileName,
        rows: headerSearchRows,
        sheet: input.sheetName
      })
    )
  }
  const headerRow = header.value

  const start = A.findFirstIndex(grid.rows, (row) => row.rowNumber === headerRow.rowNumber)
  if (O.isNone(start)) return yield* Effect.die(Invariant.make({ message: "the header row is not in the grid" }))
  const under = A.drop(grid.rows, start.value + 1)
  const tableStart = A.findFirstIndex(
    under,
    (row, index) =>
      O.exists(A.get(under, index - 1), isBlank)
      && filledCount(row) >= 2
      && A.every(
        row.cells,
        (cell) => CellType.is.Empty(cell.type) || (CellType.is.Text(cell.type) && !hasDigit(cell.text))
      )
  )
  const secondTable = O.flatMap(tableStart, (index) =>
    O.flatMap(A.get(under, index), (row) =>
      O.map(
        A.findLast(under, (other) => !isBlank(other)),
        (last) => ({
          first: row.rowNumber,
          last: last.rowNumber,
          names: listUpTo(
            A.map(
              A.filter(row.cells, (cell) => !CellType.is.Empty(cell.type)),
              (cell) => quoteUpTo(cell.text, 30)
            ),
            4
          )
        })
      )
    )
  )
  const firstTable = O.match(tableStart, { onNone: () => under, onSome: (index) => A.take(under, index) })
  const body = O.match(
    A.findLastIndex(firstTable, (row) => !isBlank(row)),
    {
      onNone: A.empty<GridRow>,
      onSome: (last) => A.take(firstTable, last + 1)
    }
  )
  const numbered = (keep: (row: GridRow) => boolean) =>
    A.filterMap(body, (row) => (keep(row) ? Result.succeed(row.rowNumber) : Result.failVoid))
  const blankInside = numbered(isBlank)
  const data = A.filter(body, (row) => !isBlank(row))

  // Columns run from the first with a name or a value in the table's rows to the last with a name; letters stay the
  // file's own. A title above the rows and a second table under them are not the table's, so neither moves its start.
  // The header row was chosen for its named cells, so it has a first and a last one.
  const span = O.all({
    first: firstFilled(headerRow),
    last: A.findLastIndex(headerRow.cells, (cell) => !CellType.is.Empty(cell.type))
  })
  if (O.isNone(span)) return yield* Effect.die(Invariant.make({ message: "the header row has no named cell" }))
  const firstColumn = A.reduce(A.getSomes(A.map(data, firstFilled)), span.value.first, Num.min)
  const lastColumn = span.value.last
  const headers = A.map(A.take(A.drop(headerRow.cells, firstColumn), lastColumn - firstColumn + 1), (cell, offset) => ({
    text: cell.text,
    trimmed: Str.trim(cell.text),
    letter: columnLetter(firstColumn + offset),
    offset
  }))
  const firstNamed = R.fromEntries(
    A.filterMap(A.reverse(headers), ({ trimmed, offset }) => {
      const key = Str.toLowerCase(trimmed)
      // The original plain-object assignment never indexed the inherited prototype accessor.
      return Str.isEmpty(key) || key === "__proto__" ? Result.failVoid : Result.succeed([key, offset] as const)
    })
  )
  const described = A.map(headers, ({ text, trimmed, letter, offset }) => {
    const before = O.filter(R.get(firstNamed, Str.toLowerCase(trimmed)), (first) => first < offset)
    const unnamed = Str.isEmpty(trimmed)
    const label = unnamed ? `Column ${letter}` : O.isSome(before) ? `${trimmed} (column ${letter})` : trimmed
    return {
      column: Column.make({ index: offset, letter, header: text, label }),
      duplicate: O.map(
        before,
        (first) => `${quote(trimmed)} (columns ${columnLetter(firstColumn + first)} and ${letter})`
      ),
      unnamed: unnamed ? O.some(letter) : O.none(),
      spaced: !unnamed && trimmed !== text ? O.some(quote(text)) : O.none()
    }
  })
  const columns = A.map(described, (header) => header.column)
  const duplicates = A.getSomes(A.map(described, (header) => header.duplicate))
  const unnamed = A.getSomes(A.map(described, (header) => header.unnamed))
  const spaced = A.getSomes(A.map(described, (header) => header.spaced))
  const width = lastColumn - firstColumn + 1
  const rows = A.map(data, (row) =>
    Row.make({
      rowNumber: row.rowNumber,
      cells: A.makeBy(width, (k) =>
        O.match(A.get(row.cells, firstColumn + k), { onNone: () => Cell.empty, onSome: identity })
      ),
      extra: A.filterMap(row.cells, (cell, c) =>
        c > lastColumn && !CellType.is.Empty(cell.type)
          ? Result.succeed(ExtraCell.make({ letter: columnLetter(c), cell }))
          : Result.failVoid
      ),
      hidden: row.hidden
    })
  )
  const rowNumbers = (keep: (row: Row) => boolean) =>
    A.filterMap(rows, (row) => (keep(row) ? Result.succeed(row.rowNumber) : Result.failVoid))
  const short = A.filterMap(data, (row) =>
    row.cells.length < lastColumn + 1 ? Result.succeed(row.rowNumber) : Result.failVoid
  )
  const extraColumns = A.sort(A.dedupe(A.flatMap(rows, (row) => A.map(row.extra, ({ letter }) => letter))), byColumn)
  const withExtra = rowNumbers((row) => A.isReadonlyArrayNonEmpty(row.extra))
  const hiddenRows = rowNumbers((row) => row.hidden)
  const startsWithTotal = (cells: ReadonlyArray<Cell>): boolean =>
    O.exists(
      A.findFirst(cells, (cell) => !CellType.is.Empty(cell.type)),
      (cell) => CellType.is.Text(cell.type) && totalWord.test(cell.text)
    )
  // An unnamed column before the first heading may hold a total's label, or a row number beside it.
  const beforeNamed = span.value.first - firstColumn
  const totals = rowNumbers((row) => startsWithTotal(row.cells) || startsWithTotal(A.drop(row.cells, beforeNamed)))
  const spacedCells = rowNumbers((row) =>
    A.some(row.cells, (cell) => CellType.is.Text(cell.type) && cell.text !== Str.trim(cell.text))
  )
  const cellsMatching = (keep: (cell: Cell) => boolean) =>
    Iterable.flatMap(rows, (row) =>
      Iterable.filterMap(row.cells, (cell, index) => {
        if (!keep(cell)) return Result.failVoid
        const letter = columnLetter(firstColumn + index)
        return Result.succeed({ cell, row: row.rowNumber, letter, ref: `${letter}${row.rowNumber}` })
      })
    )
  const formulas = A.fromIterable(cellsMatching((cell) => O.isSome(formulaOf(cell))))
  const formulaColumns = A.dedupe(A.map(formulas, ({ letter }) => letter))
  const formulaCount = A.countBy(formulas, ({ cell }) => !CellType.is.Empty(cell.type))
  const noResult = A.filterMap(formulas, ({ cell, ref }) =>
    CellType.is.Empty(cell.type) ? Result.succeed(ref) : Result.failVoid
  )
  const errorCells = A.fromIterable(cellsMatching((cell) => CellType.is.Error(cell.type)))
  const errors = A.map(errorCells, ({ cell, ref }) => `${ref} (${cell.text})`)
  const errorRows = A.dedupe(A.map(errorCells, ({ row }) => row))
  const dates = A.fromIterable(cellsMatching((cell) => CellType.is.Date(cell.type)))
  const dateColumns = A.dedupe(A.map(dates, ({ letter }) => letter))
  const dateShown = A.findFirst(dates, ({ cell }) => O.map(shownOf(cell), (shown) => `${quote(shown)} is ${cell.text}`))
  const zeros = A.fromIterable(
    Iterable.filterMap(
      cellsMatching((cell) => CellType.is.Number(cell.type)),
      Filter.fromPredicateOption(({ cell, ref, row }) =>
        shownOf(cell).pipe(
          O.filter((shown) => /^0\d/.test(shown)),
          O.map((shown) => ({
            text: `${ref} shows ${shown}, stored as ${cell.text}`,
            row
          }))
        )
      )
    )
  )
  const zeroCells = A.map(zeros, ({ text }) => text)
  const zeroRows = A.dedupe(A.map(zeros, ({ row }) => row))
  const longs = A.fromIterable(cellsMatching((cell) => CellType.is.Number(cell.type) && /^-?\d{16,}/.test(cell.text)))
  const longCells = A.map(longs, ({ cell, ref }) => `${ref} (${cell.text})`)
  const longRows = A.dedupe(A.map(longs, ({ row }) => row))

  const above = A.filter(filled, (row) => row.rowNumber < headerRow.rowNumber)
  const hiddenColumns = A.filter(grid.hiddenColumns, (c) =>
    Num.between(c, { minimum: firstColumn, maximum: lastColumn })
  )
  const notes = A.getSomes([
    noteWhen(A.isReadonlyArrayNonEmpty(duplicates), () =>
      note({
        kind: "DuplicateHeader",
        level: "Warning",
        message: `More than one column has the same name: ${listOf(duplicates)}. They are kept apart by column letter.`,
        rows: [headerRow.rowNumber]
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(unnamed), () =>
      note({
        kind: "EmptyHeader",
        level: "Warning",
        message: `${unnamed.length === 1 ? "Column" : "Columns"} ${listOf(unnamed)} ${unnamed.length === 1 ? "has" : "have"} no name in row ${headerRow.rowNumber}; ${unnamed.length === 1 ? "its cells are" : "their cells are"} kept under ${listOf(A.map(unnamed, (letter) => `"Column ${letter}"`))}.`,
        rows: [headerRow.rowNumber]
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(spaced), () =>
      note({
        kind: "HeaderSpaces",
        level: "Info",
        message: `${plural(spaced.length, "column name has", "column names have")} spaces at the start or end (${listOf(spaced)}); kept as found.`,
        rows: [headerRow.rowNumber]
      })
    ),
    // The text above the header often holds a rule for the import.
    noteWhen(A.isReadonlyArrayNonEmpty(above), () => {
      const texts = A.map(above, (row) =>
        quote(
          A.join(
            A.filter(
              A.map(row.cells, (cell) => cell.text),
              Str.isNonEmpty
            ),
            " · "
          )
        )
      )
      return note({
        kind: "RowsAboveHeader",
        level: "Info",
        message: `${Rows(A.map(above, (row) => row.rowNumber))}, above the column names, ${above.length === 1 ? "was" : "were"} not read as data: ${listOf(texts)}.`,
        rows: A.map(above, (row) => row.rowNumber)
      })
    }),
    noteWhen(A.isReadonlyArrayNonEmpty(blankInside), () =>
      note({
        kind: "BlankRows",
        level: "Info",
        message: `Skipped ${plural(blankInside.length, "blank row", "blank rows")}: ${describeRows(blankInside)}.`,
        rows: blankInside
      })
    ),
    O.map(secondTable, (t) => {
      const range = A.map(
        A.filter(grid.rows, (row) => Num.between(row.rowNumber, { minimum: t.first, maximum: t.last })),
        (row) => row.rowNumber
      )
      return note({
        kind: "SecondTable",
        level: "Warning",
        message: `A second table starts at row ${t.first} (${t.names}). Rows ${t.first} to ${t.last} were not read; put that table on its own sheet to import it.`,
        rows: range
      })
    }),
    noteWhen(A.isReadonlyArrayNonEmpty(totals), () =>
      note({
        kind: "TotalRow",
        level: "Warning",
        message: `${Rows(totals)} ${totals.length === 1 ? "looks" : "look"} like a total. ${totals.length === 1 ? "It is" : "They are"} kept as ${totals.length === 1 ? "a row" : "rows"}: use ${totals.length === 1 ? "it" : "them"} to check the sums, not as items.`,
        rows: totals
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(short), () =>
      note({
        kind: "ShortRows",
        level: "Warning",
        message: `${Rows(short)} ${short.length === 1 ? "has" : "have"} fewer cells than there are column names (${width}); the missing cells are read as empty.`,
        rows: short
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(withExtra), () =>
      note({
        kind: "ExtraCells",
        level: "Warning",
        message: `${Rows(withExtra)} ${withExtra.length === 1 ? "has values" : "have values"} beyond the named columns, in ${listOf(extraColumns)}; they are not imported.`,
        rows: withExtra
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(spacedCells), () =>
      note({
        kind: "CellSpaces",
        level: "Info",
        message: `${Rows(spacedCells)} ${spacedCells.length === 1 ? "has" : "have"} values with spaces at the start or end; kept as found.`,
        rows: spacedCells
      })
    ),
    noteWhen(formulaCount > 0, () =>
      note({
        kind: "Formulas",
        level: "Info",
        message: `${plural(formulaCount, "cell holds a formula", "cells hold formulas")} (${formulaColumns.length === 1 ? "column" : "columns"} ${listOf(A.sort(formulaColumns, Order.String))}); the result saved in the file was read.`
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(noResult), () =>
      note({
        kind: "FormulaWithoutResult",
        level: "Warning",
        message: `${plural(noResult.length, "formula has", "formulas have")} no saved result (${listOf(noResult)}), so ${noResult.length === 1 ? "it reads" : "they read"} as empty. Open the file in Excel, save it, and choose it again.`
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(errors), () =>
      note({
        kind: "ErrorCells",
        level: "Warning",
        message: `${plural(errors.length, "cell holds", "cells hold")} a spreadsheet error: ${listOf(errors)}.`,
        rows: errorRows
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(dateColumns), () =>
      note({
        kind: "Dates",
        level: "Info",
        message: `Dates in ${dateColumns.length === 1 ? "column" : "columns"} ${listOf(dateColumns)} were read from the date stored in the file, not from how it is displayed${dateShown.pipe(
          O.toArray,
          A.map((example) => ` (${example})`),
          A.join("")
        )}, so day and month are not guessed.`
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(zeroCells), () =>
      note({
        kind: "LeadingZeros",
        level: "Warning",
        message: `${plural(zeroCells.length, "number is", "numbers are")} displayed with leading zeros: ${listOf(zeroCells)}. For codes such as SKUs, use the displayed text.`,
        rows: zeroRows
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(longCells), () =>
      note({
        kind: "LongNumbers",
        level: "Warning",
        message: `${plural(longCells.length, "number has", "numbers have")} more than 15 digits: ${listOf(longCells)}. Excel keeps only 15, so the last digits were lost before the file was saved. If ${longCells.length === 1 ? "it is a code" : "they are codes"}, format the column as Text in Excel and type ${longCells.length === 1 ? "it" : "them"} again.`,
        rows: longRows
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(hiddenRows), () =>
      note({
        kind: "HiddenRows",
        level: "Warning",
        message: `${Rows(hiddenRows)} ${hiddenRows.length === 1 ? "is" : "are"} hidden in Excel and ${hiddenRows.length === 1 ? "was" : "were"} read like any other row. Check ${hiddenRows.length === 1 ? "it belongs" : "they belong"} in the import.`,
        rows: hiddenRows
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(hiddenColumns), () =>
      note({
        kind: "HiddenColumns",
        level: "Warning",
        message: `${hiddenColumns.length === 1 ? "Column" : "Columns"} ${listOf(A.map(hiddenColumns, columnLetter))} ${hiddenColumns.length === 1 ? "is" : "are"} hidden in Excel and ${hiddenColumns.length === 1 ? "was" : "were"} read like any other column.`
      })
    ),
    noteWhen(A.isReadonlyArrayNonEmpty(grid.merges), () => {
      const ranges = A.map(grid.merges, (m) => {
        const from = `${columnLetter(m.firstColumn)}${m.firstRow}`
        const to = `${columnLetter(m.lastColumn)}${m.lastRow}`
        return m.lastRow > headerRow.rowNumber
          ? `${from}:${to} (only ${from} has the value; the other cells are empty in the file)`
          : `${from}:${to}`
      })
      const inData = A.some(grid.merges, (m) => m.lastRow > headerRow.rowNumber)
      return note({
        kind: "MergedCells",
        level: inData ? "Warning" : "Info",
        message: `Merged cells: ${listOf(ranges)}. Nothing was filled in.`,
        rows: A.dedupe(A.flatMap(grid.merges, (m) => A.range(m.firstRow, m.lastRow)))
      })
    })
  ])
  return { headerRowNumber: headerRow.rowNumber, columns, rows, notes } satisfies Layout
})

/**
 * A CSV read into a table. The adapter has decoded the bytes and split the items; this finds the header and
 * explains the rest. `notes` are the adapter's own (encoding, delimiter, stray quotes) and come first.
 *
 * @category converting
 */
export const describeCsv = Effect.fn("SheetLayout.describeCsv")(function* (input: {
  readonly fileName: string
  readonly delimiter: "," | ";" | "\t" | "|"
  readonly encoding: "utf-8" | "windows-1252"
  readonly grid: SheetGrid
  readonly notes: ReadonlyArray<Note>
}): Effect.fn.Return<SpreadsheetTable, FileProblem> {
  const layout = yield* layoutSheet({ fileName: input.fileName, sheetName: O.none(), grid: input.grid })
  return SpreadsheetTable.make({
    fileName: input.fileName,
    kind: "Csv",
    format: CsvFormat.make({ delimiter: input.delimiter, encoding: input.encoding }),
    headerRowNumber: layout.headerRowNumber,
    columns: layout.columns,
    rows: layout.rows,
    notes: [...input.notes, ...layout.notes]
  })
})

const filledCells = (grid: SheetGrid): number => A.reduce(grid.rows, 0, (n, row) => n + filledCount(row))

/**
 * What is known of one sheet before its cells are laid out: enough to list it and to choose among the sheets.
 *
 * @category models
 */
export interface SheetCount {
  readonly name: string
  readonly visibility: SheetSummary["visibility"]
  /** Rows with at least one non-empty cell. */
  readonly rowCount: number
  /** Non-empty cells: what "the sheet with the most data" is measured by. */
  readonly filledCells: number
}

/**
 * A workbook as the table of one of its sheets, from what is known of every sheet and the grid of the one that is
 * read. `sheet` is the person's choice; without it, or when it names no sheet, the sheet with the most data is read:
 * a visible one when any has data, otherwise a hidden one. Only the chosen
 * sheet's grid is asked for, so a reader need not hold the others. A refusal carries every sheet's summary, so another
 * can be chosen.
 *
 * @category converting
 */
export const describeSheets = Effect.fn("SheetLayout.describeSheets")(function* (input: {
  readonly fileName: string
  readonly sheets: ReadonlyArray<SheetCount>
  readonly sheet: O.Option<string>
  readonly notes: ReadonlyArray<Note>
  readonly grid: (
    index: number
  ) => Effect.Effect<{ readonly grid: SheetGrid; readonly notes: ReadonlyArray<Note> }, FileProblem>
}): Effect.fn.Return<SpreadsheetTable, RefusedFile> {
  // Each sheet with its place and its summary, so a choice among them carries all three.
  const entries = A.map(input.sheets, (sheet, index) => ({
    index,
    sheet,
    summary: SheetSummary.make({
      name: sheet.name,
      position: index + 1,
      visibility: sheet.visibility,
      rowCount: sheet.rowCount
    })
  }))
  type Entry = (typeof entries)[number]
  const summaries: Array<SheetSummary> = A.map(entries, (entry) => entry.summary)
  const refused = (problem: FileProblem) => RefusedFile.make({ problem, sheets: O.some(summaries) })
  const withData = A.filter(entries, (entry) => entry.sheet.filledCells > 0)
  const visibleWithData = A.filter(withData, (entry) => XlsxSheetState.is.visible(entry.sheet.visibility))
  // The first of the sheets holding the most cells.
  const largest = A.max(Order.mapInput(Order.Number, (entry: Entry) => entry.sheet.filledCells))
  const asked = O.flatMap(input.sheet, (name) => A.findFirst(entries, (entry) => entry.sheet.name === name))
  if (!A.isReadonlyArrayNonEmpty(withData)) {
    return yield* Effect.fail(
      refused(fileProblem.noValues({ fileName: input.fileName, sheet: O.none(), where: "on any sheet" }))
    )
  }
  const chosen = O.getOrElse(asked, () =>
    largest(A.isReadonlyArrayNonEmpty(visibleWithData) ? visibleWithData : withData)
  )
  const { index, sheet, summary } = chosen
  const others = A.filter(visibleWithData, (entry) => entry.index !== index)
  const othersText = listOf(
    A.map(others, (entry) => `"${entry.summary.name}" (${plural(entry.summary.rowCount, "row", "rows")})`)
  )
  const reason: SheetChoiceReason = O.isSome(asked)
    ? "ChosenByPerson"
    : A.isReadonlyArrayEmpty(visibleWithData)
      ? "OnlyHiddenSheetsHaveData"
      : visibleWithData.length === 1
        ? "OnlySheetWithData"
        : "MostData"
  const read = yield* Effect.mapError(input.grid(index), refused)
  const layout = yield* Effect.mapError(
    layoutSheet({ fileName: input.fileName, sheetName: O.some(sheet.name), grid: read.grid }),
    refused
  )
  const explanation = SheetChoiceReason.match(reason, {
    ChosenByPerson: () => "You chose this sheet.",
    OnlySheetWithData: () => "It is the only sheet with data.",
    OnlyHiddenSheetsHaveData: () => "Only hidden sheets have data; this one has the most.",
    MostData: () =>
      `It has the most data (${plural(summary.rowCount, "row", "rows")}, ${plural(layout.columns.length, "column", "columns")}). ${others.length === 1 ? "Another sheet also has" : "Other sheets also have"} data: ${othersText}.`
  })

  const hidden = A.filter(
    withData,
    (entry) => entry.index !== index && !XlsxSheetState.is.visible(entry.sheet.visibility)
  )
  const hiddenNotes = A.isReadonlyArrayNonEmpty(hidden)
    ? (() => {
        const names = A.map(hidden, ({ summary: s }) => {
          const how = XlsxSheetState.is.veryHidden(s.visibility) ? "hidden so that only a macro can show it" : "hidden"
          return `"${s.name}" (${how}, ${plural(s.rowCount, "row", "rows")})`
        })
        return [
          note({
            kind: "HiddenSheets",
            level: "Warning",
            message: `${hidden.length === 1 ? "A hidden sheet holds" : "Hidden sheets hold"} data that was not read: ${listOf(names)}. Choose ${hidden.length === 1 ? "it" : "one"} if it holds what you meant to import.`
          })
        ]
      })()
    : []
  return SpreadsheetTable.make({
    fileName: input.fileName,
    kind: "Xlsx",
    format: WorkbookFormat.fromSheets({
      sheets: summaries,
      chosen: SheetChoice.make({
        name: sheet.name,
        position: index + 1,
        sheetCount: input.sheets.length,
        reason,
        explanation
      })
    }),
    headerRowNumber: layout.headerRowNumber,
    columns: layout.columns,
    rows: layout.rows,
    notes: [...input.notes, ...read.notes, ...hiddenNotes, ...layout.notes]
  })
})

/**
 * A workbook read into a table from one sheet: the one the person chose, otherwise the visible sheet holding the
 * most data. Notes name hidden sheets that hold data, because they were not read.
 *
 * @category converting
 */
export const describeWorkbook = Effect.fn("SheetLayout.describeWorkbook")(function* (input: {
  readonly fileName: string
  readonly sheets: ReadonlyArray<WorkbookSheet>
  readonly sheet: O.Option<string>
  readonly notes: ReadonlyArray<Note>
}): Effect.fn.Return<SpreadsheetTable, RefusedFile> {
  return yield* describeSheets({
    fileName: input.fileName,
    sheets: A.map(input.sheets, (sheet) => ({
      name: sheet.name,
      visibility: sheet.visibility,
      rowCount: A.reduce(sheet.grid.rows, 0, (n, row) => (isBlank(row) ? n : n + 1)),
      filledCells: filledCells(sheet.grid)
    })),
    sheet: input.sheet,
    notes: input.notes,
    grid: (index) =>
      O.match(A.get(input.sheets, index), {
        onNone: () => Effect.die(Invariant.make({ message: "sheet index out of range" })),
        onSome: (sheet) => Effect.succeed({ grid: sheet.grid, notes: [] })
      })
  })
})
