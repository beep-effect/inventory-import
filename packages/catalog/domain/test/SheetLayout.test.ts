import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { GridRow, SheetGrid } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
import {
  columnLetter,
  dateText,
  describeRows,
  describeWorkbook,
  numberText
} from "@inventory/catalog-domain/Reading/SheetLayout.rules"
import { Cell } from "@inventory/catalog-domain/Reading/values/Cell.value"
import type { RefusedFile } from "@inventory/catalog-domain/Reading/values/RefusedFile.value"
import { WorkbookFormat } from "@inventory/catalog-domain/Reading/values/WorkbookFormat.value"
import type { SpreadsheetTable } from "@inventory/catalog-domain/values/SpreadsheetTable.value"

const t = (text: string): Cell => (Str.isEmpty(text) ? Cell.empty : Cell.make({ type: "Text", text }))
const n = (value: number): Cell => Cell.make({ type: "Number", text: numberText(value) })
/** A sheet of `rows`, with what `extra` says Excel knows besides: merges and hidden columns. */
const gridWith: {
  (extra: Partial<SheetGrid>): (rows: ReadonlyArray<ReadonlyArray<Cell>>) => SheetGrid
  (rows: ReadonlyArray<ReadonlyArray<Cell>>, extra: Partial<SheetGrid>): SheetGrid
} = dual(2, (rows: ReadonlyArray<ReadonlyArray<Cell>>, extra: Partial<SheetGrid>): SheetGrid => ({
  rows: A.map(rows, (cells, i): GridRow => ({ rowNumber: i + 1, cells, hidden: false })),
  merges: [],
  hiddenColumns: [],
  ...extra
}))
/** A sheet of `rows` and nothing else: no merges, no hidden column. */
const grid = (rows: ReadonlyArray<ReadonlyArray<Cell>>): SheetGrid => gridWith(rows, {})
interface SheetFixture {
  readonly name: string
  readonly visibility: "visible"
  readonly grid: SheetGrid
}

const sheet: {
  (name: string): (g: SheetGrid) => SheetFixture
  (g: SheetGrid, name: string): SheetFixture
} = dual(2, (g: SheetGrid, name: string): SheetFixture => ({
  name,
  visibility: "visible" as const,
  grid: g
}))
const items = grid([
  [t("SKU"), t("Qty")],
  [t("BRK-040"), n(12)],
  [t("FW-M8"), n(3)]
])

describe("numberText", () => {
  it("drops floating-point noise at Excel's 15 digits, never uses an exponent", () => {
    expect(numberText(0.1 + 0.2)).toBe("0.3")
    expect(numberText(12.5)).toBe("12.5")
    expect(numberText(450.00000000000006)).toBe("450")
    expect(numberText(1.005)).toBe("1.005")
    expect(numberText(123456789012345680)).toBe("123456789012346000")
    expect(numberText(0.0000001)).toBe("0.0000001")
    expect(numberText(-3)).toBe("-3")
    expect(numberText(-0)).toBe("0")
  })
})

describe("dateText", () => {
  it("is ISO 8601, with a time only when there is one", () => {
    expect(dateText({ day: 46085, y: 2026, m: 3, d: 4, H: 0, M: 0, S: 0 })).toBe("2026-03-04")
    expect(dateText({ day: 46085, y: 2026, m: 3, d: 4, H: 14, M: 30, S: 0 })).toBe("2026-03-04T14:30:00")
    expect(dateText({ day: 0, y: 1899, m: 12, d: 30, H: 7, M: 5, S: 9 })).toBe("07:05:09")
  })
})

describe("columnLetter and describeRows", () => {
  it("names columns and rows the way a person reads them", () => {
    expect(A.map([0, 25, 26, 27, 701, 702], columnLetter)).toEqual(["A", "Z", "AA", "AB", "ZZ", "AAA"])
    expect(describeRows([9])).toBe("row 9")
    expect(describeRows([9, 12])).toBe("rows 9 and 12")
    expect(describeRows([9, 12, 15, 20, 30])).toBe("rows 9, 12, 15 and 2 more")
  })
})

describe("describeWorkbook", () => {
  it.effect(
    "reads the first visible sheet on a tie and names the other sheet",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RefusedFile> {
      const table = yield* describeWorkbook({
        fileName: "tie.xlsx",
        sheets: [sheet(items, "First"), sheet(items, "Second")],
        sheet: O.none(),
        notes: []
      })
      assertTrue(WorkbookFormat.is(table.format))
      expect(table.format.chosen.name).toBe("First")
      expect(table.format.chosen.explanation).toBe(
        'It has the most data (3 rows, 2 columns). Another sheet also has data: "Second" (3 rows).'
      )
    })
  )

  it.effect(
    "skips an empty first sheet and says which sheet it read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RefusedFile> {
      const table = yield* describeWorkbook({
        fileName: "stock.xlsx",
        sheets: [sheet(grid([]), "Sheet1"), sheet(items, "Items")],
        sheet: O.none(),
        notes: []
      })
      assertTrue(WorkbookFormat.is(table.format), "expected a workbook")
      expect(table.format.chosen).toMatchObject({
        name: "Items",
        position: 2,
        sheetCount: 2,
        reason: "OnlySheetWithData",
        explanation: "It is the only sheet with data."
      })
    })
  )

  it.effect(
    "reads the largest hidden sheet when no visible sheet has data",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RefusedFile> {
      const smaller = grid([
        [t("SKU"), t("Qty")],
        [t("SMALL"), n(1)]
      ])
      const table = yield* describeWorkbook({
        fileName: "hidden.xlsx",
        sheets: [
          sheet(grid([]), "Visible"),
          { ...sheet(smaller, "Small"), visibility: "hidden" },
          { ...sheet(items, "Stock"), visibility: "hidden" }
        ],
        sheet: O.none(),
        notes: []
      })
      assertTrue(WorkbookFormat.is(table.format))
      expect(table.format.chosen).toEqual({
        name: "Stock",
        position: 3,
        sheetCount: 3,
        reason: "OnlyHiddenSheetsHaveData",
        explanation: "Only hidden sheets have data; this one has the most."
      })
      expect(A.map(table.rows, (row) => ({ rowNumber: row.rowNumber, cells: row.cells }))).toEqual([
        { rowNumber: 2, cells: [t("BRK-040"), n(12)] },
        { rowNumber: 3, cells: [t("FW-M8"), n(3)] }
      ])
      expect(A.filter(table.notes, (note) => note.kind === "HiddenSheets")).toMatchObject([
        {
          level: "Warning",
          message:
            'A hidden sheet holds data that was not read: "Small" (hidden, 2 rows). Choose it if it holds what you meant to import.'
        }
      ])
    })
  )

  it.effect.each([
    {
      labels: ["Total"],
      rows: [3],
      message: "Row 3 looks like a total. It is kept as a row: use it to check the sums, not as items."
    },
    {
      labels: ["Subtotal", "Grand total"],
      rows: [3, 4],
      message: "Rows 3 and 4 look like a total. They are kept as rows: use them to check the sums, not as items."
    }
  ])(
    "keeps the total rows and names them in one warning for $labels",
    Effect.fnUntraced(function* ({ labels, rows, message }): Effect.fn.Return<void, RefusedFile> {
      const totalRows = A.map(labels, (label) => [t(label), n(12)])
      const table = yield* describeWorkbook({
        fileName: "stock.xlsx",
        sheets: [sheet(grid([[t("SKU"), t("Qty")], [t("BRK-040"), n(12)], ...totalRows]), "Items")],
        sheet: O.none(),
        notes: []
      })
      expect(A.map(table.rows, (row) => row.cells)).toEqual([[t("BRK-040"), n(12)], ...totalRows])
      expect(A.filter(table.notes, (note) => note.kind === "TotalRow")).toMatchObject([
        { level: "Warning", rows, message }
      ])
    })
  )

  it.effect(
    "prefers a wide table over a longer one-column notes sheet",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RefusedFile> {
      const notes = grid(A.makeBy(5, (i) => [t(`Note ${i}`)]))
      const table = yield* describeWorkbook({
        fileName: "stock.xlsx",
        sheets: [sheet(notes, "Read me"), sheet(items, "Items")],
        sheet: O.none(),
        notes: []
      })
      assertTrue(WorkbookFormat.is(table.format), "expected a workbook")
      expect(table.format.chosen).toMatchObject({
        name: "Items",
        reason: "MostData",
        explanation: 'It has the most data (3 rows, 2 columns). Another sheet also has data: "Read me" (5 rows).'
      })
    })
  )

  it.effect(
    "flags a formula without a saved result, a hidden column and merged cells inside the data",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RefusedFile> {
      const g = gridWith(
        [
          [t("Group"), t("SKU"), t("Qty")],
          [t("Fasteners"), t("HB-M8-30"), Cell.make({ type: "Empty", text: "", formula: "=B2*2" })],
          [Cell.empty, t("FW-M8"), n(3)]
        ],
        { hiddenColumns: [1], merges: [{ firstRow: 2, lastRow: 3, firstColumn: 0, lastColumn: 0 }] }
      )
      const table = yield* describeWorkbook({
        fileName: "x.xlsx",
        sheets: [sheet(g, "S")],
        sheet: O.none(),
        notes: []
      })
      const kinds = A.map(table.notes, (note) => note.kind)
      expect(kinds).toEqual(["FormulaWithoutResult", "HiddenColumns", "MergedCells"])
      expect(table.notes[0]?.message).toBe(
        "1 formula has no saved result (C2), so it reads as empty. Open the file in Excel, save it, and choose it again."
      )
      expect(table.notes[2]).toMatchObject({ level: "Warning", rows: [2, 3] })
    })
  )

  it.effect.each([
    {
      name: "with no row of column names on the sheet it picked",
      picked: grid([[n(1), n(2), n(3)]]),
      kind: "NoHeaderRow",
      rows: 1
    },
    { name: "with no value on any sheet", picked: grid([]), kind: "Empty", rows: 0 }
  ])(
    "refuses a workbook $name and lists every sheet, so another can be chosen",
    Effect.fnUntraced(function* ({ picked, kind, rows }): Effect.fn.Return<void, SpreadsheetTable> {
      const small = grid(rows === 0 ? [] : [[t("SKU")]])
      const refused = yield* describeWorkbook({
        fileName: "stock.xlsx",
        sheets: [sheet(picked, "Numbers"), { name: "Items", visibility: "hidden", grid: small }],
        sheet: O.none(),
        notes: []
      }).pipe(Effect.flip)
      expect(refused.problem.kind).toBe(kind)
      expect(refused.sheets).toEqual(
        O.some([
          { name: "Numbers", position: 1, visibility: "visible", rowCount: rows },
          { name: "Items", position: 2, visibility: "hidden", rowCount: rows }
        ])
      )
    })
  )

  it.effect(
    "a one-column file still has a header",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RefusedFile> {
      const table = yield* describeWorkbook({
        fileName: "skus.xlsx",
        sheets: [sheet(grid([[t("SKU")], [t("BRK-040")], [t("FW-M8")]]), "S")],
        sheet: O.none(),
        notes: []
      })
      expect(table.headerRowNumber).toBe(1)
      expect(table.rows.length).toBe(2)
    })
  )
})

describe("the column a table starts in", () => {
  const heads = [Cell.empty, t("Name"), t("Unit")]
  const bolt = [Cell.empty, t("Bolt"), t("Each")]
  const nut = [Cell.empty, t("Nut"), t("Each")]
  const unnamed = "EmptyHeader"

  it.effect.each([
    {
      name: "the first with values in the rows, though its heading is blank",
      rows: [heads, [t("BLT-1"), t("Bolt"), t("Each")], [t("BLT-2"), t("Nut"), t("Each")]],
      merges: [],
      columns: ["A Column A", "B Name", "C Unit"],
      first: [t("BLT-1"), t("Bolt"), t("Each")],
      kinds: [unnamed]
    },
    {
      name: "the first with a label in the total row, which is then known for a total",
      rows: [heads, bolt, [t("Total"), Cell.empty, n(12)]],
      merges: [],
      columns: ["A Column A", "B Name", "C Unit"],
      first: [Cell.empty, t("Bolt"), t("Each")],
      kinds: [unnamed, "TotalRow"]
    },
    {
      name: "the first with the one value of a merged cell beside the rows",
      rows: [heads, [t("Fasteners"), t("Bolt"), t("Each")], nut],
      merges: [{ firstRow: 2, lastRow: 3, firstColumn: 0, lastColumn: 0 }],
      columns: ["A Column A", "B Name", "C Unit"],
      first: [t("Fasteners"), t("Bolt"), t("Each")],
      kinds: [unnamed, "MergedCells"]
    },
    {
      name: "the first heading, when the column before it is wholly empty",
      rows: [heads, bolt, nut],
      merges: [],
      columns: ["B Name", "C Unit"],
      first: [t("Bolt"), t("Each")],
      kinds: []
    },
    {
      name: "the first heading, under a merged title that starts further left",
      rows: [[t("Stock list")], heads, bolt],
      merges: [{ firstRow: 1, lastRow: 1, firstColumn: 0, lastColumn: 2 }],
      columns: ["B Name", "C Unit"],
      first: [t("Bolt"), t("Each")],
      kinds: ["RowsAboveHeader", "MergedCells"]
    },
    {
      name: "the first heading, above a second table that starts further left",
      rows: [heads, bolt, [], [t("Vendor"), t("City")], [t("Acme"), t("Austin")]],
      merges: [],
      columns: ["B Name", "C Unit"],
      first: [t("Bolt"), t("Each")],
      kinds: ["SecondTable"]
    }
  ])(
    "is $name",
    Effect.fnUntraced(function* ({ rows, merges, columns, first, kinds }): Effect.fn.Return<void, RefusedFile> {
      const table = yield* describeWorkbook({
        fileName: "stock.xlsx",
        sheets: [sheet(gridWith(rows, { merges }), "Items")],
        sheet: O.none(),
        notes: []
      })
      expect(A.map(table.columns, ({ letter, label }) => `${letter} ${label}`)).toEqual(columns)
      expect(O.map(A.head(table.rows), (row) => row.cells)).toEqual(O.some(first))
      expect(A.map(table.notes, (note) => note.kind)).toEqual(kinds)
    })
  )

  it.effect.each([
    {
      name: "one, in the middle",
      rows: [
        [t("SKU"), Cell.empty, t("Unit")],
        [t("A-1"), t("x"), t("Each")]
      ],
      message: 'Column B has no name in row 1; its cells are kept under "Column B".'
    },
    {
      name: "two, one of them on the left",
      rows: [
        [Cell.empty, t("SKU"), t("Name"), Cell.empty, t("Unit")],
        [n(1), t("A-1"), t("Bolt"), t("x"), t("Each")]
      ],
      message: 'Columns A and D have no name in row 1; their cells are kept under "Column A" and "Column D".'
    }
  ])(
    "says under which label each column without a name is kept: $name",
    Effect.fnUntraced(function* ({ rows, message }): Effect.fn.Return<void, RefusedFile> {
      const table = yield* describeWorkbook({
        fileName: "stock.xlsx",
        sheets: [sheet(grid(rows), "Items")],
        sheet: O.none(),
        notes: []
      })
      expect(A.map(table.notes, (note) => note.message)).toEqual([message])
    })
  )

  it.effect.each([
    { name: "in the unnamed column itself", total: [t("Total"), Cell.empty, Cell.empty, n(11)], rows: [3] },
    {
      name: "in the first named column, after a row number",
      total: [n(3), t("Subtotal"), Cell.empty, n(11)],
      rows: [3]
    },
    { name: "in neither: a later column", total: [n(3), t("Bolt"), t("Total"), n(11)], rows: [] }
  ])(
    "knows a total by its label beside an unnamed first column: $name",
    Effect.fnUntraced(function* ({ total, rows }): Effect.fn.Return<void, RefusedFile> {
      const heads = [Cell.empty, t("Item Name"), t("SKU"), t("Qty")]
      const table = yield* describeWorkbook({
        fileName: "stock.xlsx",
        sheets: [sheet(grid([heads, [n(1), t("Bolt"), t("A-1"), n(11)], total]), "Items")],
        sheet: O.none(),
        notes: []
      })
      const totals = A.filter(table.notes, (note) => note.kind === "TotalRow")
      expect(A.flatMap(totals, (note) => note.rows)).toEqual(rows)
    })
  )

  it.effect.each([
    {
      name: "one row",
      rows: [[t("BLT-1"), n(5), t("loose")]],
      message: "Row 2 has values beyond the named columns, in C; they are not imported."
    },
    {
      name: "two rows, the later one nearer the headings",
      rows: [
        [t("BLT-1"), n(5), Cell.empty, t("far")],
        [t("BLT-2"), n(5), t("near")]
      ],
      message: "Rows 2 and 3 have values beyond the named columns, in C and D; they are not imported."
    }
  ])(
    "says values past the last heading are not imported, by their letters: $name",
    Effect.fnUntraced(function* ({ rows, message }): Effect.fn.Return<void, RefusedFile> {
      const table = yield* describeWorkbook({
        fileName: "stock.xlsx",
        sheets: [sheet(grid([[t("SKU"), t("Qty")], ...rows]), "Items")],
        sheet: O.none(),
        notes: []
      })
      expect(A.map(table.notes, (note) => note.message)).toEqual([message])
    })
  )
})
