/**
 * What the reader makes of each kind of file, using `workbook` to assemble hand-written parts.
 * Every workbook read here is also held to its schema, which is what lets the reader build cells without walking
 * each one through `make`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Tracer from "effect/Tracer"

import * as Xlsx from "@beep/xlsx/Xlsx"
import { XlsxCell, XlsxDate, XlsxNumber, XlsxValue } from "@beep/xlsx/XlsxCell"
import type { XlsxParseError } from "@beep/xlsx/XlsxError"
import { XlsxFirstSheet, XlsxLimits, XlsxNamedSheets, XlsxReadOptions } from "@beep/xlsx/XlsxOptions"
import type { XlsxRead } from "@beep/xlsx/XlsxRead"
import { MAX_SERIAL, XlsxCalendar } from "@beep/xlsx/XlsxSerial"
import type { XlsxRow } from "@beep/xlsx/XlsxWorkbook"
import { XlsxDroppedPart, XlsxWorkbook, XlsxWorksheet } from "@beep/xlsx/XlsxWorkbook"

import { shifted } from "../src/internal/formula.ts"
import type { Part, RecipeInput } from "./support/workbooks.ts"
import {
  Recipe,
  SheetWrapper,
  archive,
  partsOf,
  sheet,
  sheetWith,
  strict,
  strings,
  styles,
  workbook
} from "./support/workbooks.ts"

const read: {
  (options: XlsxReadOptions): (bytes: Uint8Array) => Effect.Effect<XlsxRead, XlsxParseError>
  (bytes: Uint8Array, options: XlsxReadOptions): Effect.Effect<XlsxRead, XlsxParseError>
} = dual(2, (bytes: Uint8Array, options: XlsxReadOptions): Effect.Effect<XlsxRead, XlsxParseError> =>
  Xlsx.parse(bytes, options).pipe(
    Effect.tap((found) => Effect.sync(() => expect(S.is(XlsxWorkbook)(found.workbook)).toBe(true)))
  )
)

/** A hand-built workbook, built and read. */
const readOf: {
  (options: XlsxReadOptions): (recipe: RecipeInput) => Effect.Effect<XlsxRead, S.SchemaError | XlsxParseError>
  (recipe: RecipeInput, options: XlsxReadOptions): Effect.Effect<XlsxRead, S.SchemaError | XlsxParseError>
} = dual(2, (recipe: RecipeInput, options: XlsxReadOptions): Effect.Effect<XlsxRead, S.SchemaError | XlsxParseError> =>
  Effect.flatMap(workbook(recipe), (bytes) => read(bytes, options))
)

type Sheet = XlsxRead["workbook"]["sheets"][number]
const first = (found: XlsxRead): Sheet => found.workbook.sheets[0]

/** A sheet as rows of `column:what it holds`, for an expectation a person can read. */
const grid = (found: Pick<Sheet, "rows">) =>
  A.map(found.rows, (row) => [
    row.number,
    ...A.map(row.cells, (cell) => {
      const held = XlsxValue.match(cell.value, {
        Text: ({ text }) => `"${text}"`,
        Number: ({ value }) => String(value),
        Date: ({ serial }) => `date ${serial}`,
        Boolean: ({ value }) => String(value),
        Error: ({ code }) => code,
        Unreadable: ({ raw }) => `unreadable "${raw}"`,
        Blank: () => "blank"
      })
      return `${cell.column}:${held}${O.match(cell.formula, { onNone: () => "", onSome: (f) => ` =${f}` })}`
    })
  ])
const findings = (found: XlsxRead) => A.map(found.warnings, (warning) => warning.finding.kind)

describe("cells", () => {
  it.effect(
    "reads shared, inline and formula text, joins formatted runs and leaves phonetic ones out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const found = yield* readOf(
        {
          sheets: [
            {
              name: "Items",
              xml: sheet(
                '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>inline</t></is></c>' +
                  '<c r="C1" t="str"><f>A1&amp;"!"</f><v>shared!</v></c><c r="D1" t="s"><v>1</v></c>' +
                  '<c r="E1" t="inlineStr"><is><r><t>rich </t></r><rPh sb="0" eb="4"><t>phonetic</t></rPh><r><rPr><b/></rPr><t>inline</t></r></is></c>' +
                  '<c r="F1" t="s"><v>2</v></c></row>'
              )
            }
          ],
          sharedStrings: strings([
            "<t>shared</t>",
            '<r><t>Tokyo</t></r><r><rPr><b/></rPr><t xml:space="preserve"> bold</t></r><rPh sb="0" eb="2"><t>トウキョウ</t></rPh>',
            "<t>line_x000D_break and _x005F_x0041_</t>"
          ])
        },
        XlsxReadOptions.default
      )
      expect(grid(first(found))).toEqual([
        [
          1,
          '0:"shared"',
          '1:"inline"',
          '2:"shared!" =A1&"!"',
          '3:"Tokyo bold"',
          '4:"rich inline"',
          '5:"line\rbreak and _x0041_"'
        ]
      ])
    })
  )

  it.effect(
    "reads numbers, booleans, errors and dates by their format, in both date systems",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const rows =
        '<row r="1"><c r="A1"><v>12.5</v></c><c r="B1" t="n"><v>-3e2</v></c><c r="C1" t="b"><v>1</v></c>' +
        '<c r="D1" t="e"><v>#N/A</v></c><c r="E1" s="1"><v>46085</v></c><c r="F1" s="2"><v>0.75</v></c>' +
        '<c r="G1" s="1"><v>-1</v></c></row>'
      const recipe = {
        sheets: [{ name: "S", xml: sheet(rows) }],
        styles: styles(["yyyy-mm-dd", "h:mm"])
      }
      const found = yield* readOf(recipe, XlsxReadOptions.default)
      expect(grid(first(found))).toEqual([
        [1, "0:12.5", "1:-300", "2:true", "3:#N/A", "4:date 46085", "5:date 0.75", "6:-1"]
      ])
      const row = first(found).rows[0]
      assertDefined(row)
      const cells = row.cells
      expect(A.map(cells, (cell) => XlsxCell.shown(cell, found.workbook.dateSystem))).toEqual([
        O.some("12.5"),
        O.some("-300"),
        O.none(),
        O.none(),
        O.some("2026-03-04"),
        O.some("18:00"),
        O.none()
      ])
      const later = yield* readOf({ ...recipe, workbookPr: '<workbookPr date1904="1"/>' }, XlsxReadOptions.default)
      expect(later.workbook.dateSystem).toBe("Date1904")
      const laterRow = first(later).rows[0]
      assertDefined(laterRow)
      const date = laterRow.cells[4]
      assertDefined(date)
      expect(XlsxCell.shown(date, "Date1904")).toEqual(O.some("2030-03-05"))
    })
  )

  it.effect(
    "only enables the 1904 date system for its two exact XML tokens",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const cases = [
        ["", "Date1900", "2026-03-04"],
        ["<workbookPr/>", "Date1900", "2026-03-04"],
        ['<workbookPr date1904="0"/>', "Date1900", "2026-03-04"],
        ['<workbookPr date1904="false"/>', "Date1900", "2026-03-04"],
        ['<workbookPr date1904="True"/>', "Date1900", "2026-03-04"],
        ['<workbookPr date1904="1"/>', "Date1904", "2030-03-05"],
        ['<workbookPr date1904="true"/>', "Date1904", "2030-03-05"]
      ] as const
      for (const [workbookPr, system, shown] of cases) {
        const found = yield* readOf(
          {
            workbookPr,
            sheets: [{ name: "S", xml: sheet('<row r="1"><c s="1"><v>46085</v></c></row>') }],
            styles: styles(["yyyy-mm-dd"])
          },
          XlsxReadOptions.default
        )
        const cell = first(found).rows[0]?.cells[0]
        assertDefined(cell)
        expect(found.workbook.dateSystem).toBe(system)
        expect(XlsxCell.shown(cell, found.workbook.dateSystem)).toEqual(O.some(shown))
        expect(found.warnings).toEqual([])
      }
    })
  )

  it.effect(
    "keeps the worksheet number and boolean text grammar",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const rows =
        '<row r="1"><c r="A1"><v>  </v></c><c r="B1"><v> -0 </v></c><c r="C1"><v> +.5E+2 </v></c>' +
        '<c r="D1"><v>1e309</v></c><c r="E1"><v>0x10</v></c><c r="F1" t="b"><v> TrUe </v></c>' +
        '<c r="G1" t="b"><v>FaLsE</v></c><c r="H1" t="b"><v>0</v></c><c r="I1" t="b"><v>yes</v></c></row>'
      const found = yield* readOf({ sheets: [{ name: "S", xml: sheet(rows) }] }, XlsxReadOptions.default)
      expect(grid(first(found))).toEqual([
        [
          1,
          "1:0",
          "2:50",
          '3:unreadable "1e309"',
          '4:unreadable "0x10"',
          "5:true",
          "6:false",
          "7:false",
          '8:unreadable "yes"'
        ]
      ])
      expect(first(found).rows[0]?.cells[0]?.value).toEqual(XlsxNumber.make({ value: -0 }))
      expect(A.map(found.warnings, (warning) => warning.finding)).toMatchObject([
        { kind: "UnreadableCell", reason: "Number", address: { column: 3, row: 1 } },
        { kind: "UnreadableCell", reason: "Number", address: { column: 4, row: 1 } },
        { kind: "UnreadableCell", reason: "Boolean", address: { column: 8, row: 1 } }
      ])
    })
  )

  it.effect(
    "uses the workbook's style zero when the cell omits its style",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const found = yield* readOf(
        {
          styles: Str.replace('numFmtId="0"', 'numFmtId="14"')(styles([])),
          sheets: [{ name: "S", xml: sheet('<row r="1"><c r="A1"><v>46085</v></c></row>') }]
        },
        XlsxReadOptions.default
      )
      const cell = first(found).rows[0]?.cells[0]
      assertDefined(cell)
      expect(cell.value).toEqual(XlsxDate.make({ serial: 46_085 }))
      expect(cell.format).toEqual({ id: 14, code: "m/d/yy" })
      expect(XlsxCell.shown(cell, found.workbook.dateSystem)).toEqual(O.some("3/4/26"))
      expect(found.warnings).toEqual([])
    })
  )

  it.effect(
    "prefers explicit formats to built-ins and retains unresolved format IDs",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const formats = pipe(
        styles(["00000", ""]),
        Str.replaceAll('numFmtId="164"', 'numFmtId="14"'),
        Str.replaceAll('numFmtId="165"', 'numFmtId="2"'),
        Str.replace('<cellXfs count="3">', '<cellXfs count="4"><xf numFmtId="5"/>')
      )
      const found = yield* readOf(
        {
          styles: formats,
          sheets: [
            {
              name: "S",
              xml: sheet('<row r="1"><c s="0"><v>12</v></c><c s="2"><v>12</v></c><c s="3"><v>12</v></c></row>')
            }
          ]
        },
        XlsxReadOptions.default
      )
      const row = first(found).rows[0]
      assertDefined(row)
      expect(A.map(row.cells, ({ format }) => format)).toEqual([
        { id: 5, code: "General" },
        { id: 14, code: "00000" },
        { id: 2, code: "" }
      ])
      expect(A.map(row.cells, (cell) => XlsxCell.shown(cell, found.workbook.dateSystem))).toEqual([
        O.some("12"),
        O.some("00012"),
        O.some("12")
      ])
      expect(found.warnings).toEqual([])
    })
  )

  it.effect(
    "promotes only numbers within the serial range under a date format",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const rows = `<row r="1"><c s="1"><v>0</v></c><c s="1"><v>${MAX_SERIAL}</v></c><c s="1"><v>-1</v></c><c s="1"><v>${MAX_SERIAL + 0.001}</v></c></row>`
      const found = yield* readOf(
        { styles: styles(["yyyy"]), sheets: [{ name: "S", xml: sheet(rows) }] },
        XlsxReadOptions.default
      )
      expect(grid(first(found))).toEqual([[1, "0:date 0", `1:date ${MAX_SERIAL}`, "2:-1", `3:${MAX_SERIAL + 0.001}`]])
      expect(found.warnings).toEqual([])
    })
  )

  it.effect(
    "reports serial 60 of the 1900 system, the day that never was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const rows =
        '<row r="1"><c r="A1" s="1"><v>59</v></c><c r="B1" s="1"><v>60</v></c><c r="C1" s="1"><v>61</v></c></row>'
      const found = yield* readOf(
        { sheets: [{ name: "S", xml: sheet(rows) }], styles: styles(["yyyy-mm-dd"]) },
        XlsxReadOptions.default
      )
      const row = first(found).rows[0]
      assertDefined(row)
      const shown = A.map(row.cells, (cell) => XlsxCell.shown(cell, "Date1900"))
      expect(shown).toEqual(A.map(["1900-02-28", "1900-02-29", "1900-03-01"], O.some))
      expect(A.map(found.warnings, (warning) => warning.finding)).toMatchObject([
        { kind: "FictitiousLeapDay", sheet: "S", address: { column: 1, row: 1 } }
      ])
    })
  )

  it.effect(
    "gives each cell that shares a formula its own text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const rows =
        '<row r="2"><c r="C2"><f t="shared" ref="C2:C4" si="0">A2*$B$1+B2</f><v>1</v></c></row>' +
        '<row r="3"><c r="C3"><f t="shared" si="0"/><v>2</v></c></row>' +
        '<row r="4"><c r="C4"><f t="shared" si="0"/><v>3</v></c><c r="D4"><f t="shared" si="0"/><v>4</v></c></row>'
      const found = yield* readOf({ sheets: [{ name: "S", xml: sheet(rows) }] }, XlsxReadOptions.default)
      expect(grid(first(found))).toEqual([
        [2, "2:1 =A2*$B$1+B2"],
        [3, "2:2 =A3*$B$1+B3"],
        [4, "2:3 =A4*$B$1+B4", "3:4 =B4*$B$1+C4"]
      ])
    })
  )

  it.effect(
    "moves in-range shared references past an unmoved edge reference",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const xml = sheet(
        '<row r="1"><c r="B1"><f t="shared" ref="B1:C1" si="0">XFD1+A1</f><v>1</v></c>' +
          '<c r="C1"><f t="shared" si="0"/><v>2</v></c></row>'
      )
      const found = yield* readOf({ sheets: [{ name: "S", xml }] }, XlsxReadOptions.default)
      expect(grid(first(found))).toEqual([[1, "1:1 =XFD1+A1", "2:2 =XFD1+B1"]])
    })
  )

  it("shifts references to both corners and retains references that would cross either edge", () => {
    expect(shifted({ formula: "B2+A1", columns: -1, rows: -1 })).toBe("A1+A1")
    expect(shifted({ formula: "XFC1048575+XFD1048576", columns: 1, rows: 1 })).toBe("XFD1048576+XFD1048576")
    expect(shifted({ formula: "A2+B1", columns: -1, rows: -1 })).toBe("A2+B1")
    expect(shifted({ formula: "XFD1048575+XFC1048576", columns: 1, rows: 1 })).toBe("XFD1048575+XFC1048576")
  })

  it.effect(
    "keeps only formula text accepted by the cell schema",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead | XlsxParseError> {
      const exact = Str.repeat(8192)("X")
      const long = `${exact}X`
      const rows = `<row r="1"><c r="A1"><f>${exact}</f></c><c r="B1"><f>${long}</f></c><c r="C1"><f/></c></row>`
      const found = yield* readOf({ sheets: [{ name: "S", xml: sheet(rows) }] }, XlsxReadOptions.default)
      const row = first(found).rows[0]
      assertDefined(row)
      expect(A.map(row.cells, (cell) => cell.formula)).toEqual([O.some(exact), O.some(""), O.some("")])
      expect(findings(found)).toEqual(["FormulaWithoutResult", "FormulaWithoutResult", "FormulaWithoutResult"])

      const over = Str.repeat(32_769)("X")
      const bytes = yield* workbook({ sheets: [{ name: "S", xml: sheet(`<row><c><f>${over}</f></c></row>`) }] })
      const failure = yield* Effect.flip(Xlsx.parse(bytes, XlsxReadOptions.default))
      expect(failure.fatal.finding).toMatchObject({
        kind: "LimitExceeded",
        limit: "CellChars",
        path: "xl/worksheets/sheet1.xml"
      })
    })
  )

  it.effect(
    "keeps a formula with no saved result as blank and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const found = yield* readOf(
        {
          sheets: [{ name: "S", xml: sheet('<row r="1"><c r="A1"><f>NOW()</f></c><c r="B1" s="0"/></row>') }]
        },
        XlsxReadOptions.default
      )
      expect(grid(first(found))).toEqual([[1, "0:blank =NOW()"]])
      expect(findings(found)).toEqual(["FormulaWithoutResult"])
    })
  )

  it.effect(
    "reads the rest of a sheet round a cell the file gets wrong, and names the cell",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const rows =
        '<row r="1"><c r="A1" t="s"><v>7</v></c><c r="B1"><v>twelve</v></c><c r="C1" t="b"><v>maybe</v></c>' +
        '<c r="D1" t="e"><v>#OOPS</v></c><c r="E1" t="d"><v>not a date</v></c><c r="F1" s="9"><v>1</v></c><c r="G1"><v>2</v></c>' +
        '<c r="H1" t="unknown"><v>3</v></c><c r="I1" t="constructor"><v>4</v></c></row>'
      const found = yield* readOf(
        { sheets: [{ name: "S", xml: sheet(rows) }], sharedStrings: strings(["<t>a</t>"]) },
        XlsxReadOptions.default
      )
      expect(grid(first(found))).toEqual([
        [
          1,
          '0:unreadable "7"',
          '1:unreadable "twelve"',
          '2:unreadable "maybe"',
          '3:unreadable "#OOPS"',
          '4:unreadable "not a date"',
          "5:1",
          "6:2",
          "7:3",
          "8:4"
        ]
      ])
      expect(A.map(found.warnings, (warning) => warning.finding)).toMatchObject([
        { kind: "UnreadableCell", reason: "SharedString", address: { column: 0, row: 1 } },
        { kind: "UnreadableCell", reason: "Number" },
        { kind: "UnreadableCell", reason: "Boolean" },
        { kind: "UnreadableCell", reason: "ErrorCode" },
        { kind: "UnreadableCell", reason: "Date" },
        { kind: "UnknownStyle", style: 9, address: { column: 5, row: 1 } }
      ])
    })
  )

  it.effect(
    "counts the cells whose format it does not render",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const rows =
        '<row r="1"><c r="A1" s="1"><v>0.5</v></c><c r="B1" s="1"><v>0.25</v></c><c r="C1" s="2"><v>1.5</v></c><c r="D1" s="1" t="inlineStr"><is><t>x</t></is></c></row>'
      const found = yield* readOf(
        { sheets: [{ name: "S", xml: sheet(rows) }], styles: styles(["# ?/?", "[h]:mm:ss"]) },
        XlsxReadOptions.default
      )
      expect(A.map(found.warnings, (warning) => warning.finding)).toMatchObject([
        { kind: "FormatNotShown", code: "# ?/?", cells: 2 },
        { kind: "FormatNotShown", code: "[h]:mm:ss", cells: 1 }
      ])
    })
  )
})

describe("layout", () => {
  it.effect(
    "places rows and cells that say nothing of where they are after the one before",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const rows =
        '<row><c><v>1</v></c><c><v>2</v></c></row><row r="5"><c r="C5"><v>3</v></c><c><v>4</v></c></row><row><c><v>5</v></c></row>'
      const found = yield* readOf({ sheets: [{ name: "S", xml: sheet(rows) }] }, XlsxReadOptions.default)
      expect(grid(first(found))).toEqual([
        [1, "0:1", "1:2"],
        [5, "2:3", "3:4"],
        [6, "0:5"]
      ])
    })
  )

  it.effect(
    "reads absolute cell columns and reports malformed or out-of-range references",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const xml = sheet(
        '<row r="1"><c r="$AA$00"><v>1</v></c><c r="XFD1"><v>2</v></c></row>' +
          '<row r="2"><c r="XFE2"><v>3</v></c><c r="B$"><v>4</v></c><c r="C2?"><v>5</v></c></row>'
      )
      const found = yield* readOf({ sheets: [{ name: "S", xml }] }, XlsxReadOptions.default)
      expect(grid(first(found))).toEqual([
        [1, "26:1", "16383:2"],
        [2, "0:3", "1:4", "2:5"]
      ])
      expect(A.map(found.warnings, (warning) => warning.finding)).toEqual([
        { kind: "BadAddress", sheet: "S", row: 2, raw: "XFE2" },
        { kind: "BadAddress", sheet: "S", row: 2, raw: "B$" },
        { kind: "BadAddress", sheet: "S", row: 2, raw: "C2?" }
      ])
    })
  )

  it.effect(
    "places invalid explicit references after the previous one and keeps the first repeated cell",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const xml = sheet(
        '<row r="2"><c r="A2"><v>1</v></c></row>' +
          '<row r="bad-row"><c r="B3"><v>2</v></c><c r="bad-cell"><v>3</v></c><c r="C3"><v>9</v></c></row>'
      )
      const found = yield* readOf({ sheets: [{ name: "S", xml }] }, XlsxReadOptions.default)
      expect(grid(first(found))).toEqual([
        [2, "0:1"],
        [3, "1:2", "2:3"]
      ])
      expect(A.map(found.warnings, (warning) => warning.finding)).toEqual([
        { kind: "BadAddress", sheet: "S", row: 3, raw: "bad-row" },
        { kind: "BadAddress", sheet: "S", row: 3, raw: "bad-cell" },
        { kind: "BadAddress", sheet: "S", row: 3, raw: "C3" }
      ])
    })
  )

  it.effect(
    "bounds written empty text, unreadable cells and formula-only blanks without counting them as data",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const xml = sheet(
        '<row r="1"><c r="B1" t="inlineStr"><is><t></t></is></c></row>' +
          '<row r="2"><c r="A2"><v>unreadable</v></c><c r="C2"><v>7</v></c></row>' +
          '<row r="4"><c r="D4"><f>1+1</f></c></row>'
      )
      const found = yield* readOf(
        {
          sheets: [
            { name: "Mixed", xml },
            { name: "Empty", xml: sheet("") }
          ]
        },
        XlsxReadOptions.default
      )
      const mixed = first(found)
      const empty = found.workbook.sheets[1]
      assertDefined(empty)
      expect(XlsxWorksheet.extent(mixed)).toEqual(
        O.some({
          first: { column: 2, row: 2 },
          last: { column: 2, row: 2 }
        })
      )
      expect(XlsxWorksheet.written(mixed)).toEqual(
        O.some({
          first: { column: 0, row: 1 },
          last: { column: 3, row: 4 }
        })
      )
      expect(XlsxWorksheet.extent(empty)).toEqual(O.none())
      expect(XlsxWorksheet.written(empty)).toEqual(O.none())
    })
  )

  it.effect(
    "puts rows and cells written out of order in their place, and says a row came late",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const rows =
        '<row r="3"><c r="B3"><v>2</v></c><c r="A3"><v>1</v></c></row><row r="1"><c r="A1"><v>0</v></c></row><row r="3"><c r="A3"><v>9</v></c></row>'
      const bytes = yield* workbook({ sheets: [{ name: "S", xml: sheet(rows) }] })
      const streamed = yield* Stream.runCollect(Xlsx.rows(bytes, "s", XlsxReadOptions.default))
      expect(grid({ rows: streamed })).toEqual([
        [3, "0:1", "1:2"],
        [1, "0:0"],
        [3, "0:9"]
      ])
      const found = yield* read(bytes, XlsxReadOptions.default)
      expect(grid(first(found))).toEqual([
        [1, "0:0"],
        [3, "0:1", "1:2"]
      ])
      expect(findings(found)).toEqual(["RowOutOfOrder", "RowOutOfOrder"])
      expect(Xlsx.parseResult(bytes, XlsxReadOptions.default)).toEqual(Result.succeed(found))
    })
  )

  it.effect(
    "reads merged ranges, hidden rows and columns, and the extent a sheet declares",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const xml = sheetWith({
        rows: '<row r="1" hidden="1"><c r="A1"><v>1</v></c></row><row r="2"><c r="D2"><v>2</v></c></row>',
        before:
          '<dimension ref="A1:D2"/><cols><col min="3" max="4" hidden="1"/><col min="2" max="3" hidden="1"/><col min="5" max="5"/></cols>',
        after: '<mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells>'
      })
      const bytes = yield* workbook({
        workbookPr: '<workbookPr date1904="1"/>',
        sheets: [
          { name: "S", xml },
          { name: "Second", xml: sheet("") }
        ]
      })
      const whole = yield* read(bytes, XlsxReadOptions.default)
      const found = first(whole)
      expect(A.map(found.rows, (row) => row.hidden)).toEqual([true, false])
      const streamed = yield* Stream.runCollect(Xlsx.rows(bytes, "S", XlsxReadOptions.default))
      expect(A.map(streamed, (row) => [row.number, row.hidden])).toEqual([
        [1, true],
        [2, false]
      ])
      expect(found.hiddenColumns).toEqual([2, 3, 1])
      expect(found.merges).toEqual([{ first: { column: 0, row: 1 }, last: { column: 1, row: 1 } }])
      expect(found.info.declared).toEqual(
        O.some({
          first: { column: 0, row: 1 },
          last: { column: 3, row: 2 }
        })
      )
      const layout = yield* Xlsx.sheetLayout(bytes, "s", XlsxReadOptions.default)
      expect([layout.rows, layout.merges, layout.hiddenColumns]).toEqual([[], found.merges, [2, 3, 1]])
      const outline = yield* Xlsx.outline(bytes, XlsxReadOptions.default)
      expect(outline.dateSystem).toBe("Date1904")
      expect(A.map(outline.sheets, (entry) => entry.count.info.name)).toEqual(["S", "Second"])
      expect(outline.sheets[0]).toMatchObject({
        merges: [{ first: { column: 0, row: 1 }, last: { column: 1, row: 1 } }],
        hiddenColumns: [2, 3, 1]
      })
    })
  )

  it.effect(
    "does not trust a declared extent, and says when it misses the cells",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const xml = sheetWith({
        rows: '<row r="1"><c r="A1"><v>1</v></c></row><row r="40"><c r="H40"><v>2</v></c></row>',
        before: '<dimension ref="A1:B2"/>'
      })
      const found = yield* readOf({ sheets: [{ name: "S", xml }] }, XlsxReadOptions.default)
      expect(grid(first(found))).toEqual([
        [1, "0:1"],
        [40, "7:2"]
      ])
      expect(A.map(found.warnings, (warning) => warning.finding)).toMatchObject([
        { kind: "DeclaredExtentWrong", found: O.some({ first: { column: 0, row: 1 }, last: { column: 7, row: 40 } }) }
      ])
    })
  )
})

describe("the file's own form", () => {
  it.effect(
    "reads the same whether the shared text comes before the sheets or after them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const recipe = {
        sheets: [
          { name: "S", xml: sheet('<row r="1"><c r="A1" t="s"><v>1</v></c><c r="B1" t="s"><v>0</v></c></row>') }
        ],
        sharedStrings: strings(["<t>zero</t>", "<t>one</t>"])
      }
      const after = yield* readOf(recipe, XlsxReadOptions.default)
      const before = yield* readOf({ ...recipe, stringsFirst: true }, XlsxReadOptions.default)
      expect(grid(first(after))).toEqual([[1, '0:"one"', '1:"zero"']])
      expect(before.workbook).toEqual(after.workbook)
    })
  )

  it.effect(
    "reads prefixed element names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const xml =
        '<?xml version="1.0"?><x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
        '<x:sheetData><x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t>prefixed</x:t></x:is></x:c><x:c r="B1"><x:v>2</x:v></x:c></x:row></x:sheetData></x:worksheet>'
      const found = yield* readOf({ sheets: [{ name: "S", xml }] }, XlsxReadOptions.default)
      expect(grid(first(found))).toEqual([[1, '0:"prefixed"', "1:2"]])
    })
  )

  it.effect(
    "follows absolute and relative targets outside the conventional worksheet folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const parts = yield* partsOf({
        sheets: [{ name: "Items", xml: sheet('<row r="1"><c r="A1"><v>37</v></c></row>') }]
      })
      const targets: ReadonlyArray<readonly [target: string, path: string]> = [
        ["/xl/custom/items.xml", "xl/custom/items.xml"],
        ["../custom/./items.xml", "custom/items.xml"]
      ]
      for (const [target, partPath] of targets) {
        const bytes = yield* archive(
          A.map(parts, ([path, text]): Part => {
            if (path === "xl/worksheets/sheet1.xml") return [partPath, text]
            if (path !== "xl/_rels/workbook.xml.rels") return [path, text]
            assertTrue(P.isString(text))
            return [path, Str.replace('Target="worksheets/sheet1.xml"', `Target="${target}"`)(text)]
          })
        )
        const rows = yield* Stream.runCollect(Xlsx.rows(bytes, "items", XlsxReadOptions.default))
        expect(grid({ rows })).toEqual([[1, "0:37"]])
      }
    })
  )

  it.effect(
    "opens the workbook linked from the archive root",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const parts = yield* partsOf({
        sheets: [{ name: "Conventional", xml: sheet('<row r="1"><c><v>11</v></c></row>') }]
      })
      const linked = yield* partsOf({
        sheets: [{ name: "Linked", xml: sheet('<row r="1"><c><v>37</v></c></row>') }]
      })
      const bytes = yield* archive([
        ...A.map(parts, ([path, text]): Part => {
          if (path !== "_rels/.rels") return [path, text]
          assertTrue(P.isString(text))
          return [path, Str.replace('Target="xl/workbook.xml"', 'Target="relocated/book.xml"')(text)]
        }),
        ...A.filterMap(
          linked,
          Filter.fromPredicateOption(([path, text]): O.Option<Part> => {
            if (path === "xl/workbook.xml") return O.some(["relocated/book.xml", text])
            if (path === "xl/_rels/workbook.xml.rels") return O.some(["relocated/_rels/book.xml.rels", text])
            if (path === "xl/worksheets/sheet1.xml") return O.some(["relocated/worksheets/sheet1.xml", text])
            return O.none()
          })
        )
      ])
      const outline = yield* Xlsx.outline(bytes, XlsxReadOptions.default)
      expect(A.map(outline.sheets, (entry) => entry.count.info.name)).toEqual(["Linked"])
      const rows = yield* Stream.runCollect(Xlsx.rows(bytes, "Linked", XlsxReadOptions.default))
      expect(grid({ rows })).toEqual([[1, "0:37"]])
    })
  )

  it.effect(
    "keeps the full validated sheet name on reader warnings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead | XlsxParseError> {
      const name = `${Str.repeat(253)("x")}😀`
      const xml = sheet('<row r="1"><c><v>unreadable</v></c></row>')
      const found = yield* readOf({ sheets: [{ name, xml }] }, XlsxReadOptions.default)
      expect(found.warnings).toMatchObject([{ finding: { kind: "UnreadableCell", sheet: name } }])
      const bytes = yield* workbook({ sheets: [{ name: `${name}x`, xml }] })
      const invalid = yield* Effect.flip(read(bytes, XlsxReadOptions.default))
      expect(invalid.fatal.finding).toMatchObject({ kind: "DamagedXml", reason: "a sheet's name cannot be read" })
    })
  )

  it.effect(
    "skips a chart sheet before the first worksheet",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const parts = yield* partsOf({
        sheets: [
          { name: "Chart", xml: "<chartsheet/>" },
          { name: "Items", xml: sheet('<row r="1"><c r="A1"><v>37</v></c></row>') }
        ]
      })
      const bytes = yield* archive(
        A.map(parts, ([path, text]): Part => {
          if (path === "xl/worksheets/sheet1.xml") return ["xl/chartsheets/sheet1.xml", text]
          if (path !== "xl/_rels/workbook.xml.rels") return [path, text]
          assertTrue(P.isString(text))
          return [
            path,
            Str.replace(
              '/worksheet" Target="worksheets/sheet1.xml"',
              '/chartsheet" Target="chartsheets/sheet1.xml"'
            )(text)
          ]
        })
      )
      const outline = yield* Xlsx.outline(bytes, XlsxReadOptions.default)
      expect(A.map(outline.sheets, (entry) => entry.count.info.name)).toEqual(["Items"])
      const found = yield* read(bytes, XlsxReadOptions.make({ sheets: XlsxFirstSheet.make({}) }))
      expect(grid(first(found))).toEqual([[1, "0:37"]])
    })
  )

  it.effect(
    "prefers an exact relationship attribute and reports a missing relationship",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead | XlsxParseError> {
      const parts = yield* partsOf({
        sheets: [{ name: "S", xml: sheet('<row r="1"><c r="A1"><v>37</v></c></row>') }],
        styles: "<styleSheet/>"
      })
      const withId = (attributes: string) =>
        archive(
          A.map(parts, ([path, text]): Part => {
            if (path !== "xl/workbook.xml") return [path, text]
            assertTrue(P.isString(text))
            return [path, Str.replace('r:id="rId1"', attributes)(text)]
          })
        )
      const exact = yield* withId('r:id="missing" id="rId1"')
      const found = yield* read(exact, XlsxReadOptions.default)
      expect(found.workbook.dateSystem).toBe("Date1900")
      expect(grid(first(found))).toEqual([[1, "0:37"]])
      expect(found.warnings).toEqual([])
      const missing = yield* withId("")
      const error = yield* Effect.flip(Xlsx.parse(missing, XlsxReadOptions.default))
      expect(error.fatal.finding).toMatchObject({
        kind: "DamagedXml",
        path: "xl/workbook.xml",
        reason: "a sheet names a relationship the workbook lacks"
      })
      const result = Xlsx.parseResult(missing, XlsxReadOptions.default)
      expect(Result.mapError(result, (failed) => failed.message)).toEqual(Result.fail(error.message))
    })
  )

  it.effect(
    "reads a Strict workbook, with its dates written out",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const rows =
        '<row r="1"><c r="A1" t="d" s="1"><v>2026-03-04</v></c><c r="B1" t="d"><v>2026-03-04T14:30:00Z</v></c></row>'
      const found = yield* readOf(
        {
          namespace: strict,
          sheets: [{ name: "S", xml: sheetWith({ rows, ns: strict }) }],
          styles: styles(["yyyy-mm-dd"])
        },
        XlsxReadOptions.default
      )
      const row = first(found).rows[0]
      assertDefined(row)
      const cells = row.cells
      expect(A.map(cells, (cell) => [cell.value, cell.format.code])).toMatchObject([
        [{ kind: "Date", serial: 46_085 }, "yyyy-mm-dd"],
        [{ kind: "Date" }, "m/d/yy"]
      ])
      const date = cells[1]
      assertDefined(date)
      const timed = date.value
      assertTrue(timed.kind === "Date")
      expect(XlsxCalendar.fromSerial(timed.serial, "Date1900")).toMatchObject({ hour: 14, minute: 30, second: 0 })
      expect(XlsxCell.shown(date, "Date1900")).toEqual(O.some("3/4/26"))
    })
  )

  it.effect(
    "rejects a well-shaped ISO date that rolls outside its month",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const rows = '<row r="1"><c r="A1" t="d"><v>2026-02-30</v></c><c r="B1" t="d"><v>2026-02-28</v></c></row>'
      const found = yield* readOf({ sheets: [{ name: "S", xml: sheet(rows) }] }, XlsxReadOptions.default)
      const cells = first(found).rows[0]?.cells
      assertDefined(cells)
      const [invalid, valid] = cells
      assertDefined(invalid)
      assertDefined(valid)
      expect(invalid.value).toMatchObject({ kind: "Unreadable", raw: "2026-02-30" })
      expect(XlsxCell.shown(valid, found.workbook.dateSystem)).toEqual(O.some("2/28/26"))
      expect(A.map(found.warnings, (warning) => warning.finding)).toMatchObject([
        { kind: "UnreadableCell", reason: "Date", address: { column: 0, row: 1 } }
      ])
    })
  )

  it.effect(
    "reports extra style content while retaining number formats",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const recipe = {
        sheets: [{ name: "S", xml: sheet('<row r="1"><c s="1"><v>12.5</v></c></row>') }],
        styles: styles(["0.00"])
      }
      const plain = yield* readOf(recipe, XlsxReadOptions.default)
      const extra = yield* readOf(
        {
          ...recipe,
          styles: Str.replace('<fonts count="1"><font/>', '<fonts count="2"><font/><font/>')(recipe.styles)
        },
        XlsxReadOptions.default
      )
      expect(first(plain).rows[0]?.cells[0]?.format).toMatchObject({ id: 164, code: "0.00" })
      expect(extra.workbook.sheets).toEqual(plain.workbook.sheets)
      expect(plain.workbook.dropped).toEqual([])
      expect(extra.workbook.dropped).toEqual([XlsxDroppedPart.make({ path: "xl/styles.xml", kind: "Styles" })])

      const parts = yield* partsOf(recipe)
      const relocated = yield* archive(
        A.map(parts, ([path, text]): Part => {
          if (path === "xl/styles.xml") return ["xl/custom/styles.data", text]
          if (path !== "xl/_rels/workbook.xml.rels") return [path, text]
          assertTrue(P.isString(text))
          return [path, Str.replace('Target="styles.xml"', 'Target="custom/styles.data"')(text)]
        })
      )
      const secondPass = yield* read(relocated, XlsxReadOptions.default)
      expect(secondPass).toEqual(plain)
    })
  )

  it.effect(
    "names the parts it read past, and the sheets it was not asked for stay named",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const cell = (n: number) => sheet(`<row r="1"><c r="A1"><v>${n}</v></c></row>`)
      const bytes = yield* workbook({
        sheets: [
          { name: "One", xml: cell(1) },
          { name: "Two", xml: cell(2), state: "hidden" },
          { name: "Three", xml: cell(3), state: "veryHidden" }
        ],
        extra: [
          ["xl/theme/theme1.xml", "<a/>"],
          ["docProps/app.xml", "<a/>"],
          ["xl/vbaProject.bin", "x"],
          ["xl/comments1.xml", "<a/>"]
        ]
      })
      expect(Xlsx.container(bytes)).toBe("MacroWorkbook")
      const all = yield* read(bytes, XlsxReadOptions.default)
      expect(A.map(all.workbook.dropped, (part) => part.kind)).toEqual(["Theme", "Properties", "Macros", "Comments"])
      expect(A.map(all.workbook.sheets, (s) => [s.info.name, s.info.state, grid(s)])).toEqual([
        ["One", "visible", [[1, "0:1"]]],
        ["Two", "hidden", [[1, "0:2"]]],
        ["Three", "veryHidden", [[1, "0:3"]]]
      ])
      const named = yield* read(bytes, XlsxReadOptions.make({ sheets: XlsxNamedSheets.make({ names: ["three"] }) }))
      expect(A.map(named.workbook.sheets, (s) => s.rows.length)).toEqual([0, 0, 1])
      const one = yield* read(bytes, XlsxReadOptions.make({ sheets: XlsxFirstSheet.make({}) }))
      expect(A.map(one.workbook.sheets, (s) => s.rows.length)).toEqual([1, 0, 0])
      expect(A.map(XlsxWorkbook.visible(all.workbook), (s) => s.info.name)).toEqual(["One"])
    })
  )
})

describe("one sheet at a time", () => {
  const rows = A.join(
    A.map(
      A.range(1, 300),
      (n) =>
        `<row r="${n}"><c r="A${n}"><v>${n}</v></c>${n % 3 === 0 ? `<c r="B${n}" t="inlineStr"><is><t></t></is></c>` : ""}</row>`
    ),
    ""
  )
  const recipe = {
    sheets: [
      { name: "Empty", xml: sheet("") },
      { name: "Data", xml: sheet(`${rows}<row r="400"/>`) }
    ]
  }

  it.effect(
    "counts every sheet without keeping it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const bytes = yield* workbook({
        sheets: [
          { name: "Empty", xml: sheet("") },
          {
            name: "Data",
            xml: sheet(
              '<row r="1"><c><v>1</v></c><c><v>2</v></c></row>' +
                '<row r="2"><c t="inlineStr"><is><t></t></is></c></row>' +
                '<row r="3"><c><v>unreadable</v></c></row>' +
                '<row r="4"><c><f>1+1</f></c></row>' +
                '<row r="5"><c><v>3</v></c></row><row r="6"/>' +
                '<row r="7"><c><v>0</v></c></row>' +
                '<row r="8"><c t="b"><v>0</v></c></row>' +
                '<row r="9"><c t="inlineStr"><is><t xml:space="preserve"> </t></is></c></row><row r="40"/>'
            )
          }
        ]
      })
      const outline = yield* Xlsx.outline(bytes, XlsxReadOptions.default)
      const counts = A.map(outline.sheets, (entry) => entry.count)
      expect(A.map(counts, (c) => [c.info.name, c.rows, c.rowsWithValues, c.cellsWithValues, c.lastRow])).toEqual([
        ["Empty", 0, 0, 0, O.none()],
        ["Data", 10, 5, 6, O.some(9)]
      ])
      const full = yield* read(bytes, XlsxReadOptions.default)
      expect(A.map(full.workbook.sheets, XlsxWorksheet.count)).toEqual(counts)
    })
  )

  it.effect(
    "streams one sheet's rows, the same rows a whole read gives",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError | XlsxRow[]> {
      const bytes = yield* workbook(recipe)
      const spans: Array<Tracer.Span> = []
      const tracer = Tracer.make({
        span: (options) => {
          const span = Tracer.nativeTracer.span(options)
          spans.push(span)
          return span
        }
      })
      const streamed = yield* Stream.runCollect(Xlsx.rows(bytes, "data", XlsxReadOptions.default)).pipe(
        Effect.withTracer(tracer)
      )
      const span = A.findFirst(spans, (span) => span.name === "Xlsx.rows")
      assertTrue(O.isSome(span))
      expect(span.value.status).toHaveProperty("endTime")
      expect(span.value.attributes.size).toBe(0)
      const whole = yield* read(bytes, XlsxReadOptions.default)
      const data = whole.workbook.sheets[1]
      assertDefined(data)
      expect(streamed).toEqual(data.rows)
      const missing = yield* Xlsx.rows(bytes, "Nope", XlsxReadOptions.default).pipe(Stream.runCollect, Effect.flip)
      expect(missing.fatal.finding).toMatchObject({ kind: "MissingPart" })
    })
  )
  it.effect(
    "yields the first row before failing with the worksheet rows cap",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void | S.SchemaError> {
      const bytes = yield* workbook({
        sheets: [{ name: "S", xml: sheet('<row r="1"><c><v>1</v></c></row><row r="2"><c><v>2</v></c></row>') }]
      })
      const options = XlsxReadOptions.make({ limits: XlsxLimits.make({ maxRows: 1 }) })
      const results = yield* Xlsx.rows(bytes, "S", options).pipe(Stream.result, Stream.runCollect)
      const [seen, failures] = A.separate(results)
      const [failure] = failures
      assertDefined(failure)
      expect(A.map(seen, (row) => row.number)).toEqual([1])
      expect(A.map(results, Result.isSuccess)).toEqual([true, false])
      expect(failure.fatal.finding).toMatchObject({
        kind: "LimitExceeded",
        limit: "Rows",
        path: "xl/worksheets/sheet1.xml"
      })
    })
  )
})

describe("what a file is", () => {
  const bytesOf: {
    (text: string, wide: boolean): (head: ReadonlyArray<number>) => Uint8Array
    (head: ReadonlyArray<number>, text: string, wide: boolean): Uint8Array
  } = dual(3, (head: ReadonlyArray<number>, text: string, wide: boolean): Uint8Array => {
    const letters = new TextEncoder().encode(text)
    const body = A.flatMap(A.fromIterable(letters), (unit) => (wide ? [unit, 0] : [unit]))
    return new Uint8Array([...head, ...body])
  })
  const zip = [0x50, 0x4b, 0x03, 0x04]
  const ole = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]

  it("is told from the first bytes and the names inside", () => {
    expect([
      Xlsx.container(bytesOf(zip, "....xl/workbook.xml", false)),
      Xlsx.container(bytesOf(zip, "xl/workbook.bin", false)),
      Xlsx.container(bytesOf(zip, "mimetypeapplication/vnd.oasis.opendocument.spreadsheet", false)),
      Xlsx.container(bytesOf(zip, "word/document.xml", false)),
      Xlsx.container(bytesOf(zip, "readme.txt", false)),
      Xlsx.container(bytesOf(ole, "EncryptedPackage", true)),
      Xlsx.container(bytesOf(ole, "Workbook", true)),
      Xlsx.container(bytesOf(ole, "PowerPoint Document", true)),
      Xlsx.container(bytesOf([0x53, 0x4b, 0x55], ",Name", false))
    ]).toEqual([
      "Workbook",
      "BinaryWorkbook",
      "OpenDocument",
      "Word",
      "OtherZip",
      "Encrypted",
      "LegacyXls",
      "OtherOle",
      "NotAnArchive"
    ])
  })

  it.effect(
    "stops at a file that is not a workbook, a workbook with no sheet, and a part that is not there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const kindOf = (bytes: Uint8Array) =>
        Xlsx.parse(bytes, XlsxReadOptions.default).pipe(
          Effect.flip,
          Effect.map((error) => error.fatal.finding)
        )
      const builtKindOf = (recipe: RecipeInput) => Effect.flatMap(workbook(recipe), kindOf)
      const old = yield* kindOf(bytesOf(ole, "Workbook", true))
      expect(old).toMatchObject({ kind: "NotAWorkbook", container: "LegacyXls" })
      const empty = yield* builtKindOf({ sheets: [] })
      expect(empty).toMatchObject({ kind: "NoSheets" })
      const parts = yield* partsOf({ sheets: [{ name: "S", xml: sheet("") }] })
      const without = yield* archive(A.filter(parts, ([path]) => path !== "xl/worksheets/sheet1.xml"))
      const missing = yield* kindOf(without)
      expect(missing).toMatchObject({ kind: "MissingPart", path: "xl/worksheets/sheet1.xml" })
      const twice = yield* builtKindOf({
        sheets: [
          { name: "S", xml: sheet("") },
          { name: "s", xml: sheet("") }
        ]
      })
      expect(twice).toMatchObject({ kind: "DamagedXml", path: "xl/workbook.xml" })
    })
  )
})

// The fixture boundary has the same arbitrary contract as the workbook models it feeds.
it.prop("Recipe generates only valid values", [Arbitrary.schema(Recipe)], ([value]) => {
  expect(S.is(Recipe)(value)).toBe(true)
})

it.prop("SheetWrapper generates only valid values", [Arbitrary.schema(SheetWrapper)], ([value]) => {
  expect(S.is(SheetWrapper)(value)).toBe(true)
})

it.effect(
  "fixture construction and decoding agree on omitted sheet state and optional XML parts",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const sheets = [{ name: "S", xml: sheet("") }]
    const decoded = yield* S.decodeEffect(Recipe)({ sheets })
    expect(Recipe.makeOption({ sheets })).toEqual(O.some(decoded))
    expect([decoded.sharedStrings, decoded.styles, A.map(decoded.sheets, (entry) => entry.state)]).toEqual([
      O.none(),
      O.none(),
      [O.none()]
    ])
  })
)
