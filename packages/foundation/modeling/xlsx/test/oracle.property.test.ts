/**
 * Against SheetJS, the reader this package replaced, and the only file here that imports it. A round-trip law run by
 * one reader and one writer proves only that the two agree with each other; this is the outside check. SheetJS reads
 * what the package writes, the package reads what SheetJS writes, and the text the package displays for a number or
 * a date is the text SheetJS displayed, except where the comments below say the old text was wrong.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { constUndefined, dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { CellObject, WorkSheet } from "xlsx/dist/xlsx.mini.min.js"
import { SSF, read, utils, write } from "xlsx/dist/xlsx.mini.min.js"

import * as Xlsx from "@beep/xlsx/Xlsx"
import {
  XlsxBoolean,
  XlsxCell,
  XlsxDate,
  XlsxError,
  XlsxErrorCode,
  XlsxNumber,
  XlsxNumberFormat,
  XlsxText,
  XlsxValue
} from "@beep/xlsx/XlsxCell"
import type { XlsxParseError, XlsxStringifyError } from "@beep/xlsx/XlsxError"
import { XlsxLimits, XlsxReadOptions, XlsxWriteOptions } from "@beep/xlsx/XlsxOptions"
import { XlsxDateSystem } from "@beep/xlsx/XlsxSerial"
import { XlsxRow, XlsxSheetInfo, XlsxSheetState, XlsxWorkbook, XlsxWorksheet } from "@beep/xlsx/XlsxWorkbook"

import { $I } from "../src/internal/identity.ts"

const runs = { arbitrary: { runs: 100 } }
// What SheetJS shows for a value under a format: nothing where SheetJS refuses the format.
const formatted: {
  (code: string, date1904: boolean): (value: number) => O.Option<string>
  (value: number, code: string, date1904: boolean): O.Option<string>
} = dual(3, (value: number, code: string, date1904: boolean): O.Option<string> =>
  O.flatMap(O.liftThrowable((): unknown => SSF.format(code, value, { date1904 }))(), S.decodeUnknownOption(S.String))
)

// Text a spreadsheet would hold: printable, since SheetJS does not keep every control character.
const Words = S.String.check(S.isPattern(/^[ -~]{0,40}$/))
const Decimal = S.Int.check(S.isBetween({ minimum: -99_999_999, maximum: 99_999_999 }))
const Value = S.Union([
  S.Struct({
    kind: S.tag("Text"),
    text: Words.annotateKey({ description: "Printable cell text kept by both workbook readers" })
  }).annotate({ description: "A text cell" }),
  S.Struct({
    kind: S.tag("Number"),
    hundredths: Decimal.annotateKey({ description: "The numeric value multiplied by 100" })
  }).annotate({ description: "A numeric cell" }),
  S.Struct({
    kind: S.tag("Boolean"),
    value: S.Boolean.annotateKey({ description: "The logical value in the cell" })
  }).annotate({ description: "A Boolean cell" }),
  S.Struct({
    kind: S.tag("Error"),
    code: XlsxErrorCode.annotateKey({ description: "Excel error literal mapped to the SheetJS error number" })
  }).annotate({ description: "An Excel error cell" }),
  S.Struct({
    kind: S.tag("Date"),
    day: S.Int.check(S.isBetween({ minimum: 1, maximum: 80_000 })).annotateKey({
      description: "Whole Excel date serial in the generated workbook's date system"
    })
  }).annotate({ description: "A date cell with a calendar number format" }),
  S.Struct({
    kind: S.tag("Formula"),
    hundredths: Decimal.annotateKey({ description: "Formula numerator and cached result multiplied by 100" })
  }).annotate({ description: "A formula cell with a cached numeric result" })
]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("OracleValue", { description: "A generated cell value shared by both workbook writers" })
)
const Table = S.Array(S.Array(Value).check(S.isMaxLength(8))).check(S.isMaxLength(12))
// Each name gets its place in the workbook after it, so no two are the same.
const SheetNames = S.NonEmptyArray(S.String.check(S.isPattern(/^[A-Za-z][A-Za-z0-9 ]{0,20}$/))).check(S.isMaxLength(3))
class Book extends S.Opaque<Book, { readonly brand: unique symbol }>()(
  S.Struct({
    dateSystem: XlsxDateSystem.pipe(S.annotateKey({ description: "The workbook's date system" })),
    names: SheetNames.pipe(S.annotateKey({ description: "The base names of the worksheets" })),
    state: XlsxSheetState.pipe(S.annotateKey({ description: "The visibility of sheets after the first" })),
    table: Table.pipe(S.annotateKey({ description: "The cell values written on each sheet" }))
  }).pipe($I.annotate("OracleBook", { description: "A workbook generated for comparison with SheetJS" }))
) {}

const named = (book: Book) => A.map(book.names, (name, index) => `${name}${index}`)

const markedTable: {
  (name: string): (book: Book) => A.NonEmptyArray<Book["table"][number]>
  (book: Book, name: string): A.NonEmptyArray<Book["table"][number]>
} = dual(2, (book: Book, name: string): A.NonEmptyArray<Book["table"][number]> =>
  A.append(book.table, [Value.cases.Text.make({ text: `Sheet ${name}` })])
)

const dateFormat = XlsxNumberFormat.make({ id: 164, code: "yyyy-mm-dd" })

/** A generated table as a workbook of this package. */
const ours = (book: Book): XlsxWorkbook =>
  XlsxWorkbook.canonical(
    XlsxWorkbook.make({
      dateSystem: book.dateSystem,
      sheets: A.map(named(book), (name, index) =>
        XlsxWorksheet.make({
          info: XlsxSheetInfo.make({ name, state: index === 0 ? "visible" : book.state }),
          rows: A.map(markedTable(book, name), (cells, r) =>
            XlsxRow.make({
              number: r * 2 + 1,
              cells: A.map(cells, (cell, index) => {
                const column = index * 2
                return Value.match(cell, {
                  Text: ({ text }) => XlsxCell.make({ column, value: XlsxText.make({ text }) }),
                  Number: ({ hundredths }) =>
                    XlsxCell.make({ column, value: XlsxNumber.make({ value: hundredths / 100 }) }),
                  Boolean: ({ value }) => XlsxCell.make({ column, value: XlsxBoolean.make({ value }) }),
                  Error: ({ code }) => XlsxCell.make({ column, value: XlsxError.make({ code }) }),
                  Date: ({ day }) =>
                    XlsxCell.make({ column, value: XlsxDate.make({ serial: day }), format: dateFormat }),
                  Formula: ({ hundredths }) =>
                    XlsxCell.make({
                      column,
                      value: XlsxNumber.make({ value: hundredths / 100 }),
                      formula: O.some(`${hundredths}/100`)
                    })
                })
              })
            })
          )
        })
      )
    })
  )

/** One of our cells as SheetJS would hold it: its type, its value, its formula and its format. */
const asSheetJs = (cell: XlsxWorkbook["sheets"][number]["rows"][number]["cells"][number]) => {
  const formula = cell.formula
  return XlsxValue.matchOrElse(
    cell.value,
    {
      Text: ({ text }) => (Str.isEmpty(text) ? O.none() : O.some(["s", text, formula, O.none()])),
      Number: ({ value }) =>
        O.some(["n", value, formula, O.liftPredicate(cell.format.code, (code) => code !== "General")]),
      Date: ({ serial }) => O.some(["n", serial, formula, O.some(cell.format.code)]),
      Boolean: ({ value }) => O.some(["b", value, formula, O.none()]),
      Error: ({ code }) => O.some(["e", code, formula, O.none()])
    },
    O.none
  )
}

const errorNumbers: { readonly [code in XlsxErrorCode]: number } = {
  "#NULL!": 0,
  "#DIV/0!": 7,
  "#VALUE!": 15,
  "#REF!": 23,
  "#NAME?": 29,
  "#NUM!": 36,
  "#N/A": 42,
  "#GETTING_DATA": 43
}

const errorCodes = R.mapEntries(errorNumbers, (number, code) => [String(number), code])

it("maps every Excel error to its SheetJS number and back", () => {
  for (const code of XlsxErrorCode.literals) {
    expect(errorCodes[String(errorNumbers[code])]).toBe(code)
  }
  expect(errorCodes["255"]).toBeUndefined()
})

/** One SheetJS cell in the same four parts. */
const fromSheetJs = (input: CellObject | undefined) =>
  O.flatMap(O.fromUndefinedOr(input), (cell) => {
    if (cell.t === "z" || (cell.t === "s" && P.isString(cell.v) && Str.isEmpty(cell.v))) return O.none()
    const format = O.liftPredicate(cell.z, (value): value is string => P.isString(value) && value !== "General")
    return O.some([
      cell.t,
      cell.t === "e" ? errorCodes[String(Number(cell.v))] : cell.v,
      O.fromUndefinedOr(cell.f),
      cell.t === "n" ? format : O.none()
    ])
  })

const workbookCells = (sheet: XlsxWorkbook["sheets"][number]) =>
  A.flatMap(sheet.rows, (row) =>
    A.filterMap(
      row.cells,
      Filter.fromPredicateOption((cell) =>
        O.map(asSheetJs(cell), (payload) => [row.number, cell.column, ...payload] as const)
      )
    )
  )

// SheetJS dense mode leaves holes at row and column offsets. Keep the offsets when removing the holes.
const sheetJsCells = (sheet: WorkSheet | undefined) =>
  O.fromUndefinedOr(sheet).pipe(
    O.flatMap((found) => O.fromUndefinedOr(found["!data"])),
    O.match({
      onNone: A.empty,
      onSome: (data) =>
        A.flatMap([...data], (row, index) =>
          O.match(O.fromNullishOr(row), {
            onNone: A.empty,
            onSome: (cells) =>
              A.filterMap([...cells], (cell, column) =>
                fromSheetJs(cell).pipe(
                  Result.fromOption(constUndefined),
                  Result.map((payload) => [index + 1, column, ...payload] as const)
                )
              )
          })
        )
    })
  )

const large = XlsxReadOptions.make({ limits: XlsxLimits.make({}) })

it.effect(
  "keeps sheet values distinct and preserves gaps in both directions",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxStringifyError | XlsxParseError> {
    const firstMarker = XlsxText.make({ text: "First sheet" })
    const marker = XlsxText.make({ text: "Second sheet" })
    const expected = [
      [1, 0, "s", firstMarker.text, O.none(), O.none()],
      [3, 2, "n", 7, O.some("3+4"), O.some("0.00")]
    ]
    const second = [[1, 0, "s", marker.text, O.none(), O.none()]]
    const theirs = utils.book_new()
    utils.book_append_sheet(
      theirs,
      utils.aoa_to_sheet([[firstMarker.text], [], [null, null, { t: "n", v: 7, f: "3+4", z: "0.00" }]], {
        dense: true
      }),
      "Gaps"
    )
    utils.book_append_sheet(theirs, utils.aoa_to_sheet([[marker.text]], { dense: true }), "Marker")
    const input = yield* S.decodeUnknownEffect(S.instanceOf(ArrayBuffer))(
      write(theirs, { type: "array", bookType: "xlsx" })
    )
    const ours = yield* Xlsx.parse(new Uint8Array(input), large)
    expect(A.map(ours.workbook.sheets, (sheet) => [sheet.info.name, workbookCells(sheet)])).toEqual([
      ["Gaps", expected],
      ["Marker", second]
    ])

    const output = yield* Xlsx.stringify(ours.workbook, XlsxWriteOptions.default)
    const back = read(output, { type: "array", dense: true, cellFormula: true, cellNF: true })
    expect(back.SheetNames).toEqual(["Gaps", "Marker"])
    expect(sheetJsCells(back.Sheets["Gaps"])).toEqual(expected)
    expect(sheetJsCells(back.Sheets["Marker"])).toEqual(second)
  })
)

describe("SheetJS reads what the package writes", () => {
  it.effect.prop(
    "to the same values, formulas, formats, sheet names and states",
    [Arbitrary.schema(Book)],
    Effect.fnUntraced(function* ([book]: readonly [Book]): Effect.fn.Return<
      void,
      XlsxParseError | XlsxStringifyError | S.SchemaError
    > {
      const workbook = ours(book)
      const bytes = yield* Xlsx.stringify(workbook, XlsxWriteOptions.default)
      const theirs = read(bytes, { type: "array", dense: true, cellFormula: true, cellNF: true, cellStyles: true })
      expect(theirs.SheetNames).toEqual(A.map(workbook.sheets, (sheet) => sheet.info.name))
      expect(theirs.Workbook?.WBProps?.date1904 === true).toBe(book.dateSystem === "Date1904")
      assertDefined(theirs.Workbook)
      assertDefined(theirs.Workbook.Sheets)
      expect(
        A.map(theirs.Workbook.Sheets, (sheet) => {
          assertDefined(sheet.Hidden)
          return sheet.Hidden
        })
      ).toEqual(
        A.map(workbook.sheets, (sheet) => (sheet.info.state === "visible" ? 0 : sheet.info.state === "hidden" ? 1 : 2))
      )
      for (const sheet of workbook.sheets) {
        expect(sheetJsCells(theirs.Sheets[sheet.info.name])).toEqual(workbookCells(sheet))
      }
    }),
    runs
  )
})

describe("the package reads what SheetJS writes", () => {
  it.effect.prop(
    "to the same values, formulas, formats, sheet names and states",
    [Arbitrary.schema(Book)],
    Effect.fnUntraced(function* ([book]: readonly [Book]): Effect.fn.Return<
      void,
      XlsxParseError | XlsxStringifyError | S.SchemaError
    > {
      const theirs = utils.book_new()
      for (const name of named(book)) {
        const rows = A.map(markedTable(book, name), (cells) =>
          A.map(cells, (cell) =>
            Value.match(cell, {
              Text: ({ text }): CellObject => ({ t: "s", v: text }),
              Number: ({ hundredths }): CellObject => ({ t: "n", v: hundredths / 100 }),
              Boolean: ({ value }): CellObject => ({ t: "b", v: value }),
              Error: ({ code }): CellObject => ({ t: "e", v: errorNumbers[code] }),
              Date: ({ day }): CellObject => ({ t: "n", v: day, z: "yyyy-mm-dd" }),
              Formula: ({ hundredths }): CellObject => ({ t: "n", v: hundredths / 100, f: `${hundredths}/100` })
            })
          )
        )
        utils.book_append_sheet(theirs, utils.aoa_to_sheet(rows, { dense: true }), name)
      }
      theirs.Workbook = {
        WBProps: { date1904: book.dateSystem === "Date1904" },
        Sheets: A.map(book.names, (_, index) => ({
          Hidden: index === 0 || book.state === "visible" ? 0 : book.state === "hidden" ? 1 : 2
        }))
      }
      const buffer = yield* S.decodeUnknownEffect(S.instanceOf(ArrayBuffer))(
        write(theirs, { type: "array", bookType: "xlsx", compression: true })
      )
      const bytes = new Uint8Array(buffer)
      const found = yield* Xlsx.parse(bytes, large)
      expect(S.is(XlsxWorkbook)(found.workbook)).toBe(true)
      expect(found.workbook.dateSystem).toBe(book.dateSystem)
      expect(A.map(found.workbook.sheets, (sheet) => [sheet.info.name, sheet.info.state])).toEqual(
        A.map(named(book), (name, index) => [name, index === 0 ? "visible" : book.state])
      )
      const again = read(bytes, { type: "array", dense: true, cellFormula: true, cellNF: true, cellStyles: true })
      for (const sheet of found.workbook.sheets) {
        expect(workbookCells(sheet)).toEqual(sheetJsCells(again.Sheets[sheet.info.name]))
        A.forEach(book.table, (cells, r) => {
          A.forEach(cells, (cell, column) => {
            if (cell.kind !== "Date") return
            const row = A.findFirst(sheet.rows, (row) => row.number === r + 1)
            const value = row.pipe(
              O.flatMap(({ cells }) => A.findFirst(cells, (cell) => cell.column === column)),
              O.map((cell) => cell.value)
            )
            expect(value).toEqual(O.some(XlsxDate.make({ serial: cell.day })))
          })
        })
      }
    }),
    runs
  )
})

const number: {
  (code: string): (value: number) => O.Option<string>
  (value: number, code: string): O.Option<string>
} = dual(2, (value: number, code: string): O.Option<string> =>
  XlsxCell.shown({ value: XlsxNumber.make({ value }), format: XlsxNumberFormat.make({ id: 164, code }) }, "Date1900")
)

describe("displayed text is what SheetJS displayed", () => {
  const Any = S.Finite.check(S.isBetween({ minimum: -1e15, maximum: 1e15 }))
  it.prop(
    "for the General format, on any number",
    [Arbitrary.schema(Any)],
    ([value]) => {
      expect(number(value, "General")).toEqual(formatted(value, "General", false))
    },
    { arbitrary: { runs: 2000 } }
  )

  it.each([2_147_483_647, -2_147_483_648, 10_000_000_001, -0.00001, 1.234567890123])(
    "matches the General display at a notation boundary for %s",
    (value) => expect(number(value, "General")).toEqual(formatted(value, "General", false))
  )

  it("preserves signs on rounded zero and refuses values beyond the fixed digit limit", () => {
    expect(number(-0.001, '"$"0.00')).toEqual(O.some("-$0.00"))
    expect(number(-0.1, "000")).toEqual(O.some("-000"))
    expect(number(1e21, "000")).toEqual(O.none())
    expect(number(1e19, "0%")).toEqual(O.none())
  })

  // Money-like numbers, where no rounding tie can occur. On a tie the old reader rounded some values down
  // (826.045 read "$826.04") where Excel, and this package, round half away from zero; and under some formats it
  // showed no minus sign for a negative number that rounds to zero. Those are left out as its mistakes.
  const Cents = S.Int.check(S.isBetween({ minimum: -9_999_999_999, maximum: 9_999_999_999 }))
  const codes = [
    "$#,##0.00",
    '"$"#,##0.00',
    '#,##0.00" kg"',
    "0.00",
    "#,##0.00",
    "0.00%",
    "[$€-407]#,##0.00",
    "$ #,##0.00",
    "#,##0.0000",
    "0.000"
  ]
  it.prop(
    "for plain number patterns, on numbers of two decimals",
    [Arbitrary.schema(Cents)],
    ([cents]) => {
      for (const code of codes)
        expect([code, number(cents / 100, code)]).toEqual([code, formatted(cents / 100, code, false)])
    },
    { arbitrary: { runs: 500 } }
  )

  const Whole = S.Int.check(S.isBetween({ minimum: 0, maximum: 9_999_999_999 }))
  it.prop(
    "for zero-padding and whole-number patterns, on whole numbers",
    [Arbitrary.schema(Whole)],
    ([value]) => {
      for (const code of ["00000", "000", "0", "#,##0", "0%"]) {
        expect([code, number(value, code)]).toEqual([code, formatted(value, code, false)])
      }
    },
    { arbitrary: { runs: 500 } }
  )

  // Whole seconds, so that no time rounds up to midnight: there the old reader showed PM for what it called
  // midnight, and lost the 1904 date system when the day moved on.
  const dates = [
    "yyyy-mm-dd",
    "m/d/yy",
    "m/d/yyyy",
    "dd/mm/yyyy",
    "d-mmm-yy",
    "d-mmm",
    "mmm-yy",
    "h:mm AM/PM",
    "h:mm:ss AM/PM",
    "h:mm",
    "h:mm:ss",
    "m/d/yy h:mm",
    "mm:ss",
    "yyyy-mm-dd hh:mm",
    "dddd, mmmm d, yyyy",
    'yyyy-mm-dd"T"hh:mm:ss',
    "[$-409]d-mmm-yyyy;@",
    "hh:mm A/P",
    "mmmmm yy",
    "ddd"
  ]
  it.prop(
    "for date and time formats, in both date systems",
    [
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: 99_999 }))),
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: 86_399 }))),
      Arbitrary.schema(XlsxDateSystem)
    ],
    ([day, seconds, system]) => {
      const serial = day + seconds / 86_400
      for (const code of dates) {
        const cell = { value: XlsxDate.make({ serial }), format: XlsxNumberFormat.make({ id: 164, code }) }
        expect([code, XlsxCell.shown(cell, system)]).toEqual([code, formatted(serial, code, system === "Date1904")])
      }
    },
    { arbitrary: { runs: 500 } }
  )

  it.each([
    ["*d0", false],
    ["*d0s", true],
    ["b3", false],
    ["[mS]", false],
    ["_m0", false],
    ["\\h0", false]
  ] as const)("classifies %s with the reader's fill, escape and calendar rules", (code, expected) => {
    expect(XlsxNumberFormat.isDate({ code })).toBe(expected)
  })

  it("and a format is a date format exactly when SheetJS said so", () => {
    const all = [
      ...codes,
      ...dates,
      "General",
      "@",
      '"day"0',
      "[Red]0",
      "\\d0",
      "0 \\m",
      "#,##0_);(#,##0)",
      "0.00E+00",
      "[h]:mm:ss",
      "mmss.0",
      "[mm]:ss",
      "AM",
      "a",
      "G",
      "Gen",
      "_d0",
      "# ?/?",
      "e",
      "b2yyyy",
      '0"yyyy"',
      '"open date text',
      '"month"dd',
      "[Red][hh]",
      "[hh",
      "0.00E-00",
      "0.00e-00",
      "General;0",
      "GENeraL;yy",
      "g",
      "a/P",
      "b1"
    ]
    for (const code of all) expect([code, XlsxNumberFormat.isDate({ code })]).toEqual([code, SSF.is_date(code)])
  })
})
