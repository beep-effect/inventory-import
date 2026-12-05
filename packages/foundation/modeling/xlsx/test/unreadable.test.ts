/**
 * The reader's held findings of the package quality loop, as Benjamin settled them on 2026-12-01 ("a cell the file
 * readers cannot read faithfully is unreadable, with its reason"): a value the reader cannot read faithfully is an
 * unreadable cell with its warning, never a wrong value or a failed import; `maxCellChars` measures decoded text; a
 * selected alias sheet is refused as malformed; and the rest turn defects into typed errors. Each test failed on the
 * reader before them.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import * as Xlsx from "@beep/xlsx/Xlsx"
import { XlsxCell, XlsxDate, XlsxNumber, XlsxNumberFormat, XlsxText, XlsxValue } from "@beep/xlsx/XlsxCell"
import type { XlsxFatalFinding } from "@beep/xlsx/XlsxDiagnostic"
import type { XlsxParseError } from "@beep/xlsx/XlsxError"
import { XlsxStringifyError } from "@beep/xlsx/XlsxError"
import { XlsxFirstSheet, XlsxLimits, XlsxReadOptions, XlsxWriteOptions } from "@beep/xlsx/XlsxOptions"
import type { XlsxRead } from "@beep/xlsx/XlsxRead"
import { XlsxCalendar, XlsxDateSystem } from "@beep/xlsx/XlsxSerial"
import { XlsxRow, XlsxSheetInfo, XlsxWorkbook, XlsxWorksheet } from "@beep/xlsx/XlsxWorkbook"

import type { Part, RecipeInput } from "./support/workbooks.ts"
import { archive, partsOf, sheet, strings, workbook } from "./support/workbooks.ts"

const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
const pkg = "http://schemas.openxmlformats.org/package/2006/relationships"

/** A recipe's workbook, read with the default options. */
const readOf = Effect.fnUntraced(function* (
  recipe: RecipeInput
): Effect.fn.Return<XlsxRead, S.SchemaError | XlsxParseError> {
  const bytes = yield* workbook(recipe)
  return yield* Xlsx.parse(bytes, XlsxReadOptions.default)
})

/** What an effect failed with; its success is a defect, so a test that expected a failure cannot pass on one. */
const failureOf = <A, E>(effect: Effect.Effect<A, E>): Effect.Effect<E> => Effect.flip(effect).pipe(Effect.orDie)

/** The first sheet's cells in order, each as its value's kind and what it holds. */
const cellsOf = (found: XlsxRead): ReadonlyArray<string> =>
  A.flatMap(found.workbook.sheets[0].rows, (row) =>
    A.map(row.cells, (cell) =>
      XlsxValue.match(cell.value, {
        Text: ({ text }) => `text ${text}`,
        Number: ({ value }) => `number ${value}`,
        Date: ({ serial }) => `date ${serial}`,
        Boolean: ({ value }) => `boolean ${value}`,
        Error: ({ code }) => `error ${code}`,
        Unreadable: ({ raw }) => `unreadable "${raw}"`,
        Blank: () => "blank"
      })
    )
  )

const kinds = (found: XlsxRead): ReadonlyArray<string> => A.map(found.warnings, (warning) => warning.finding.kind)

/** Parts with one path's text replaced. */
const replaced = ({
  parts,
  path,
  text
}: {
  readonly parts: ReadonlyArray<Part>
  readonly path: string
  readonly text: string
}): ReadonlyArray<Part> => A.map(parts, (part): Part => (part[0] === path ? [path, text] : part))

/** Style 0 a date, so a number under no style is read as one. */
const dateFirst =
  `${head}<styleSheet xmlns="${main}"><fonts count="1"><font/></fonts><fills count="1"><fill/></fills>` +
  `<borders count="1"><border/></borders><cellXfs count="1"><xf numFmtId="14"/></cellXfs></styleSheet>`

describe("a cell the reader cannot read faithfully is unreadable, with its reason", () => {
  it.effect(
    "a blank shared-text index is no index: the cell is unreadable, not the table's first entry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const found = yield* readOf({
        sheets: [
          {
            name: "Items",
            xml: sheet('<row r="1"><c r="A1" t="s"><v> </v></c><c r="B1" t="s"><v>0</v></c></row>')
          }
        ],
        sharedStrings: strings(["<t>first</t>"])
      })
      deepStrictEqual(cellsOf(found), ['unreadable " "', "text first"])
      deepStrictEqual(kinds(found), ["UnreadableCell"])
    })
  )

  it.effect(
    "an hour of 99 is no time of day: the date is unreadable, not another valid-looking one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const found = yield* readOf({
        sheets: [
          {
            name: "Items",
            xml: sheet(
              '<row r="1"><c r="A1" t="d"><v>2026-03-04T99:00:00Z</v></c>' +
                '<c r="B1" t="d"><v>2026-03-04T14:60:00Z</v></c><c r="C1" t="d"><v>2026-03-04T23:59:59Z</v></c></row>'
            )
          }
        ]
      })
      deepStrictEqual(A.take(cellsOf(found), 2), [
        'unreadable "2026-03-04T99:00:00Z"',
        'unreadable "2026-03-04T14:60:00Z"'
      ])
      deepStrictEqual(A.map(cellsOf(found), Str.startsWith("date ")), [false, false, true])
      deepStrictEqual(kinds(found), ["UnreadableCell", "UnreadableCell"])
    })
  )

  it.effect(
    "the fraction of a second is kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const found = yield* readOf({
        sheets: [
          {
            name: "Items",
            xml: sheet(
              '<row r="1"><c r="A1" t="d"><v>2026-03-04T14:30:00.125Z</v></c>' +
                '<c r="B1" t="d"><v>2026-03-04T14:30:00.875Z</v></c></row>'
            )
          }
        ]
      })
      const milliseconds = A.flatMap(found.workbook.sheets[0].rows, (row) =>
        A.flatMap(row.cells, (cell) =>
          XlsxValue.guards.Date(cell.value)
            ? [Math.round((cell.value.serial - Math.floor(cell.value.serial)) * 86_400_000)]
            : []
        )
      )
      deepStrictEqual(milliseconds, [52_200_125, 52_200_875])
    })
  )

  it.effect(
    "an explicit style of -1 names no style: General with a warning, not the date style 0 is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const found = yield* readOf({
        sheets: [
          {
            name: "Items",
            xml: sheet('<row r="1"><c r="A1"><v>45000</v></c><c r="B1" s="-1"><v>45000</v></c></row>')
          }
        ],
        styles: dateFirst
      })
      deepStrictEqual(cellsOf(found), ["date 45000", "number 45000"])
      deepStrictEqual(kinds(found), ["UnknownStyle"])
    })
  )

  it.effect(
    "a style index past the safe integers is warned of as style 0, never a defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const found = yield* readOf({
        sheets: [{ name: "Items", xml: sheet('<row r="1"><c r="A1" s="9007199254740993"><v>7</v></c></row>') }],
        styles: dateFirst
      })
      deepStrictEqual(cellsOf(found), ["number 7"])
      expect(A.map(found.warnings, (warning) => warning.finding)).toMatchObject([{ kind: "UnknownStyle", style: 0 }])
    })
  )

  it.effect(
    "a 1904 serial past the end of 9999 is a number, and the calendar says it has no day for it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const found = yield* readOf({
        sheets: [{ name: "Items", xml: sheet('<row r="1"><c r="A1"><v>2958000</v></c></row>') }],
        styles: dateFirst,
        workbookPr: '<workbookPr date1904="1"/>'
      })
      deepStrictEqual(cellsOf(found), ["number 2958000"])
      strictEqual(XlsxDateSystem.maxSerial("Date1904"), XlsxDateSystem.maxSerial("Date1900") - 1462)
      assertNone(XlsxCalendar.fromSerialOption(2_958_000, "Date1904"))
      expect(XlsxCalendar.fromSerialOption(XlsxDateSystem.maxSerial("Date1904"), "Date1904")).toMatchObject({
        value: { year: 9999, month: 12, day: 31 }
      })
      assertTrue(!XlsxWorkbook.Decoded.is({ dateSystem: "Date1904", sheets: [datedSheet], dropped: [] }))
      assertTrue(XlsxWorkbook.Decoded.is({ dateSystem: "Date1900", sheets: [datedSheet], dropped: [] }))
    })
  )

  it.effect(
    "maxCellChars measures text as read: a cell the writer wrote reads back under the default caps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, XlsxStringifyError | XlsxParseError> {
      const text = Str.repeat(5000)("\r")
      const bytes = yield* Xlsx.stringify(
        XlsxWorkbook.make({
          sheets: [
            XlsxWorksheet.make({
              info: XlsxSheetInfo.make({ name: "Items" }),
              rows: [XlsxRow.make({ number: 1, cells: [XlsxCell.make({ column: 0, value: XlsxText.make({ text }) })] })]
            })
          ]
        }),
        XlsxWriteOptions.default
      )
      const found = yield* Xlsx.parse(bytes, XlsxReadOptions.default)
      deepStrictEqual(cellsOf(found), [`text ${text}`])
    })
  )

  it.effect(
    "maxCellChars measures shared text as read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxParseError> {
      const bytes = yield* workbook({
        sheets: [{ name: "Items", xml: sheet('<row r="1"><c r="A1" t="s"><v>0</v></c></row>') }],
        sharedStrings: strings([`<t>${Str.repeat(5000)("_x000D_")}</t>`])
      })
      const found = yield* Xlsx.parse(bytes, XlsxReadOptions.make({ limits: XlsxLimits.make({ maxCellChars: 5000 }) }))
      deepStrictEqual(cellsOf(found), [`text ${Str.repeat(5000)("\r")}`])
    })
  )
})

/** A sheet holding one date, for the workbook schema's check. */
const datedSheet = XlsxWorksheet.make({
  info: XlsxSheetInfo.make({ name: "Items" }),
  rows: [
    XlsxRow.make({
      number: 1,
      cells: [
        XlsxCell.make({
          column: 0,
          value: XlsxDate.make({ serial: 2_958_000 }),
          format: XlsxNumberFormat.shortDate
        })
      ]
    })
  ]
})

describe("a part that is not what the workbook says is refused as malformed", () => {
  it.effect(
    "a part named as a sheet that is not a worksheet stops every reader, never an empty sheet",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead | XlsxParseError> {
      const bytes = yield* workbook({ sheets: [{ name: "Items", xml: `${head}<notWorksheet/>` }] })
      const stopped = yield* failureOf(Xlsx.parse(bytes, XlsxReadOptions.default))
      expect(stopped.fatal.finding).toMatchObject({ kind: "MalformedPart", problem: "NotAWorksheet" })
      const outlined = yield* failureOf(Xlsx.outline(bytes, XlsxReadOptions.default))
      expect(outlined.fatal.finding).toMatchObject({ kind: "MalformedPart", problem: "NotAWorksheet" })
      const streamed = yield* failureOf(Xlsx.rows(bytes, "Items", XlsxReadOptions.default).pipe(Stream.runDrain))
      expect(streamed.fatal.finding).toMatchObject({ kind: "MalformedPart", problem: "NotAWorksheet" })
      const prefixed = yield* readOf({
        sheets: [
          {
            name: "Items",
            xml: `${head}<x:worksheet xmlns:x="${main}"><x:sheetData><x:row r="1"><x:c r="A1"><x:v>1</x:v></x:c></x:row></x:sheetData></x:worksheet>`
          }
        ]
      })
      deepStrictEqual(cellsOf(prefixed), ["number 1"])
    })
  )

  it.effect(
    "two sheets read that name one part are refused; a sheet not chosen gets nothing of the chosen one's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead | XlsxParseError> {
      const parts = yield* partsOf({
        sheets: [
          { name: "First", xml: sheet('<row r="1"><c r="A1"><v>1</v></c></row>') },
          { name: "Second", xml: sheet("") }
        ]
      })
      const aliased = replaced({
        parts,
        path: "xl/_rels/workbook.xml.rels",
        text:
          `${head}<Relationships xmlns="${pkg}">` +
          `<Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/>` +
          `<Relationship Id="rId2" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`
      })
      const bytes = yield* archive(aliased)
      const stopped = yield* failureOf(Xlsx.parse(bytes, XlsxReadOptions.default))
      expect(stopped.fatal.finding).toMatchObject({ kind: "MalformedPart", problem: "SharedBySheets" })
      const firstOnly = yield* Xlsx.parse(bytes, XlsxReadOptions.make({ sheets: XlsxFirstSheet.make({}) }))
      deepStrictEqual(
        A.map(firstOnly.workbook.sheets, (one) => one.rows.length),
        [1, 0]
      )
    })
  )
})

describe("a stop and a refusal are typed, with what was read past", () => {
  it.effect(
    "the warnings a sheet's reader met before a later stop go with the error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const bytes = yield* workbook({
        sheets: [
          { name: "First", xml: sheet('<row r="1"><c r="??"><v>1</v></c></row>') },
          { name: "Second", xml: sheet('<row r="1"><c r="A1"><v>1</v></c></row><row r="2"/>') }
        ]
      })
      const stopped = yield* failureOf(
        Xlsx.parse(bytes, XlsxReadOptions.make({ limits: XlsxLimits.make({ maxRows: 1 }) }))
      )
      expect(stopped.fatal.finding).toMatchObject({ kind: "LimitExceeded", limit: "Rows" })
      deepStrictEqual(
        A.map(stopped.warnings, (warning) => warning.finding.kind),
        ["BadAddress"]
      )
    })
  )

  it.effect(
    "read options built past their bounds are refused, never read with",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead | XlsxParseError> {
      const bytes = yield* workbook({
        sheets: [{ name: "Items", xml: sheetHidden }]
      })
      const unchecked = XlsxReadOptions.make(
        { limits: XlsxLimits.make({ maxColumns: 16_385 }, { disableChecks: true }) },
        { disableChecks: true }
      )
      const refused: XlsxFatalFinding["kind"] = "InvalidOptions"
      const stopped = yield* failureOf(Xlsx.parse(bytes, unchecked))
      strictEqual(stopped.fatal.finding.kind, refused)
      const outlined = yield* failureOf(Xlsx.outline(bytes, unchecked))
      strictEqual(outlined.fatal.finding.kind, refused)
      const laidOut = yield* failureOf(Xlsx.sheetLayout(bytes, "Items", unchecked))
      strictEqual(laidOut.fatal.finding.kind, refused)
      const streamed = yield* failureOf(Xlsx.rows(bytes, "Items", unchecked).pipe(Stream.runDrain))
      strictEqual(streamed.fatal.finding.kind, refused)
      const fine = yield* Xlsx.parse(bytes, XlsxReadOptions.default)
      deepStrictEqual(fine.workbook.sheets[0].hiddenColumns, [16_383])
    })
  )
})

/** A sheet whose last column is hidden, and past it one a capped read would not keep. */
const sheetHidden = `${head}<worksheet xmlns="${main}"><cols><col min="16384" max="16385" hidden="1"/></cols><sheetData/></worksheet>`

describe("a workbook that cannot be written is refused in words", () => {
  it.effect(
    "two sheets of one name are an XlsxStringifyError, not a defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const named = (name: string) => XlsxWorksheet.make({ info: XlsxSheetInfo.make({ name }) })
      const error = yield* failureOf(
        Xlsx.stringify({ dateSystem: "Date1900", sheets: [named("Items"), named("ITEMS")] }, XlsxWriteOptions.default)
      )
      expect(error).toBeInstanceOf(XlsxStringifyError)
    })
  )

  it.effect(
    "more custom number formats than there are ids is an XlsxStringifyError",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const room = 65_535 - 164 + 1
      const perRow = 16_000
      const rows = A.makeBy(Math.ceil((room + 1) / perRow), (r) =>
        XlsxRow.make({
          number: r + 1,
          cells: A.makeBy(Math.min(perRow, room + 1 - r * perRow), (c) =>
            XlsxCell.make({
              column: c,
              value: XlsxNumber.make({ value: 1 }),
              format: XlsxNumberFormat.make({ id: 164, code: `0"${r * perRow + c}"` })
            })
          )
        })
      )
      const crowded = XlsxWorkbook.make({
        sheets: [XlsxWorksheet.make({ info: XlsxSheetInfo.make({ name: "F" }), rows })]
      })
      assertTrue(!XlsxWorkbook.formatsFit(crowded))
      const error = yield* failureOf(Xlsx.stringify(crowded, XlsxWriteOptions.make({ compression: "Store" })))
      expect(error).toBeInstanceOf(XlsxStringifyError)
    }),
    60_000
  )

  it.effect(
    "a runtime that cannot deflate is an XlsxStringifyError, and a stored write still works",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, XlsxStringifyError> {
      const book = XlsxWorkbook.make({ sheets: [XlsxWorksheet.make({ info: XlsxSheetInfo.make({ name: "Items" }) })] })
      const outcome = yield* Effect.acquireUseRelease(
        Effect.sync(() => {
          const kept = Reflect.get(globalThis, "CompressionStream")
          Reflect.deleteProperty(globalThis, "CompressionStream")
          return kept
        }),
        () =>
          Effect.all(
            [
              failureOf(Xlsx.stringify(book, XlsxWriteOptions.default)),
              Xlsx.stringify(book, XlsxWriteOptions.make({ compression: "Store" }))
            ],
            { concurrency: 1 }
          ),
        (kept) => Effect.sync(() => Reflect.set(globalThis, "CompressionStream", kept))
      )
      expect(outcome[0]).toBeInstanceOf(XlsxStringifyError)
      strictEqual(outcome[1][0], 0x50)
    })
  )
})

describe("the records codec refuses what a read could not give back", () => {
  const codec = Xlsx.bind(
    Xlsx.recordsFromBytes(
      { sheet: "Items", header: "First" },
      { read: XlsxReadOptions.default, write: XlsxWriteOptions.default }
    )
  )

  it.effect(
    "an empty heading, records with no heading and a heading no cell holds, each a schema error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const bolt = XlsxText.make({ text: "Bolt" })
      const emptyHeading = yield* failureOf(codec.encode([{ "": bolt }]))
      const noHeading = yield* failureOf(codec.encode([{}]))
      const longHeading = yield* failureOf(codec.encode([{ [Str.repeat(32_768)("h")]: bolt }]))
      expect(emptyHeading).toBeInstanceOf(S.SchemaError)
      expect(noHeading).toBeInstanceOf(S.SchemaError)
      expect(longHeading).toBeInstanceOf(S.SchemaError)
      const spaces = yield* Effect.flatMap(codec.encode([{ " ": bolt }]), codec.decode)
      deepStrictEqual(spaces, [{ " ": bolt }])
    })
  )
})

describe("a workbook whose main part has another name", () => {
  const renamed = Effect.fnUntraced(function* (contentType: string): Effect.fn.Return<Uint8Array, S.SchemaError> {
    const parts = yield* partsOf({ sheets: [{ name: "Items", xml: sheet('<row r="1"><c r="A1"><v>1</v></c></row>') }] })
    const moved = A.map(parts, (part): Part =>
      part[0] === "xl/workbook.xml"
        ? ["xl/main.xml", part[1]]
        : part[0] === "xl/_rels/workbook.xml.rels"
          ? ["xl/_rels/main.xml.rels", part[1]]
          : part
    )
    const types = `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/xl/main.xml" ContentType="${contentType}"/></Types>`
    const rels = `${head}<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/main.xml"/></Relationships>`
    const typed = replaced({ parts: moved, path: "[Content_Types].xml", text: types })
    return yield* archive(replaced({ parts: typed, path: "_rels/.rels", text: rels }))
  })

  it.effect(
    "is read through its root relationship when its content type is a spreadsheet's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead | XlsxParseError> {
      const bytes = yield* renamed("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml")
      strictEqual(Xlsx.container(bytes), "OtherZip")
      const found = yield* Xlsx.parse(bytes, XlsxReadOptions.default)
      deepStrictEqual(cellsOf(found), ["number 1"])
      const document = yield* renamed(
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"
      )
      const stopped = yield* failureOf(Xlsx.parse(document, XlsxReadOptions.default))
      expect(stopped.fatal.finding).toMatchObject({ kind: "NotAWorkbook", container: "OtherZip" })
    })
  )
})
