/**
 * The round-trip laws, over workbooks the schema generates. They are about values, never bytes, and are stated up
 * to `XlsxWorkbook.canonical`, the form a file gives a workbook back in: writing then reading returns the canonical
 * workbook, and the canonical form does not move under a second pass.
 *
 * @packageDocumentation
 */
import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import { Xlsx } from "@beep/xlsx/Xlsx"
import type { XlsxRecord } from "@beep/xlsx/Xlsx"
import { XlsxAddress, XlsxRange } from "@beep/xlsx/XlsxAddress"
import {
  XlsxBlank,
  XlsxBoolean,
  XlsxCell,
  XlsxDate,
  XlsxError,
  XlsxNumber,
  XlsxNumberFormat,
  XlsxText,
  XlsxUnreadable
} from "@beep/xlsx/XlsxCell"
import { XlsxWriteOptions, XlsxReadOptions, XlsxCodecOptions } from "@beep/xlsx/XlsxOptions"
import { XlsxRow, XlsxSheetInfo, XlsxWorkbook, XlsxWorksheet, XlsxSheetNameKey } from "@beep/xlsx/XlsxWorkbook"

const runs = { arbitrary: { runs: 150 } }
const workbooks = Arbitrary.schema(XlsxWorkbook)

describe("a workbook written and read back", () => {
  it.effect.prop(
    "is its canonical form",
    [workbooks],
    ([workbook]) =>
      Effect.gen(function* () {
        const bytes = yield* Xlsx.stringify(workbook, XlsxWriteOptions.default)
        const read = yield* Xlsx.parse(bytes, XlsxReadOptions.default)
        expect(S.is(XlsxWorkbook)(read.workbook)).toBe(true)
        expect(read.workbook).toEqual(XlsxWorkbook.canonical(workbook))
      }),
    runs
  )

  it.effect.prop(
    "is the same stored or deflated",
    [workbooks],
    ([workbook]) =>
      Effect.gen(function* () {
        const stored = yield* Xlsx.stringify(workbook, XlsxWriteOptions.make({ compression: "store" }))
        const read = yield* Xlsx.parse(stored, XlsxReadOptions.default)
        expect(read.workbook).toEqual(XlsxWorkbook.canonical(workbook))
      }),
    { arbitrary: { runs: 50 } }
  )

  it.effect.prop(
    "does not move under a second pass",
    [workbooks],
    ([workbook]) =>
      Effect.gen(function* () {
        const once = yield* Effect.flatMap(Xlsx.stringify(workbook, XlsxWriteOptions.default), (bytes) =>
          Xlsx.parse(bytes, XlsxReadOptions.default)
        )
        const twice = yield* Effect.flatMap(Xlsx.stringify(once.workbook, XlsxWriteOptions.default), (bytes) =>
          Xlsx.parse(bytes, XlsxReadOptions.default)
        )
        expect(twice.workbook).toEqual(once.workbook)
        expect(XlsxWorkbook.canonical(once.workbook)).toEqual(once.workbook)
      }),
    { arbitrary: { runs: 50 } }
  )

  it.effect("keeps text XML cannot hold as it is, numbers to the last digit, and every kind of value", () =>
    Effect.gen(function* () {
      const texts = [
        "",
        "  two spaces each side  ",
        "line one\r\nline two\rline three\nline four\ttab",
        "_x0041_ is not an A, and _x005F_ is itself",
        "control \u0001\u001f and \ufffe\uffff",
        "lone \ud800 and \udc00 surrogates, paired \ud83d\ude00",
        "<tag attr=\"1\"> & 'quotes' ]]>",
        "#N/A"
      ]
      const numbers = [0, -0, 0.1 + 0.2, 1e21, -1.5e-7, 5e-324, Number.MAX_VALUE, 123_456_789_012_345_680]
      const format = XlsxNumberFormat.make({ id: 7, code: '"a ""quoted"" <code>"0.00\n' })
      const workbook = XlsxWorkbook.make({
        dateSystem: "1904",
        sheets: [
          XlsxWorksheet.make({
            info: XlsxSheetInfo.make({
              name: 'A sheet & <its> "name" that is longer than Excel allows',
              state: "veryHidden"
            }),
            rows: [
              XlsxRow.make({
                number: 3,
                cells: A.map(texts, (text, column) => XlsxCell.make({ column, value: XlsxText.make({ text }) }))
              }),
              XlsxRow.make({
                number: 1,
                hidden: true,
                cells: A.map(numbers, (value, column) =>
                  XlsxCell.make({ column: 20 - column, value: XlsxNumber.make({ value }), format })
                )
              }),
              XlsxRow.make({
                number: 2,
                cells: [
                  XlsxCell.make({
                    column: 0,
                    value: XlsxBoolean.make({ value: false }),
                    formula: O.some('IF(A1<2,"a&b",\n TRUE)')
                  }),
                  XlsxCell.make({ column: 1, value: XlsxError.make({ code: "#DIV/0!" }), formula: O.some("") }),
                  XlsxCell.make({ column: 2, value: XlsxBlank.make({}), formula: O.some(" 1+1 ") }),
                  XlsxCell.make({ column: 3, value: XlsxBlank.make({}) }),
                  XlsxCell.make({ column: 4, value: XlsxDate.make({ serial: 60.5 }) }),
                  XlsxCell.make({ column: 5, value: XlsxUnreadable.make({ raw: " not a number " }) }),
                  XlsxCell.make({ column: 6, value: XlsxText.make({ text: "with a formula" }), formula: O.some("A1") })
                ]
              }),
              XlsxRow.make({ number: 9, cells: [] })
            ],
            merges: [
              XlsxRange.make({
                first: XlsxAddress.make({ column: 3, row: 4 }),
                last: XlsxAddress.make({ column: 1, row: 2 })
              })
            ],
            hiddenColumns: [5, 2]
          }),
          XlsxWorksheet.make({ info: XlsxSheetInfo.make({ name: "empty" }) })
        ]
      })
      const bytes = yield* Xlsx.stringify(workbook, XlsxWriteOptions.default)
      const read = yield* Xlsx.parse(bytes, XlsxReadOptions.default)
      const canonical = XlsxWorkbook.canonical(workbook)
      expect(read.workbook).toEqual(canonical)
      const first = read.workbook.sheets[0]
      expect(A.map(first.rows, (row) => row.number)).toEqual([1, 2, 3, 9])
      const textRow = first.rows[2]
      const numberRow = first.rows[0]
      assertDefined(textRow)
      assertDefined(numberRow)
      expect(
        A.map(textRow.cells, (cell) => {
          const text = cell.value.kind === "Text"
          assertTrue(text)
          return cell.value.text
        })
      ).toEqual(texts)
      expect(
        A.map(numberRow.cells, (cell) => {
          const number = cell.value.kind === "Number"
          assertTrue(number)
          return cell.value.value
        })
      ).toEqual(A.reverse(numbers))
      expect(first.merges).toEqual([{ first: { column: 1, row: 2 }, last: { column: 3, row: 4 } }])
      expect(first.hiddenColumns).toEqual([2, 5])
      expect(A.map(read.warnings, (warning) => warning.finding.kind)).toEqual([
        "FormulaWithoutResult",
        "UnreadableCell",
        "FormatNotShown"
      ])
    })
  )

  it.prop("has a canonical form that canonical leaves alone", [workbooks], ([workbook]) => {
    const canonical = XlsxWorkbook.canonical(workbook)
    expect(S.is(XlsxWorkbook)(canonical)).toBe(true)
    expect(XlsxWorkbook.canonical(canonical)).toEqual(canonical)
  })
})

describe("the codecs", () => {
  it.effect.prop(
    "bytes to a workbook and back, as one Schema codec",
    [workbooks],
    ([workbook]) =>
      Effect.gen(function* () {
        const codec = Xlsx.bind(Xlsx.XlsxFromBytes)
        const bytes = yield* codec.encode(workbook)
        const back = yield* codec.decode(bytes)
        expect(back).toEqual(XlsxWorkbook.canonical(workbook))
      }),
    { arbitrary: { runs: 50 } }
  )

  it.effect("refuses bytes that are no workbook as a schema issue", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(S.decodeEffect(Xlsx.XlsxFromBytes)(new Uint8Array([1, 2, 3])))
      expect(error.message).toContain("not an .xlsx workbook")
    })
  )

  class Item extends S.Opaque<Item, { readonly brand: unique symbol }>()(
    S.Struct({
      SKU: S.toType(XlsxText),
      Quantity: S.toType(XlsxNumber),
      Active: S.toType(S.Union([XlsxBoolean, XlsxBlank])),
      Counted: S.toType(XlsxDate)
    })
  ) {}

  it.effect("one sheet's rows under its first row's headings, through a row schema", () =>
    Effect.gen(function* () {
      const codec = Xlsx.bind(Xlsx.sheetFromBytes(Item, { sheet: "Items", header: "first" }, XlsxCodecOptions.default))
      const items = [
        {
          SKU: XlsxText.make({ text: "BRK-040" }),
          Quantity: XlsxNumber.make({ value: 120 }),
          Active: XlsxBoolean.make({ value: true }),
          Counted: XlsxDate.make({ serial: 46_085 })
        },
        {
          SKU: XlsxText.make({ text: "HB-M8-30" }),
          Quantity: XlsxNumber.make({ value: 1500 }),
          Active: XlsxBlank.make({}),
          Counted: XlsxDate.make({ serial: 46_086.5 })
        }
      ]
      const bytes = yield* codec.encode(items)
      const back = yield* codec.decode(bytes)
      expect(back).toEqual(items)
      const read = yield* Xlsx.parse(bytes, XlsxReadOptions.default)
      expect(A.map(read.workbook.sheets, (sheet) => [sheet.info.name, sheet.rows.length])).toEqual([["Items", 3]])
    })
  )

  it.effect("records keep a heading that would be a property of every object as an own property", () =>
    Effect.gen(function* () {
      const codec = Xlsx.bind(Xlsx.recordsFromBytes({ sheet: "S", header: "first" }, XlsxCodecOptions.default))
      const record: XlsxRecord = { constructor: XlsxText.make({ text: "a" }), toString: XlsxNumber.make({ value: 1 }) }
      const bytes = yield* codec.encode([record])
      const back = yield* codec.decode(bytes)
      expect(back).toEqual([record])
    })
  )
})

describe("sheet comparison keys", () => {
  it.prop("generate only valid values", [Arbitrary.schema(XlsxSheetNameKey)], ([key]) => {
    expect(S.is(S.toType(XlsxSheetNameKey))(key)).toBe(true)
  })

  it.effect("compare case without changing the sheet name or its encoding", () =>
    Effect.gen(function* () {
      const name = "MiXeD İ Σ"
      const key = yield* S.decodeEffect(XlsxSheetNameKey)(name)
      expect(key).toBe("mixed i̇ σ")
      const workbook = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info: XlsxSheetInfo.make({ name }) })] })
      const sheet = XlsxWorkbook.sheet(workbook, "MIXED İ Σ")
      expect(sheet).toEqual(O.some(workbook.sheets[0]))
      const bytes = yield* Xlsx.stringify(workbook, XlsxWriteOptions.default)
      const read = yield* Xlsx.parse(bytes, XlsxReadOptions.default)
      expect(read.workbook.sheets[0].info.name).toBe(name)
      const duplicate = yield* XlsxWorkbook.makeEffect({
        sheets: [workbook.sheets[0], XlsxWorksheet.make({ info: XlsxSheetInfo.make({ name: "MIXED İ Σ" }) })]
      }).pipe(Effect.result)
      expect(Result.isFailure(duplicate)).toBe(true)
    })
  )
})
