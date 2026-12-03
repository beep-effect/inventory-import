/**
 * Hostile files, made here and never committed. Each one stops the read with its finding and the part it happened
 * in: never a defect, a stack overflow or a hang.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Xlsx from "@beep/xlsx/Xlsx"
import type { XlsxFatalFinding } from "@beep/xlsx/XlsxDiagnostic"
import type { XlsxParseError } from "@beep/xlsx/XlsxError"
import { XlsxLimits, XlsxReadOptions } from "@beep/xlsx/XlsxOptions"
import type { XlsxRead } from "@beep/xlsx/XlsxRead"

import type { RecipeInput } from "./support/workbooks.ts"
import { archive, partsOf, sheet, storedArchive, strings, workbook } from "./support/workbooks.ts"

const big = { maxInputBytes: ByteSize.mebibytes(64) }
const findingOf: {
  (limits: Parameters<typeof XlsxLimits.make>[0]): (bytes: Uint8Array) => Effect.Effect<XlsxFatalFinding, XlsxRead>
  (bytes: Uint8Array, limits: Parameters<typeof XlsxLimits.make>[0]): Effect.Effect<XlsxFatalFinding, XlsxRead>
} = dual(
  2,
  (bytes: Uint8Array, limits: Parameters<typeof XlsxLimits.make>[0]): Effect.Effect<XlsxFatalFinding, XlsxRead> =>
    Xlsx.parse(bytes, XlsxReadOptions.make({ limits: XlsxLimits.make(limits) })).pipe(
      Effect.flip,
      Effect.map((error) => error.fatal.finding)
    )
)
const builtFindingOf: {
  (
    limits: Parameters<typeof XlsxLimits.make>[0]
  ): (recipe: RecipeInput) => Effect.Effect<XlsxFatalFinding, S.SchemaError | XlsxRead>
  (
    recipe: RecipeInput,
    limits: Parameters<typeof XlsxLimits.make>[0]
  ): Effect.Effect<XlsxFatalFinding, S.SchemaError | XlsxRead>
} = dual(
  2,
  (
    recipe: RecipeInput,
    limits: Parameters<typeof XlsxLimits.make>[0]
  ): Effect.Effect<XlsxFatalFinding, S.SchemaError | XlsxRead> =>
    Effect.flatMap(workbook(recipe), (bytes) => findingOf(bytes, limits))
)
const one = (xml: string): RecipeInput => ({ sheets: [{ name: "S", xml }] })
const cell = "<c><v>1</v></c>"

describe("hostile files", () => {
  it.effect(
    "a part that inflates from a few kilobytes past the cap on inflated bytes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const bytes = yield* workbook(
        one(sheet(`<row r="1"><c r="A1" t="inlineStr"><is><t>${Str.repeat(8 * 1024 * 1024)(" ")}</t></is></c></row>`))
      )
      expect(bytes.length).toBeLessThan(64 * 1024)
      const finding = yield* findingOf(bytes, { maxInflatedBytes: ByteSize.mebibytes(1) })
      expect(finding).toMatchObject({ kind: "LimitExceeded", limit: "InflatedBytes", path: "xl/worksheets/sheet1.xml" })
      const part = yield* findingOf(bytes, { maxPartBytes: ByteSize.mebibytes(1) })
      expect(part).toMatchObject({ kind: "LimitExceeded", limit: "PartBytes", path: "xl/worksheets/sheet1.xml" })
    })
  )

  it.effect(
    "a file larger than the cap on its own bytes, before anything is inflated",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const bytes = yield* workbook(one(sheet("")))
      const finding = yield* findingOf(bytes, { maxInputBytes: ByteSize.bytes(100) })
      expect(finding).toMatchObject({ kind: "LimitExceeded", limit: "InputBytes" })
    })
  )

  it.effect(
    "one cell of 20 MiB",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const text = Str.repeat(20 * 1024 * 1024)("x")
      const finding = yield* builtFindingOf(
        one(sheet(`<row r="1"><c r="A1" t="inlineStr"><is><t>${text}</t></is></c></row>`)),
        big
      )
      expect(finding).toMatchObject({ kind: "LimitExceeded", path: "xl/worksheets/sheet1.xml" })
      expect(["CellChars", "Xml"]).toContain(finding.kind === "LimitExceeded" ? finding.limit : "")
    })
  )

  it.effect(
    "counts inline and joined shared text at the exact cell cap",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead | XlsxParseError> {
      const options = XlsxReadOptions.make({ limits: XlsxLimits.make({ maxCellChars: 8 }) })
      const inline = (text: string) => one(sheet(`<row><c t="inlineStr"><is><t>${text}</t></is></c></row>`))
      const shared = (tail: string) => ({
        ...one(sheet('<row><c t="s"><v>0</v></c></row>')),
        sharedStrings: strings([`<r><t>abcd</t></r><r><t>${tail}</t></r>`])
      })
      for (const [recipe, tooLong, path] of [
        [inline("abcdefgh"), inline("abcdefghi"), "xl/worksheets/sheet1.xml"],
        [shared("efgh"), shared("efghi"), "xl/sharedStrings.xml"]
      ] as const) {
        const read = yield* Effect.flatMap(workbook(recipe), (bytes) => Xlsx.parse(bytes, options))
        expect(read.workbook.sheets[0].rows[0]?.cells[0]?.value).toEqual({ kind: "Text", text: "abcdefgh" })
        const failure = yield* builtFindingOf(tooLong, { maxCellChars: 8 })
        expect(failure).toMatchObject({ kind: "LimitExceeded", limit: "CellChars", path })
      }
    })
  )

  it.effect(
    "allows exactly the part and sheet caps and refuses one more",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead | XlsxParseError> {
      const recipe = one(sheet(""))
      const parts = yield* partsOf(recipe)
      const bytes = yield* archive(parts)
      const options = XlsxReadOptions.make({ limits: XlsxLimits.make({ maxParts: parts.length, maxSheets: 1 }) })
      const read = yield* Xlsx.parse(bytes, options)
      expect(read.workbook.sheets).toHaveLength(1)
      const extra = yield* archive([...parts, ["extra.xml", "<extra/>"]])
      const partFailure = yield* findingOf(extra, { maxParts: parts.length })
      expect(partFailure).toMatchObject({ kind: "LimitExceeded", limit: "Parts" })
      const sheetFailure = yield* builtFindingOf(
        {
          sheets: [...recipe.sheets, { name: "Second", xml: sheet("") }]
        },
        { maxSheets: 1 }
      )
      expect(sheetFailure).toMatchObject({ kind: "LimitExceeded", limit: "Sheets" })
    })
  )

  it.effect(
    "counts inflated bytes across separate parts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead | XlsxParseError> {
      const extra = Str.repeat(2048)("x")
      const parts = yield* partsOf({
        ...one(sheet("")),
        extra: [
          ["first.txt", extra],
          ["second.txt", extra]
        ]
      })
      const bytes = yield* archive(parts)
      const total = A.reduce(
        parts,
        0,
        (count, [, body]) => count + (P.isString(body) ? new TextEncoder().encode(body).length : body.length)
      )
      const maxPartBytes = ByteSize.bytes(2048)
      const options = XlsxReadOptions.make({
        limits: XlsxLimits.make({ maxPartBytes, maxInflatedBytes: ByteSize.bytes(total) })
      })
      const read = yield* Xlsx.parse(bytes, options)
      expect(read.workbook.sheets).toHaveLength(1)
      const failure = yield* findingOf(bytes, { maxPartBytes, maxInflatedBytes: ByteSize.bytes(total - 1) })
      expect(failure).toMatchObject({ kind: "LimitExceeded", limit: "InflatedBytes", path: "second.txt" })
    })
  )

  it.effect(
    "more rows than the cap, and a row numbered past the last a sheet has",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const rows = Str.repeat(1001)("<row/>")
      const many = yield* builtFindingOf(one(sheet(rows)), { ...big, maxRows: 1000 })
      expect(many).toMatchObject({ kind: "LimitExceeded", limit: "Rows" })
      const far = yield* builtFindingOf(one(sheet('<row r="1048577"><c><v>1</v></c></row>')), big)
      expect(far).toMatchObject({ kind: "LimitExceeded", limit: "Rows" })
    })
  )

  it.effect(
    "a row of 16,385 cells",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const finding = yield* builtFindingOf(one(sheet(`<row r="1">${Str.repeat(16_385)(cell)}</row>`)), big)
      expect(finding).toMatchObject({ kind: "LimitExceeded", limit: "Columns", path: "xl/worksheets/sheet1.xml" })
    })
  )

  it.effect(
    "accepts the caller's column cap and refuses the next column",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead | XlsxParseError> {
      const limits = { maxColumns: 2 }
      const bytes = yield* workbook(one(sheet('<row r="1"><c r="B1"><v>1</v></c></row>')))
      const found = yield* Xlsx.parse(bytes, XlsxReadOptions.make({ limits: XlsxLimits.make(limits) }))
      expect(found.workbook.sheets[0].rows).toMatchObject([
        { cells: [{ column: 1, value: { kind: "Number", value: 1 } }] }
      ])
      const beyond = yield* builtFindingOf(one(sheet('<row r="1"><c r="C1"><v>1</v></c></row>')), limits)
      expect(beyond).toMatchObject({ kind: "LimitExceeded", limit: "Columns", path: "xl/worksheets/sheet1.xml" })
    })
  )

  it.effect(
    "more shared text entries than the cap",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const table = `<sst xmlns="x">${Str.repeat(11)("<si><t>a</t></si>")}</sst>`
      const finding = yield* builtFindingOf(
        { ...one(sheet("")), sharedStrings: table },
        { ...big, maxSharedStrings: 10 }
      )
      expect(finding).toMatchObject({ kind: "LimitExceeded", limit: "SharedStrings", path: "xl/sharedStrings.xml" })
    })
  )

  it.effect(
    "XML nested deeper than any workbook is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const deep = `${Str.repeat(5000)("<a>")}${Str.repeat(5000)("</a>")}`
      const finding = yield* builtFindingOf(one(`<worksheet>${deep}</worksheet>`), big)
      expect(finding).toMatchObject({ kind: "LimitExceeded", limit: "Xml", path: "xl/worksheets/sheet1.xml" })
    })
  )

  it.effect(
    "a DOCTYPE with entities, which are never expanded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const bomb =
        '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;">' +
        '<!ENTITY xxe SYSTEM "file:///etc/passwd">]>' +
        '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>&lol2;&xxe;</t></is></c></row></sheetData></worksheet>'
      const finding = yield* builtFindingOf(one(bomb), big)
      expect(finding).toMatchObject({ kind: "DamagedXml", path: "xl/worksheets/sheet1.xml" })
    })
  )

  it.effect(
    "XML that is not well-formed, with where",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const finding = yield* builtFindingOf(
        one('<worksheet><sheetData>\n<row r="1"><c></row></sheetData></worksheet>'),
        big
      )
      expect(finding).toMatchObject({ kind: "DamagedXml", path: "xl/worksheets/sheet1.xml", line: 2 })
    })
  )

  it.effect(
    "reports empty metadata and validates trailing content after a metadata root",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const base = one(sheet('<row r="1"><c r="A1"><v>1</v></c></row>'))
      const empty = yield* builtFindingOf({ ...base, styles: "" }, big)
      expect(empty).toMatchObject({
        kind: "DamagedXml",
        path: "xl/styles.xml",
        line: 1,
        column: 1,
        reason: "no root element at line 1, column 1"
      })
      const trailing = yield* builtFindingOf({ ...base, styles: "<styleSheet/>\n<" }, big)
      expect(trailing).toMatchObject({ kind: "DamagedXml", path: "xl/styles.xml" })
    })
  )

  it.effect(
    "one path twice in the archive",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const parts = yield* partsOf(one(sheet('<row r="1"><c r="A1"><v>1</v></c></row>')))
      const bytes = yield* archive([
        ...parts,
        ["xl/worksheets/sheet1.xml", sheet('<row r="1"><c r="A1"><v>2</v></c></row>')]
      ])
      const finding = yield* findingOf(bytes, big)
      expect(finding).toMatchObject({ kind: "DuplicatePart", path: "xl/worksheets/sheet1.xml" })
    })
  )

  // The reader goes through the entries in order and checks each against its checksum, so a cut inside an entry
  // is a typed failure. A cut after the last entry, inside the directory that follows them, loses nothing the
  // reader uses: such a file reads, to the very values of the whole file, and never to anything else.
  it.effect(
    "a file cut short at every hundredth byte",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead | XlsxParseError> {
      const bytes = yield* workbook(one(sheet('<row r="1"><c r="A1"><v>1</v></c></row>')))
      const whole = yield* Xlsx.parse(bytes, XlsxReadOptions.default)
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      const endRecord = bytes.length - 22
      expect(view.getUint32(endRecord, true)).toBe(0x06054b50)
      const directory = view.getUint32(endRecord + 16, true)
      expect(view.getUint32(directory, true)).toBe(0x02014b50)
      const clipped = yield* Xlsx.parse(bytes.subarray(0, directory + 8), XlsxReadOptions.default)
      expect(clipped.workbook).toEqual(whole.workbook)

      // Follow the directory to the workbook part so the cut leaves the workbook's local filename intact.
      let lastEntry = directory
      for (let i = 1; i < view.getUint16(endRecord + 10, true); i += 1) {
        lastEntry +=
          46 +
          view.getUint16(lastEntry + 28, true) +
          view.getUint16(lastEntry + 30, true) +
          view.getUint16(lastEntry + 32, true)
      }
      const local = view.getUint32(lastEntry + 42, true)
      const body = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      const broken = yield* findingOf(bytes.subarray(0, body + 1), big)
      expect(broken).toMatchObject({ kind: "DamagedArchive" })
      const cuts = A.filter(A.range(1, Math.floor(bytes.length / 100)), (n) => n * 100 < bytes.length)
      const kinds = A.map(cuts, (n) => {
        const found = Xlsx.parseResult(bytes.subarray(0, n * 100), XlsxReadOptions.default)
        return Result.match(found, {
          onFailure: (error) => error.fatal.finding.kind,
          onSuccess: (read) => {
            expect(read.workbook).toEqual(whole.workbook)
            return "read"
          }
        })
      })
      expect(cuts.length).toBeGreaterThan(10)
      expect(A.filter(kinds, (kind) => kind !== "read").length).toBeGreaterThan(cuts.length / 2)
      expect(
        A.every(
          kinds,
          (kind) => kind === "read" || kind === "NotAWorkbook" || kind === "DamagedArchive" || kind === "MissingPart"
        )
      ).toBe(true)
    })
  )

  it.effect(
    "checks the checksum even for a complete part the workbook does not use",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | XlsxRead | XlsxParseError | Cause.NoSuchElementError
    > {
      const extra = "checksum-marker"
      const parts = yield* partsOf({
        ...one(sheet('<row r="1"><c r="A1"><v>1</v></c></row>')),
        extra: [["extra.dat", extra]]
      })
      const bytes = yield* storedArchive(parts)
      const intact = yield* Xlsx.parse(bytes, XlsxReadOptions.default)
      expect(intact.workbook.sheets[0].rows).toMatchObject([{ cells: [{ value: { kind: "Number", value: 1 } }] }])

      const text = new TextDecoder("latin1").decode(bytes)
      const body = yield* Effect.fromOption(Str.indexOf(extra)(text))
      bytes.set(new Uint8Array([0]), body)
      const finding = yield* findingOf(bytes, big)
      expect(finding).toMatchObject({ kind: "DamagedArchive", damage: "Checksum" })
    })
  )

  it.effect(
    "an encrypted entry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | XlsxRead> {
      const bytes = yield* workbook(one(sheet("")))
      // Bit 0 of the general purpose flags of the first local header says the entry is encrypted.
      const marked = new Uint8Array(bytes)
      const flags = marked[6]
      assertDefined(flags)
      marked[6] = flags | 1
      const finding = yield* findingOf(marked, big)
      expect(finding).toMatchObject({ kind: "DamagedArchive", damage: "Unsupported" })
    })
  )

  it.effect(
    "bytes that are no archive at all",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, XlsxRead> {
      const finding = yield* findingOf(new TextEncoder().encode("SKU,Name\nA-1,Bolt\n"), big)
      expect(finding).toMatchObject({ kind: "NotAWorkbook", container: "NotAnArchive" })
      const garbage = yield* findingOf(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6, 7, 8, 9]), big)
      expect(garbage).toMatchObject({ kind: "NotAWorkbook", container: "OtherZip" })
    })
  )
})
