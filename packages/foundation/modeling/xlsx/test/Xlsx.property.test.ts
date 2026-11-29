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
import * as S from "effect/Schema"
import * as R from "effect/Record"
import * as SchemaIssue from "effect/SchemaIssue"
import { Xlsx } from "@beep/xlsx/Xlsx"
import type { XlsxParseError, XlsxStringifyError } from "@beep/xlsx/XlsxError"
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

import { $XlsxId } from "../src/internal/identity.ts"
import { sheet, workbook } from "./support/workbooks.ts"

const runs = { arbitrary: { runs: 150 } }
const workbooks = Arbitrary.schema(XlsxWorkbook)

describe("a workbook written and read back", () => {
  it.effect.prop(
    "is its canonical form",
    [workbooks],
    Effect.fnUntraced(function* ([workbook]: readonly [XlsxWorkbook]): Effect.fn.Return<
      void,
      XlsxParseError | XlsxStringifyError | S.SchemaError
    > {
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
    Effect.fnUntraced(function* ([workbook]: readonly [XlsxWorkbook]): Effect.fn.Return<
      void,
      XlsxParseError | XlsxStringifyError | S.SchemaError
    > {
      const stored = yield* Xlsx.stringify(workbook, XlsxWriteOptions.make({ compression: "store" }))
      const read = yield* Xlsx.parse(stored, XlsxReadOptions.default)
      expect(read.workbook).toEqual(XlsxWorkbook.canonical(workbook))
    }),
    { arbitrary: { runs: 50 } }
  )

  it.effect.prop(
    "does not move under a second pass",
    [workbooks],
    Effect.fnUntraced(function* ([workbook]: readonly [XlsxWorkbook]): Effect.fn.Return<
      void,
      XlsxParseError | XlsxStringifyError | S.SchemaError
    > {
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

  it.effect("writes the selected ZIP method in the local entry header", () =>
    Effect.gen(function* () {
      const tiny = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info: XlsxSheetInfo.make({ name: "S" }) })] })
      const stored = yield* Xlsx.stringify(tiny, XlsxWriteOptions.make({ compression: "store" }))
      const deflated = yield* Xlsx.stringify(tiny, XlsxWriteOptions.default)
      for (const [bytes, method] of [
        [stored, 0],
        [deflated, 8]
      ] as const) {
        const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
        expect(header.getUint32(0, true)).toBe(0x04034b50)
        expect(header.getUint16(8, true)).toBe(method)
      }
    })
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
    Effect.fnUntraced(function* ([workbook]: readonly [XlsxWorkbook]): Effect.fn.Return<
      void,
      XlsxParseError | XlsxStringifyError | S.SchemaError
    > {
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
      SKU: S.toType(XlsxText).annotateKey({ description: "The item code" }),
      Quantity: S.toType(XlsxNumber).annotateKey({ description: "The item quantity" }),
      Active: S.Union([XlsxBoolean, XlsxBlank]).pipe(
        S.toTaggedUnion("kind"),
        S.toType,
        S.annotateKey({ description: "Whether the item is active, if recorded" })
      ),
      Counted: S.toType(XlsxDate).annotateKey({ description: "The date the item was counted" })
    }).pipe($XlsxId.annoteSchema("TestItem", { description: "An inventory item under spreadsheet headings" }))
  ) {}

  it.effect("one sheet's rows under its first row's headings, through a row schema", () =>
    Effect.gen(function* () {
      const codec = Xlsx.bind(Xlsx.sheetFromBytes(Item, { sheet: "Items", header: "first" }, XlsxCodecOptions.default))
      const items = [
        Item.make({
          SKU: XlsxText.make({ text: "BRK-040" }),
          Quantity: XlsxNumber.make({ value: 120 }),
          Active: XlsxBoolean.make({ value: true }),
          Counted: XlsxDate.make({ serial: 46_085 })
        }),
        Item.make({
          SKU: XlsxText.make({ text: "HB-M8-30" }),
          Quantity: XlsxNumber.make({ value: 1500 }),
          Active: XlsxBlank.make({}),
          Counted: XlsxDate.make({ serial: 46_086.5 })
        })
      ]
      const bytes = yield* codec.encode(items)
      const back = yield* codec.decode(bytes)
      expect(back).toEqual(items)
      const read = yield* Xlsx.parse(bytes, XlsxReadOptions.default)
      expect(A.map(read.workbook.sheets, (sheet) => [sheet.info.name, sheet.rows.length])).toEqual([["Items", 3]])
    })
  )

  it.effect(
    "reads numeric and whitespace headings and distinguishes invalid, duplicate, empty and missing sheets",
    () =>
      Effect.gen(function* () {
        const codec = Xlsx.bind(Xlsx.recordsFromBytes({ sheet: "S", header: "first" }, XlsxCodecOptions.default))
        const build = (headingCells: string) =>
          workbook({
            sheets: [
              {
                name: "S",
                xml: sheet(`<row r="1">${headingCells}</row><row r="2"><c><v>24</v></c><c><v>25</v></c></row>`)
              }
            ]
          })
        const numericHeading = "<c><v>12</v></c>"
        const valid = yield* build(numericHeading + '<c t="inlineStr"><is><t xml:space="preserve"> </t></is></c>')
        const records = yield* codec.decode(valid)
        expect(records).toEqual([{ "12": XlsxNumber.make({ value: 24 }), " ": XlsxNumber.make({ value: 25 }) }])
        for (const [headings, message] of [
          ['<c t="inlineStr"><is><t></t></is></c>', 'the heading in column 1 of "S" is not text'],
          ['<c t="b"><v>1</v></c>', 'the heading in column 1 of "S" is not text'],
          [numericHeading + '<c t="inlineStr"><is><t>12</t></is></c>', "the heading 12 is used twice"]
        ] as const) {
          const bytes = yield* build(headings)
          const failure = yield* Effect.flip(codec.decode(bytes))
          expect(failure.message).toBe(message)
        }
        const empty = yield* workbook({ sheets: [{ name: "S", xml: sheet("") }] })
        const noRecords = yield* codec.decode(empty)
        expect(noRecords).toEqual([])
        const missing = yield* workbook({ sheets: [{ name: "Other", xml: sheet("") }] })
        const failure = yield* Effect.flip(codec.decode(missing))
        expect(failure.message).toBe("the workbook has no sheet S")
      })
  )

  it.effect("writes new headings from later records in encounter order and fills missing values with Blank", () =>
    Effect.gen(function* () {
      const codec = Xlsx.bind(Xlsx.recordsFromBytes({ sheet: "S", header: "first" }, XlsxCodecOptions.default))
      const first = XlsxText.make({ text: "first" })
      const second = XlsxText.make({ text: "second" })
      const blank = XlsxBlank.make({})
      const bytes = yield* codec.encode([
        { Zebra: first, Shared: first },
        { Shared: second, Apple: second }
      ])
      const read = yield* Xlsx.parse(bytes, XlsxReadOptions.default)
      const header = read.workbook.sheets[0].rows[0]
      assertDefined(header)
      expect(A.map(header.cells, (cell) => cell.value)).toEqual(
        A.map(["Zebra", "Shared", "Apple"], (text) => XlsxText.make({ text }))
      )
      const back = yield* codec.decode(bytes)
      expect(A.map(back, R.keys)).toEqual([
        ["Zebra", "Shared", "Apple"],
        ["Zebra", "Shared", "Apple"]
      ])
      expect(back).toEqual([
        { Zebra: first, Shared: first, Apple: blank },
        { Zebra: blank, Shared: second, Apple: second }
      ])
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
      const duplicate = yield* Effect.flip(
        XlsxWorkbook.makeEffect({
          sheets: [workbook.sheets[0], XlsxWorksheet.make({ info: XlsxSheetInfo.make({ name: "MIXED İ Σ" }) })]
        })
      )
      expect(SchemaIssue.makeFormatterDefault()(duplicate)).toContain("sheets with no name twice, whatever the case")
    })
  )
})
