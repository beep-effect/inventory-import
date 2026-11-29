/**
 * Observable CSV behavior at the codec, parser and streaming boundaries.
 *
 * @packageDocumentation
 */
import { Csv } from "@beep/csv/Csv"
import {
  CsvFatal,
  CsvWarning,
  DuplicateHeader,
  EmptyHeader,
  InvalidUtf8,
  MixedTerminators,
  RaggedRecord,
  StrayQuote,
  TextAfterClosingQuote
} from "@beep/csv/CsvDiagnostic"
import { CsvParseError } from "@beep/csv/CsvError"
import {
  CsvCodecOptions,
  CsvDetectDelimiter,
  CsvFixedDelimiter,
  CsvFixedEncoding,
  CsvReadOptions,
  CsvTerminator,
  CsvWriteOptions
} from "@beep/csv/CsvOptions"
import { CsvTextSpan } from "@beep/csv/CsvPosition"
import {
  CsvDelimiterDetected,
  CsvDelimiterFallback,
  CsvDelimiterFromSepLine,
  CsvDelimiterGiven,
  CsvEncodingFallback,
  CsvEncodingFromBom,
  CsvEncodingGiven,
  CsvSource,
  CsvRead
} from "@beep/csv/CsvRead"
import { CsvTable } from "@beep/csv/CsvTable"
import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import { toHeaderRows } from "../src/internal/header.ts"
import { $CsvId } from "../src/internal/identity.ts"

const $I = $CsvId.create("test/Csv.behavior")

const comma = CsvFixedDelimiter.make({ delimiter: "," })
const fixed = CsvReadOptions.make({ delimiter: comma })
const encoder = new TextEncoder()

describe("byte input", () => {
  const utf16le = Uint8Array.of(0xff, 0xfe, 0xe9, 0, 0x2c, 0, 0x62, 0)
  const utf16be = Uint8Array.of(0xfe, 0xff, 0, 0xe9, 0, 0x2c, 0, 0x62)
  const windows1252 = Uint8Array.of(0x61, 0x2c, 0x80)
  const fixedWindows = CsvReadOptions.make({
    delimiter: comma,
    encoding: CsvFixedEncoding.make({ encoding: "windows-1252" })
  })
  const fixedUtf8 = CsvReadOptions.make({ delimiter: comma, encoding: CsvFixedEncoding.make({ encoding: "utf-8" }) })
  const badUtf8 = [CsvFatal.make({ finding: InvalidUtf8.make({ byteOffset: 2 }) })] as const

  for (const [name, bytes, options, records, encoding] of [
    ["UTF-16LE BOM", utf16le, fixed, [["é", "b"]], CsvEncodingFromBom.make({ encoding: "utf-16le" })],
    ["UTF-16BE BOM", utf16be, fixed, [["é", "b"]], CsvEncodingFromBom.make({ encoding: "utf-16be" })],
    ["UTF-8 BOM", encoder.encode("\uFEFFé,b"), fixed, [["é", "b"]], CsvEncodingFromBom.make({ encoding: "utf-8" })],
    ["automatic Windows-1252", windows1252, fixed, [["a", "€"]], CsvEncodingFallback.make({ firstInvalidByte: 2 })],
    [
      "fixed Windows-1252",
      windows1252,
      fixedWindows,
      [["a", "€"]],
      CsvEncodingGiven.make({ encoding: "windows-1252", bom: false })
    ]
  ] as const) {
    it(name, () => {
      const read = Csv.parseBytesResult(bytes, options)
      assertSuccess(
        Result.map(read, (value) => value.table.records),
        records
      )
      assertSuccess(
        Result.map(read, (value) =>
          CsvSource.match(value.source, { bytes: (source) => source.encoding, text: () => null })
        ),
        encoding
      )
    })
  }

  it("accepts Windows-1252 only for given encoding provenance", () => {
    expect(S.is(CsvEncodingFromBom)({ how: "bom", encoding: "windows-1252" })).toBe(false)
    expect(S.is(CsvEncodingGiven)({ how: "given", encoding: "windows-1252", bom: false })).toBe(true)
  })

  it("reports the byte offset after an ASCII prefix in fixed UTF-8", () => {
    const read = Csv.parseBytesResult(Uint8Array.of(0x61, 0x2c, 0xc2, 0x61), fixedUtf8)
    assertFailure(
      Result.mapError(read, (error) => error.diagnostics),
      badUtf8
    )
  })

  it.effect(
    "keeps the invalid offset when EOF flushes incomplete UTF-8",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const bytes = Uint8Array.of(0x61, 0x2c, 0xf0, 0x9f)
      for (const options of [fixed, fixedUtf8]) {
        const read = yield* Stream.fromIterable([bytes.subarray(0, 2), bytes.subarray(2)], { chunkSize: 1 }).pipe(
          Stream.pipeThroughChannel(Csv.decode(options)),
          Stream.runCollect,
          Effect.result
        )
        assertFailure(
          Result.mapError(read, (error) => error.diagnostics),
          badUtf8
        )
      }
    })
  )

  it.effect(
    "flushes buffered detection and preserves a live fixed decoder across pulls",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const fixedUtf16 = CsvReadOptions.make({
        delimiter: comma,
        encoding: CsvFixedEncoding.make({ encoding: "utf-16le" })
      })
      const splitUtf16 = [utf16le.subarray(0, 3), utf16le.subarray(3)]
      for (const [input, options, records] of [
        [splitUtf16, fixed, [["é", "b"]]],
        [[windows1252], fixed, [["a", "€"]]],
        [splitUtf16, fixedUtf16, [["é", "b"]]],
        [[], fixed, []],
        [[], fixedUtf8, []],
        [[], fixedUtf16, []]
      ] as const) {
        const slices = yield* Stream.fromIterable(input, { chunkSize: 1 }).pipe(
          Stream.pipeThroughChannel(Csv.decode(options)),
          Stream.runCollect
        )
        expect(A.map(slices, (slice) => slice.cells)).toEqual(records)
      }
    })
  )
})

describe("delimiter selection", () => {
  it.effect(
    "honors the Excel separator hint only when enabled",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const text = "sep=;\na;b\nc;d"
      const enabled = yield* Csv.parse(text, CsvReadOptions.make({ delimiter: comma, excelSepHint: true }))
      const disabled = yield* Csv.parse(text, fixed)
      expect(enabled.table.records).toEqual([
        ["a", "b"],
        ["c", "d"]
      ])
      expect(enabled.delimiter).toEqual(CsvDelimiterFromSepLine.make({ delimiter: ";" }))
      expect(disabled.table.records).toEqual([["sep=;"], ["a;b"], ["c;d"]])
      expect(disabled.delimiter).toEqual(CsvDelimiterGiven.make({ delimiter: "," }))
    })
  )

  it.effect(
    "uses width consistency, candidate order on ties, and comma on fallback",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const semicolonFirst = CsvReadOptions.make({ delimiter: CsvDetectDelimiter.make({ candidates: [";", ","] }) })
      const commaFirst = CsvReadOptions.make({ delimiter: CsvDetectDelimiter.make({ candidates: [",", ";"] }) })
      for (const [text, options, delimiter, records] of [
        [
          "a,b,c;x\nd,e;y\nf,g,h;z",
          commaFirst,
          CsvDelimiterDetected.make({ delimiter: ";" }),
          [
            ["a,b,c", "x"],
            ["d,e", "y"],
            ["f,g,h", "z"]
          ]
        ],
        [
          "a,b;x\nc,d;y",
          semicolonFirst,
          CsvDelimiterDetected.make({ delimiter: ";" }),
          [
            ["a,b", "x"],
            ["c,d", "y"]
          ]
        ],
        [
          "a,b;x\nc,d;y",
          commaFirst,
          CsvDelimiterDetected.make({ delimiter: "," }),
          [
            ["a", "b;x"],
            ["c", "d;y"]
          ]
        ],
        ["a\nb", semicolonFirst, CsvDelimiterFallback.make({}), [["a"], ["b"]]]
      ] as const) {
        const read = yield* Csv.parse(text, options)
        expect(read.delimiter).toEqual(delimiter)
        expect(read.table.records).toEqual(records)
      }
    })
  )
})

describe("parser policies", () => {
  it.effect(
    "warns in record order and pads only short records",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const text = "a,b\nc\nd,e,f"
      const short = RaggedRecord.make({
        record: 1,
        expected: 2,
        actual: 1,
        at: CsvTextSpan.make({ offset: 4, length: 2, line: 1, character: 0 })
      })
      const long = RaggedRecord.make({
        record: 2,
        expected: 2,
        actual: 3,
        at: CsvTextSpan.make({ offset: 6, length: 5, line: 2, character: 0 })
      })
      for (const [ragged, row] of [
        ["keep", ["c"]],
        ["pad", ["c", ""]]
      ] as const) {
        const read = yield* Csv.parse(text, CsvReadOptions.make({ delimiter: comma, ragged }))
        expect(read.table.records).toEqual([["a", "b"], row, ["d", "e", "f"]])
        expect(CsvRead.warnings(read)).toEqual([
          CsvWarning.make({ finding: short }),
          CsvWarning.make({ finding: long })
        ])
      }
    })
  )

  it("rejects both shorter and longer records with fatal width counts", () => {
    const options = CsvReadOptions.make({ delimiter: comma, ragged: "reject" })
    for (const [text, actual, length] of [
      ["a,b\nc", 1, 1],
      ["a,b\nc,d,e", 3, 5]
    ] as const) {
      const read = Csv.parseResult(text, options)
      assertFailure(
        Result.mapError(read, (error) => error.diagnostics),
        [
          CsvFatal.make({
            finding: RaggedRecord.make({
              record: 1,
              expected: 2,
              actual,
              at: CsvTextSpan.make({ offset: 4, length, line: 1, character: 0 })
            })
          })
        ]
      )
    }
  })

  it.effect(
    "skips bare blank lines while retaining quoted empty cells and pairs of empty cells",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const read = yield* Csv.parse('\n""\n,', CsvReadOptions.make({ delimiter: comma, blankLines: "skip" }))
      expect(read.table.records).toEqual([[""], ["", ""]])
    })
  )

  it.effect(
    "trims unquoted and quoted cells according to the trim option",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      for (const [trim, cells] of [
        ["none", [" a ", " b "]],
        ["unquoted", ["a", " b "]],
        ["all", ["a", "b"]]
      ] as const) {
        const read = yield* Csv.parse(' a ," b "', CsvReadOptions.make({ delimiter: comma, trim }))
        expect(read.table.records).toEqual([cells])
      }
    })
  )

  it.effect(
    "recovers from misplaced quotes with exact warnings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const stray = yield* Csv.parse('a"b,c', fixed)
      expect(stray.table.records).toEqual([['a"b', "c"]])
      expect(CsvRead.warnings(stray)).toEqual([
        CsvWarning.make({
          finding: StrayQuote.make({
            record: 0,
            field: 0,
            at: CsvTextSpan.make({ offset: 1, length: 1, line: 0, character: 1 })
          })
        })
      ])
      const after = yield* Csv.parse('"a"x",b', fixed)
      expect(after.table.records).toEqual([['a"x', "b"]])
      expect(CsvRead.warnings(after)).toEqual([
        CsvWarning.make({
          finding: TextAfterClosingQuote.make({
            record: 0,
            field: 0,
            at: CsvTextSpan.make({ offset: 3, length: 1, line: 0, character: 3 })
          })
        })
      ])
    })
  )

  it.effect(
    "warns once on the first pair of distinct record endings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const read = yield* Csv.parse("a\nb\r\nc\rd", fixed)
      expect(read.table.records).toEqual([["a"], ["b"], ["c"], ["d"]])
      expect(CsvRead.warnings(read)).toEqual([
        CsvWarning.make({
          finding: MixedTerminators.make({
            first: "LF",
            other: "CRLF",
            at: CsvTextSpan.make({ offset: 2, length: 3, line: 1, character: 0 })
          })
        })
      ])
    })
  )
})

describe("header view", () => {
  const codec = Csv.recordsFromString(CsvCodecOptions.default)
  const duplicate = CsvFatal.make({ finding: DuplicateHeader.make({ name: "SKU", field: 1, firstField: 0 }) })

  it("reports empty and repeated headings in column order", () => {
    const text = 'SKU,"",SKU,,SKU\na,b,c,d,e'
    const diagnostics = [
      CsvFatal.make({ finding: EmptyHeader.make({ field: 1 }) }),
      CsvFatal.make({ finding: DuplicateHeader.make({ name: "SKU", field: 2, firstField: 0 }) }),
      CsvFatal.make({ finding: EmptyHeader.make({ field: 3 }) }),
      CsvFatal.make({ finding: DuplicateHeader.make({ name: "SKU", field: 4, firstField: 0 }) })
    ] as const
    assertFailure(toHeaderRows({ records: [["SKU", "", "SKU", "", "SKU"]] }), diagnostics)
    const decode = S.decodeUnknownResult(codec)
    assertFailure(
      Result.mapError(decode(text), (error) => error.message),
      "CSV parse failed: heading 2 is empty"
    )
    assertFailure(
      Result.mapError(decode("SKU,SKU\na,b"), (error) => error.message),
      'CSV parse failed: heading 2 repeats "SKU" from heading 1'
    )
  })

  it("projects a wide header of distinct headings", () => {
    const headings = A.makeBy(100_000, (index) => `field${index}`)
    const rows = toHeaderRows({ records: [headings, ["first"]] })
    assertSuccess(
      Result.map(rows, (values) => A.map(values, (row) => [R.keys(row).length, row["field0"], row["field99999"]])),
      [[100_000, "first", ""]]
    )
  })

  it.effect(
    "fills missing cells, ignores extra cells and keeps special headings as own keys",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const rows = yield* S.decodeEffect(codec)("SKU,Qty\na\nb,2,extra")
      expect(rows).toEqual([
        { SKU: "a", Qty: "" },
        { SKU: "b", Qty: "2" }
      ])
      const special = yield* S.decodeEffect(codec)("__proto__, \na,b")
      expect(special).toEqual([{ ["__proto__"]: "a", " ": "b" }])
    })
  )

  it.effect(
    "encodes sparse rows in the first row's heading order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(codec)([
        { Qty: "2", SKU: "a" },
        { SKU: "b", Extra: "ignored" }
      ])
      expect(encoded).toBe("Qty,SKU\r\n2,a\r\n,b\r\n")
    })
  )

  it.effect(
    "distinguishes repeated headers from invalid quantities",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      class Quantity extends S.Opaque<Quantity, { readonly brand: unique symbol }>()(
        S.Struct({ SKU: S.String, Qty: S.FiniteFromString }).pipe(
          $I.annoteSchema("Quantity", { description: "A stock code and quantity read from CSV" })
        )
      ) {}
      const decode = Csv.decodeSchema(Quantity)(fixed)
      const badHeader = yield* Stream.make(encoder.encode("SKU,SKU\na,1")).pipe(
        Stream.pipeThroughChannel(decode),
        Stream.runCollect,
        Effect.result
      )
      const badQty = yield* Stream.make(encoder.encode("SKU,Qty\na,bad")).pipe(
        Stream.pipeThroughChannel(decode),
        Stream.runCollect,
        Effect.result
      )
      assertFailure(
        Result.mapError(badHeader, (error) => (S.is(CsvParseError)(error) ? error.diagnostics : error)),
        [duplicate]
      )
      assertFailure(
        Result.mapError(badQty, (error) => (S.isSchemaError(error) ? "schema error" : error)),
        "schema error"
      )
    })
  )
})

describe("canonical writing", () => {
  it.effect(
    "writes exact text and bytes across batches, including BOM, quotes, formula guard and final ending",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const table = CsvTable.make({
        records: [
          ["=1+1", "café"],
          ["normal", "😀"]
        ]
      })
      const endTexts = { CRLF: "\r\n", LF: "\n" }
      for (const terminator of CsvTerminator.literals) {
        const end = endTexts[terminator]
        for (const [finalTerminator, bom] of [
          [false, false],
          [false, true],
          [true, false],
          [true, true]
        ] as const) {
          const write = CsvWriteOptions.make({
            terminator,
            finalTerminator,
            bom,
            formulaGuard: "apostrophe",
            quoteStyle: "always"
          })
          const mark = bom ? "\uFEFF" : ""
          const output = `${mark}"'=1+1","café"${end}"normal","😀"${finalTerminator ? end : ""}`
          const source = Stream.fromIterable(table.records, { chunkSize: 1 })
          const options = CsvCodecOptions.make({ write })
          const text = yield* S.encodeEffect(Csv.fromString(options))(table)
          const bytes = yield* S.encodeEffect(Csv.fromBytes(options))(table)
          const streamed = yield* source.pipe(Stream.pipeThroughChannel(Csv.encodeString(write)), Stream.runCollect)
          const streamedBytes = yield* source.pipe(Stream.pipeThroughChannel(Csv.encode(write)), Stream.runCollect)
          expect(text).toBe(output)
          expect(A.join(streamed, "")).toBe(output)
          expect(bytes).toEqual(encoder.encode(output))
          expect(Uint8Array.from(A.flatMap(streamedBytes, (chunk) => A.fromIterable(chunk)))).toEqual(bytes)

          const empty = CsvTable.make({ records: [] })
          const emptyText = yield* Stream.fromIterable(empty.records).pipe(
            Stream.pipeThroughChannel(Csv.encodeString(write)),
            Stream.runCollect
          )
          const emptyBytes = yield* Stream.fromIterable(empty.records).pipe(
            Stream.pipeThroughChannel(Csv.encode(write)),
            Stream.runCollect
          )
          expect(Csv.stringify(empty, write)).toBe(mark)
          expect(Csv.stringifyBytes(empty, write)).toEqual(encoder.encode(mark))
          expect(emptyText).toEqual([])
          expect(emptyBytes).toEqual([])
        }
      }
    })
  )

  it("quotes a singleton empty record and preserves two empty cells", () => {
    const table = CsvTable.make({ records: [[""], ["", ""]] })
    expect(Csv.stringify(table, CsvWriteOptions.make({ terminator: "LF" }))).toBe('""\n,\n')
    const writeOptions = S.decodeUnknownOption(CsvWriteOptions)
    assertNone(writeOptions({ terminator: "CR" }))
    assertNone(writeOptions({ terminator: "EndOfInput" }))
  })
})
