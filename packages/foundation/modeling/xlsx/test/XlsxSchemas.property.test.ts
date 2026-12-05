/**
 * Every exported schema generates only values it accepts (schema-first rule SF-7), and the behaviour beside the
 * schemas holds on values read off the fixtures.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import {
  MAX_COLUMN,
  XlsxAddress,
  XlsxAddressFromReference,
  XlsxColumn,
  XlsxColumnFromLetters,
  XlsxRange,
  XlsxRangeFromReference,
  XlsxRowNumber,
  columnFromLetters,
  columnLetters
} from "@beep/xlsx/XlsxAddress"
import {
  XlsxCell,
  XlsxDate,
  XlsxErrorCode,
  XlsxFormatKind,
  XlsxNumber,
  XlsxNumberFormat,
  XlsxText,
  XlsxValue
} from "@beep/xlsx/XlsxCell"
import {
  XlsxBlank,
  XlsxBoolean,
  XlsxDateFormat,
  XlsxError,
  XlsxFixedFormat,
  XlsxGeneralFormat,
  XlsxOtherFormat,
  XlsxUnreadable,
  XlsxZeroPaddedFormat
} from "@beep/xlsx/XlsxCell"
import { XlsxDiagnostic } from "@beep/xlsx/XlsxDiagnostic"
import {
  BadAddress,
  DamagedArchive,
  DamagedXml,
  DeclaredExtentWrong,
  DuplicatePart,
  FictitiousLeapDay,
  FormatNotShown,
  FormulaWithoutResult,
  LimitExceeded,
  MissingPart,
  NoSheets,
  NotAWorkbook,
  RowOutOfOrder,
  UnknownStyle,
  UnreadableCell,
  XlsxArchiveDamage,
  XlsxFatal,
  XlsxFatalFinding,
  XlsxLimit,
  XlsxUnreadableReason,
  XlsxWarning,
  XlsxWarningFinding
} from "@beep/xlsx/XlsxDiagnostic"
import { XlsxParseError, XlsxStringifyError } from "@beep/xlsx/XlsxError"
import {
  XlsxCodecOptions,
  XlsxLimits,
  XlsxReadOptions,
  XlsxSheetChoice,
  XlsxWriteOptions
} from "@beep/xlsx/XlsxOptions"
import { XlsxAllSheets, XlsxCompression, XlsxFirstSheet, XlsxNamedSheets } from "@beep/xlsx/XlsxOptions"
import { XlsxContainer, XlsxOutline, XlsxRead, XlsxSheetOutline } from "@beep/xlsx/XlsxRead"
import { MAX_SERIAL, XlsxCalendar, XlsxDateSystem, XlsxSerial } from "@beep/xlsx/XlsxSerial"
import {
  XlsxDroppedPart,
  XlsxExcelSheetName,
  XlsxRow,
  XlsxSheetCount,
  XlsxSheetInfo,
  XlsxSheetName,
  XlsxSheetState,
  XlsxWorkbook,
  XlsxWorksheet
} from "@beep/xlsx/XlsxWorkbook"
import { XlsxDroppedKind, XlsxSheetNameKey } from "@beep/xlsx/XlsxWorkbook"

const runs = { arbitrary: { runs: 50 } }
const schemas: Record<string, S.Top> = {
  XlsxColumn,
  XlsxRowNumber,
  XlsxAddress,
  XlsxRange,
  XlsxColumnFromLetters,
  XlsxAddressFromReference,
  XlsxRangeFromReference,
  XlsxExcelSheetName,
  XlsxDateSystem,
  XlsxSerial,
  XlsxCalendar,
  XlsxErrorCode,
  XlsxNumberFormat,
  XlsxFormatKind,
  XlsxValue,
  XlsxCell,
  XlsxSheetState,
  XlsxRow,
  XlsxSheetName,
  XlsxSheetInfo,
  XlsxSheetCount,
  XlsxWorksheet,
  XlsxDroppedPart,
  XlsxWorkbook,
  XlsxSheetChoice,
  XlsxLimits,
  XlsxReadOptions,
  XlsxWriteOptions,
  XlsxCodecOptions,
  XlsxDiagnostic,
  XlsxContainer,
  XlsxRead,
  XlsxSheetOutline,
  XlsxOutline,
  XlsxGeneralFormat,
  XlsxDateFormat,
  XlsxZeroPaddedFormat,
  XlsxFixedFormat,
  XlsxOtherFormat,
  XlsxBlank,
  XlsxBoolean,
  XlsxDate,
  XlsxNumber,
  XlsxText,
  XlsxError,
  XlsxUnreadable,
  NotAWorkbook,
  MissingPart,
  DuplicatePart,
  XlsxArchiveDamage,
  DamagedArchive,
  DamagedXml,
  XlsxLimit,
  LimitExceeded,
  NoSheets,
  XlsxUnreadableReason,
  UnreadableCell,
  BadAddress,
  RowOutOfOrder,
  UnknownStyle,
  FormatNotShown,
  FormulaWithoutResult,
  FictitiousLeapDay,
  DeclaredExtentWrong,
  XlsxWarningFinding,
  XlsxFatalFinding,
  XlsxWarning,
  XlsxFatal,
  XlsxSheetNameKey,
  XlsxDroppedKind,
  XlsxAllSheets,
  XlsxNamedSheets,
  XlsxFirstSheet,
  XlsxCompression,
  XlsxParseError,
  XlsxStringifyError
}

describe("every schema generates only valid values", () => {
  for (const [name, schema] of R.toEntries(schemas)) {
    const decoded = S.toType(schema)
    it.prop(
      name,
      [Arbitrary.schema(decoded)],
      ([value]) => {
        expect(S.is(decoded)(value)).toBe(true)
      },
      runs
    )
  }
})

describe("display rounding", () => {
  it("rounds half ties away from zero and keeps a negative sign on rounded zero", () => {
    const format = XlsxNumberFormat.make({ id: 2, code: "0.00" })
    const shown = (value: number) => XlsxCell.shown({ value: XlsxNumber.make({ value }), format }, "Date1900")
    expect(A.map([1.125, -1.125, -0.001], shown)).toEqual(A.map(["1.13", "-1.13", "-0.00"], O.some))
  })

  it("carries a fractional second past midnight in the 1904 system", () => {
    const format = XlsxNumberFormat.make({ id: 164, code: "yyyy-mm-dd h:mm:ss AM/PM" })
    const value = XlsxDate.make({ serial: 1 - 0.25 / 86_400 })
    expect(XlsxCell.shown({ value, format }, "Date1904")).toEqual(O.some("1904-01-02 12:00:00 AM"))
  })
})

describe("addresses", () => {
  it("names columns as Excel does", () => {
    expect([columnLetters(0), columnLetters(25), columnLetters(26), columnLetters(16_383)]).toEqual([
      "A",
      "Z",
      "AA",
      "XFD"
    ])
    expect(columnFromLetters("xfd")).toEqual(O.some(16_383))
    expect(columnFromLetters("XFE")).toEqual(O.none())
    expect(columnFromLetters("")).toEqual(O.none())
    expect(columnFromLetters("AAAA")).toEqual(O.none())
    expect(columnFromLetters("ﬀa")).toEqual(columnFromLetters("FFA"))
    expect(columnFromLetters("ﬀaa")).toEqual(O.none())
  })
  it.prop("parse after format is the identity", [Arbitrary.schema(XlsxAddress)], ([address]) => {
    expect(XlsxAddress.parse(XlsxAddress.format(address))).toEqual(O.some(address))
  })
  it.prop("a range parses back from its reference", [Arbitrary.schema(XlsxRange)], ([range]) => {
    expect(XlsxRange.parse(XlsxRange.format(range))).toEqual(O.some(XlsxRange.ordered(range)))
  })
  it("orders a range's corners", () => {
    expect(O.map(XlsxRange.parse("C3:A1"), XlsxRange.format)).toEqual(O.some("A1:C3"))
  })
  it("reads absolute references and refuses what is off the sheet", () => {
    expect(O.map(XlsxAddress.parse("$B$7"), XlsxAddress.format)).toEqual(O.some("B7"))
    expect(XlsxAddress.parse("xfd1048576")).toEqual(O.some(XlsxAddress.make({ column: 16_383, row: 1_048_576 })))
    expect(XlsxAddress.parse("XFE1")).toEqual(O.none())
    expect(XlsxAddress.parse("A0")).toEqual(O.none())
    expect(XlsxAddress.parse("A01")).toEqual(O.none())
    expect(XlsxAddress.parse("A1048577")).toEqual(O.none())
  })
})

describe("references as schemas", () => {
  it("generates valid column numbers, cell addresses and ranges", () => {
    new TestSchema.Asserts(XlsxValue).arbitrary().verifyGeneration()
    new TestSchema.Asserts(XlsxColumnFromLetters).arbitrary().verifyGeneration()
    new TestSchema.Asserts(XlsxAddressFromReference).arbitrary().verifyGeneration()
    new TestSchema.Asserts(XlsxRangeFromReference).arbitrary().verifyGeneration()
  })

  it.effect(
    "a column decodes from its letters, in either case, and encodes to them in upper case",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const codec = new TestSchema.Asserts(XlsxColumnFromLetters)
      yield* codec.decoding().succeedEffect("ab", 27)
      yield* codec.decoding().succeedEffect("XFD", 16_383)
      yield* codec.decoding().failEffect("A1", `"A1" is not a column's letters`)
      yield* codec.decoding().failEffect("XFE", "Expected a value between 0 and 16383")
      yield* codec.encoding().succeedEffect(27, "AB")
    })
  )
  it.effect(
    "an address decodes from a reference with or without $ and encodes to its plain reference",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const codec = new TestSchema.Asserts(XlsxAddressFromReference)
      yield* codec.decoding().succeedEffect("$B$7", XlsxAddress.make({ column: 1, row: 7 }))
      yield* codec.decoding().failEffect("A0", `"A0" is not a cell's reference`)
      yield* codec.encoding().succeedEffect(XlsxAddress.make({ column: 1, row: 7 }), "B7")
    })
  )
  it.effect(
    "a range decodes from a reference with its corners ordered and encodes top-left first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const codec = new TestSchema.Asserts(XlsxRangeFromReference)
      const a1c3 = XlsxRange.make({
        first: XlsxAddress.make({ column: 0, row: 1 }),
        last: XlsxAddress.make({ column: 2, row: 3 })
      })
      yield* codec.decoding().succeedEffect("C3:A1", a1c3)
      yield* codec.decoding().failEffect("A1:B2:C3", `"A1:B2:C3" is not a range's reference`)
      yield* codec.encoding().succeedEffect(a1c3, "A1:C3")
    })
  )
  it.effect(
    "an Excel sheet name is at most 31 characters with none of : \\ / ? * [ ]",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const codec = new TestSchema.Asserts(XlsxExcelSheetName)
      yield* codec.decoding().succeedEffect("Stock (March)")
      yield* codec.decoding().failEffect(Str.repeat(32)("a"), "Expected a value with a length of at most 31")
      yield* codec.decoding().failEffect("Q1/Q2", "Expected a name without any of : \\ / ? * [ ]")
    })
  )
})

const ymd: {
  (system: XlsxDateSystem): (serial: number) => string
  (serial: number, system: XlsxDateSystem): string
} = dual(2, (serial: number, system: XlsxDateSystem): string => {
  const c = XlsxCalendar.fromSerial(serial, system)
  return `${c.year}-${c.month}-${c.day}`
})

describe("serials", () => {
  it("keeps the day that never was in the 1900 system", () => {
    expect(A.map([1, 59, 60, 61, 46_085], (serial) => ymd(serial, "Date1900"))).toEqual([
      "1900-1-1",
      "1900-2-28",
      "1900-2-29",
      "1900-3-1",
      "2026-3-4"
    ])
    expect(ymd(0, "Date1900")).toBe("1900-1-0")
    expect(XlsxCalendar.toSerial(XlsxCalendar.fromSerial(0, "Date1900"), "Date1900")).toEqual(O.some(0))
  })
  it("counts from 1 January 1904 in the 1904 system", () => {
    expect(A.map([0, 1, 59, 60, 61, 44_623], (serial) => ymd(serial, "Date1904"))).toEqual([
      "1904-1-1",
      "1904-1-2",
      "1904-2-29",
      "1904-3-1",
      "1904-3-2",
      "2026-3-4"
    ])
  })
  it("writes noon on the two exceptional 1900 dates only in their own date system", () => {
    const noon = { year: 1900, hour: 12, minute: 0, second: 0 }
    const dayZero = { ...noon, month: 1, day: 0 }
    const leapDay = { ...noon, month: 2, day: 29 }
    expect(XlsxCalendar.toSerial(dayZero, "Date1900")).toEqual(O.some(0.5))
    expect(XlsxCalendar.toSerial(leapDay, "Date1900")).toEqual(O.some(60.5))
    expect(XlsxCalendar.toSerial(dayZero, "Date1904")).toEqual(O.none())
    expect(XlsxCalendar.toSerial(leapDay, "Date1904")).toEqual(O.none())
  })
  it("refuses a date that normalizes into a different month and day zero outside January 1900", () => {
    const midnight = { year: 2026, hour: 0, minute: 0, second: 0 }
    expect(XlsxCalendar.toSerial({ ...midnight, month: 2, day: 29 }, "Date1900")).toEqual(O.none())
    expect(XlsxCalendar.toSerial({ ...midnight, month: 1, day: 0 }, "Date1900")).toEqual(O.none())
  })
  it("carries a fraction rounded to midnight across the end of Excel's February 1900", () => {
    expect(XlsxCalendar.fromSerial(60.999_999_999_9, "Date1900")).toMatchObject({
      year: 1900,
      month: 3,
      day: 1,
      hour: 0,
      minute: 0,
      second: 0
    })
  })
  it("reads a time of day without losing a second", () => {
    expect(XlsxCalendar.fromSerial(46_085.604_166_666_66, "Date1900")).toMatchObject({
      hour: 14,
      minute: 30,
      second: 0
    })
  })
  it("has no DateTime for the days no calendar has", () => {
    expect(O.isNone(XlsxCalendar.toDateTime(60, "Date1900"))).toBe(true)
    expect(O.isNone(XlsxCalendar.toDateTime(0.5, "Date1900"))).toBe(true)
    expect(O.isSome(XlsxCalendar.toDateTime(61, "Date1900"))).toBe(true)
  })
  // A workbook stores 15 significant digits, so past serial 99,999 (the year 2173) a time is kept to less than a
  // second; the identity is stated where a whole second survives.
  it.prop(
    "toSerial after fromSerial is the identity on whole seconds",
    [
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: 99_999 }))),
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: 86_399 }))),
      Arbitrary.schema(XlsxDateSystem)
    ],
    ([day, seconds, system]) => {
      const serial = day + seconds / 86_400
      expect(XlsxCalendar.toSerial(XlsxCalendar.fromSerial(serial, system), system)).toEqual(O.some(serial))
    },
    { arbitrary: { runs: 500 } }
  )
})

const number: {
  (code: string): (value: number) => XlsxCell
  (value: number, code: string): XlsxCell
} = dual(2, (value: number, code: string): XlsxCell =>
  XlsxCell.make({ column: 0, value: XlsxNumber.make({ value }), format: XlsxNumberFormat.make({ id: 164, code }) })
)
const date: {
  (code: string): (serial: number) => XlsxCell
  (serial: number, code: string): XlsxCell
} = dual(2, (serial: number, code: string): XlsxCell =>
  XlsxCell.make({ column: 0, value: XlsxDate.make({ serial }), format: XlsxNumberFormat.make({ id: 164, code }) })
)

describe("displayed text", () => {
  it("is worked out for the formats of the fixtures", () => {
    expect(XlsxCell.shown(number(12.5, "$#,##0.00"), "Date1900")).toEqual(O.some("$12.50"))
    expect(XlsxCell.shown(number(123, "00000"), "Date1900")).toEqual(O.some("00123"))
    expect(XlsxCell.shown(number(0.1 + 0.2, "General"), "Date1900")).toEqual(O.some("0.3"))
    expect(XlsxCell.shown(date(46_085, "m/d/yyyy"), "Date1900")).toEqual(O.some("3/4/2026"))
    expect(XlsxCell.shown(date(46_115, "dd/mm/yyyy"), "Date1900")).toEqual(O.some("03/04/2026"))
    expect(XlsxCell.shown(date(46_085.604_166_666_66, "yyyy-mm-dd hh:mm"), "Date1900")).toEqual(
      O.some("2026-03-04 14:30")
    )
    expect(XlsxCell.shown(date(44_623, "yyyy-mm-dd"), "Date1904")).toEqual(O.some("2026-03-04"))
  })
  it("retains an empty display from a rendered date section", () => {
    expect(XlsxCell.shown(date(46_085, '"";yyyy'), "Date1900")).toEqual(O.some(""))
  })

  it("reads date literals, skips fill characters and ignores non-elapsed bracket blocks", () => {
    expect(XlsxCell.shown(date(61, 'yyyy "day; hour"\\d_0*x[Blue]f'), "Date1900")).toEqual(O.some("1900 day; hourd f"))
    expect(XlsxCell.shown(date(61, 'yyyy" open'), "Date1900")).toEqual(O.some("1900 open"))
    expect(XlsxCell.shown(date(61, "yyyy\\"), "Date1900")).toEqual(O.some("1900"))
    expect(XlsxCell.shown(date(61, "yyyy[Blue"), "Date1900")).toEqual(O.some("1900"))
  })

  it("renders either meridiem spelling and shows a bare A as text", () => {
    const morning = 61 + 2 / 24
    const afternoon = 61 + 14 / 24
    expect(XlsxCell.shown(date(morning, "h am/pm"), "Date1900")).toEqual(O.some("2 AM"))
    expect(XlsxCell.shown(date(afternoon, "h am/pm"), "Date1900")).toEqual(O.some("2 PM"))
    expect(XlsxCell.shown(date(morning, "h a/P"), "Date1900")).toEqual(O.some("2 a"))
    expect(XlsxCell.shown(date(afternoon, "h A/p"), "Date1900")).toEqual(O.some("2 p"))
    expect(XlsxCell.shown(date(afternoon, "h A mm"), "Date1900")).toEqual(O.some("14 A 03"))
  })

  it("reads a month run as minutes after hours or before seconds", () => {
    const serial = 61 + (14 * 3_600 + 34 * 60 + 56) / 86_400
    expect(XlsxCell.shown(date(serial, "MM/DD hH:mm:ss"), "Date1900")).toEqual(O.some("03/01 14:34:56"))
    expect(XlsxCell.shown(date(serial, 'mm ":" mm:ss'), "Date1900")).toEqual(O.some("34 : 34:56"))
    expect(XlsxCell.shown(date(serial, 'mm "at" AM/PM:ss'), "Date1900")).toEqual(O.some("34 at PM:56"))
    expect(XlsxCell.shown(date(serial, "mm/dd ss"), "Date1900")).toEqual(O.some("03/01 56"))
  })

  it("leaves serial zero without a date display when the format has a zero section", () => {
    const code = 'yyyy-mm-dd;yyyy-mm-dd;"zero"'
    expect(XlsxCell.shown(date(0, code), "Date1900")).toEqual(O.none())
    expect(XlsxCell.shown(date(61, code), "Date1900")).toEqual(O.some("1900-03-01"))
  })

  it("is refused for a format that is not rendered, never guessed", () => {
    expect(XlsxCell.shown(number(0.5, "# ?/?"), "Date1900")).toEqual(O.none())
    expect(XlsxCell.shown(number(1200, "0.00E+00"), "Date1900")).toEqual(O.none())
    expect(XlsxCell.shown(number(-5, "#,##0 ;(#,##0)"), "Date1900")).toEqual(O.none())
    expect(XlsxCell.shown(date(1.5, "[h]:mm:ss"), "Date1900")).toEqual(O.none())
    expect(XlsxCell.shown(date(61, "yyyy@"), "Date1900")).toEqual(O.none())
    expect(XlsxCell.shown(XlsxCell.make({ column: 0, value: XlsxText.make({ text: "a" }) }), "Date1900")).toEqual(
      O.none()
    )
  })
  it("knows Excel's built-in formats by id", () => {
    expect(O.map(XlsxNumberFormat.builtin(14), (format) => format.code)).toEqual(O.some("m/d/yy"))
    expect(XlsxNumberFormat.builtin(5)).toEqual(O.none())
    expect(XlsxNumberFormat.kind({ code: "00000" })).toMatchObject({ kind: "ZeroPadded", width: 5 })
  })
  it("bounds public format kinds while still rendering wider raw formats", () => {
    const width255 = Str.repeat(255)("0")
    const width256 = Str.repeat(256)("0")
    const decimals30 = `0.${Str.repeat(30)("0")}`
    const decimals31 = `0.${Str.repeat(31)("0")}`
    expect(XlsxNumberFormat.kind({ code: width255 })).toMatchObject({ kind: "ZeroPadded", width: 255 })
    expect(XlsxNumberFormat.kind({ code: width256 })).toEqual({ kind: "Other" })
    expect(XlsxNumberFormat.kind({ code: decimals30 })).toMatchObject({ kind: "Fixed", decimals: 30 })
    expect(XlsxNumberFormat.kind({ code: decimals31 })).toEqual({ kind: "Other" })
    expect(
      XlsxCell.shown({ value: XlsxNumber.make({ value: 1 }), format: { id: 164, code: width256 } }, "Date1900")
    ).toEqual(O.some(`${Str.repeat(255)("0")}1`))
    expect(XlsxCell.shown(number(1, decimals31), "Date1900")).toEqual(O.none())
  })
  it("puts a cell built by hand in the form a file gives back", () => {
    expect(XlsxCell.canonical(date(5, "0.00")).format).toMatchObject({ id: 14, code: "m/d/yy" })
    expect(XlsxCell.canonical(number(5, "yyyy")).value).toMatchObject({ kind: "Date", serial: 5 })
    expect(XlsxCell.canonical(number(-5, "yyyy")).value).toMatchObject({ kind: "Number", value: -5 })
    expect(XlsxCell.canonical(number(0, "yyyy")).value).toEqual(XlsxDate.make({ serial: 0 }))
    expect(XlsxCell.canonical(number(MAX_SERIAL, "yyyy")).value).toEqual(XlsxDate.make({ serial: MAX_SERIAL }))
    const beyond = MAX_SERIAL + 0.001
    expect(XlsxCell.canonical(number(beyond, "yyyy")).value).toEqual(XlsxNumber.make({ value: beyond }))
  })
})

describe("workbook shape", () => {
  it("assigns built-in IDs and reuses custom IDs in encounter order across sheets", () => {
    const makeSheet: {
      (codes: ReadonlyArray<string>): (name: string) => XlsxWorksheet
      (name: string, codes: ReadonlyArray<string>): XlsxWorksheet
    } = dual(2, (name: string, codes: ReadonlyArray<string>): XlsxWorksheet =>
      XlsxWorksheet.make({
        info: XlsxSheetInfo.make({ name }),
        rows: [
          XlsxRow.make({
            number: 1,
            cells: A.map(codes, (code, column) => XlsxCell.make(Struct.assign(number(1, code), { column })))
          })
        ]
      })
    )
    const workbook = XlsxWorkbook.make({
      sheets: [makeSheet("First", ["m/d/yy", "yyyy-mm-dd", "0.000"]), makeSheet("Second", ["yyyy-mm-dd"])]
    })
    const canonical = XlsxWorkbook.canonical(workbook)
    expect(
      A.flatMap(canonical.sheets, (sheet) => A.flatMap(sheet.rows, (row) => A.map(row.cells, (cell) => cell.format.id)))
    ).toEqual([14, 164, 165, 164])
  })

  it("accepts a row containing every distinct column", () => {
    const cells = A.makeBy(MAX_COLUMN + 1, (column) =>
      XlsxCell.make({ column, value: XlsxNumber.make({ value: column }) })
    )
    expect(XlsxRow.make({ number: 1, cells }).cells).toHaveLength(MAX_COLUMN + 1)
  })

  it.effect(
    "rejects repeated columns and repeated row numbers at construction",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, XlsxWorksheet | XlsxRow> {
      const cell = number(1, "General")
      const repeatedColumn = yield* Effect.flip(XlsxRow.makeEffect({ number: 1, cells: [cell, number(2, "General")] }))
      expect(SchemaIssue.makeFormatterDefault()(repeatedColumn)).toContain("cells with no column twice")

      const repeatedRow = yield* Effect.flip(
        XlsxWorksheet.makeEffect({
          info: XlsxSheetInfo.make({ name: "S" }),
          rows: [XlsxRow.make({ number: 1, cells: [cell] }), XlsxRow.make({ number: 1, cells: [] })]
        })
      )
      expect(SchemaIssue.makeFormatterDefault()(repeatedRow)).toContain("rows with no number twice")
    })
  )
})
