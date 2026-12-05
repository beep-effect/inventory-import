/**
 * Observable CSV behavior at the codec and parser boundaries.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Csv from "@beep/csv/Csv"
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
  CsvDelimiter,
  CsvDetectDelimiter,
  CsvFixedDelimiter,
  CsvFixedEncoding,
  CsvReadOptions,
  CsvTerminator,
  CsvWriteOptions
} from "@beep/csv/CsvOptions"
import { CsvTextSpan } from "@beep/csv/CsvPosition"
import {
  CsvClean,
  CsvDelimiterDetected,
  CsvDelimiterFallback,
  CsvDelimiterFromSepLine,
  CsvDelimiterGiven,
  CsvEncodingFallback,
  CsvEncodingFromBom,
  CsvEncodingGiven,
  CsvFromText,
  CsvNoted,
  CsvRead,
  CsvSource
} from "@beep/csv/CsvRead"
import { CsvTable, MAX_FIELDS } from "@beep/csv/CsvTable"

import { toHeaderRows } from "../src/internal/header.ts"
import { $I } from "../src/internal/identity.ts"
import { MachineConfig } from "../src/internal/machine.ts"

const comma = CsvFixedDelimiter.make({ delimiter: "," })
const fixed = CsvReadOptions.make({ delimiter: comma })
const encoder = new TextEncoder()

class Row extends S.Opaque<Row, { readonly brand: unique symbol }>()(
  S.Struct({
    SKU: S.String.annotateKey({ description: "The stock code" }),
    Qty: S.FiniteFromString.annotateKey({ description: "The quantity decoded from the CSV cell" })
  }).pipe($I.annotate("Row", { description: "A stock code and its decoded quantity" }))
) {}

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
  const malformed = Uint8Array.of(0x61, 0x2c, 0xc2, 0x61)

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
          CsvSource.match(value.source, { Bytes: (source) => source.encoding, Text: () => null })
        ),
        encoding
      )
    })
  }

  it("accepts Windows-1252 only for given encoding provenance", () => {
    expect(S.is(CsvEncodingFromBom)({ how: "Bom", encoding: "windows-1252" })).toBe(false)
    expect(S.is(CsvEncodingGiven)({ how: "Given", encoding: "windows-1252", bom: false })).toBe(true)
  })

  it("reports the byte offset after an ASCII prefix in fixed UTF-8", () => {
    const read = Csv.parseBytesResult(malformed, fixedUtf8)
    assertFailure(
      Result.mapError(read, (error) => error.diagnostics),
      badUtf8
    )
  })

  for (const [name, bytes] of [
    ["unexpected continuation", Uint8Array.of(0x61, 0x2c, 0x80)],
    ["invalid two-byte lead", Uint8Array.of(0x61, 0x2c, 0xc1, 0xbf)],
    ["overlong four-byte encoding", Uint8Array.of(0x61, 0x2c, 0xf0, 0x8f, 0xbf, 0xbf)],
    ["invalid four-byte lead", Uint8Array.of(0x61, 0x2c, 0xf5, 0x80, 0x80, 0x80)],
    ["non-continuation at the end", Uint8Array.of(0x61, 0x2c, 0xf0, 0x90, 0x80, 0x41)],
    ["overlong encoding", Uint8Array.of(0x61, 0x2c, 0xe0, 0x80, 0x80)],
    ["surrogate code point", Uint8Array.of(0x61, 0x2c, 0xed, 0xa0, 0x80)],
    ["code point above Unicode's maximum", Uint8Array.of(0x61, 0x2c, 0xf4, 0x90, 0x80, 0x80)]
  ] as const) {
    it(`rejects ${name} in fixed UTF-8 and falls back in auto mode`, () => {
      assertFailure(
        Result.mapError(Csv.parseBytesResult(bytes, fixedUtf8), (error) => error.diagnostics),
        badUtf8
      )
      assertSuccess(
        Result.map(Csv.parseBytesResult(bytes, fixed), (read) =>
          CsvSource.match(read.source, { Bytes: (source) => source.encoding, Text: () => null })
        ),
        CsvEncodingFallback.make({ firstInvalidByte: 2 })
      )
    })
  }

  it.effect(
    "detects a UTF-16 BOM and preserves UTF-8 failure messages through the byte codec",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const table = yield* S.decodeEffect(Csv.fromBytes(CsvCodecOptions.make({ read: fixed })))(utf16le)
      expect(table).toEqual(CsvTable.make({ records: [["é", "b"]] }))
      const failure = yield* S.decodeEffect(Csv.fromBytes(CsvCodecOptions.make({ read: fixedUtf8 })))(malformed).pipe(
        Effect.result
      )
      assertFailure(
        Result.mapError(failure, (error) => error.message),
        "CSV parse failed: the bytes are not UTF-8 from byte 2"
      )
    })
  )

  it("accepts the scalars on both sides of each restricted UTF-8 byte range", () => {
    const text = String.fromCodePoint(0x7f, 0x80, 0x7ff, 0x800, 0xd7ff, 0xe000, 0xffff, 0x10000, 0x10ffff)
    assertSuccess(
      Result.map(Csv.parseBytesResult(encoder.encode(text), fixedUtf8), (read) => read.table.records),
      [[text]]
    )
  })

  it("keeps the invalid offset when fixed UTF-8 ends inside a character", () => {
    const read = Csv.parseBytesResult(Uint8Array.of(0x61, 0x2c, 0xf0, 0x9f), fixedUtf8)
    assertFailure(
      Result.mapError(read, (error) => error.diagnostics),
      badUtf8
    )
  })

  it("reads UTF-16 and Windows-1252 bytes, a trailing half character and an empty file", () => {
    const fixedUtf16 = CsvReadOptions.make({
      delimiter: comma,
      encoding: CsvFixedEncoding.make({ encoding: "utf-16le" })
    })
    for (const [bytes, options, records] of [
      [utf16le, fixed, [["é", "b"]]],
      [windows1252, fixed, [["a", "€"]]],
      [utf16le, fixedUtf16, [["é", "b"]]],
      [Uint8Array.of(0x61, 0x00, 0x2c, 0x00, 0xe9), fixedUtf16, [["a", "\uFFFD"]]],
      [new Uint8Array(0), fixed, []],
      [new Uint8Array(0), fixedUtf8, []],
      [new Uint8Array(0), fixedUtf16, []]
    ] as const) {
      assertSuccess(
        Result.map(Csv.parseBytesResult(bytes, options), (read) => read.table.records),
        records
      )
    }
  })
})

describe("delimiter selection", () => {
  it.effect(
    "honors the Excel separator hint only when enabled",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const withHint = CsvReadOptions.make({ delimiter: comma, excelSepHint: true })
      for (const delimiter of CsvDelimiter.literals) {
        for (const ending of ["\n", "\r\n", "\r"]) {
          const enabled = yield* Csv.parse(`sep=${delimiter}${ending}a${delimiter}b`, withHint)
          expect(enabled.table.records).toEqual([["a", "b"]])
          expect(enabled.delimiter).toEqual(CsvDelimiterFromSepLine.make({ delimiter }))
        }
      }
      for (const unsupported of ["!", ";;"]) {
        const enabled = yield* Csv.parse(`sep=${unsupported}\na,b`, withHint)
        expect(enabled.table.records).toEqual([[`sep=${unsupported}`], ["a", "b"]])
        expect(enabled.delimiter).toEqual(CsvDelimiterGiven.make({ delimiter: "," }))
      }
      const disabled = yield* Csv.parse("sep=;\na;b\nc;d", fixed)
      expect(disabled.table.records).toEqual([["sep=;"], ["a;b"], ["c;d"]])
      expect(disabled.delimiter).toEqual(CsvDelimiterGiven.make({ delimiter: "," }))
    })
  )

  it.effect(
    "ranks delimiters from the first ten records",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const options = CsvReadOptions.make({ delimiter: CsvDetectDelimiter.make({ candidates: [";", ","] }) })
      const read = yield* Csv.parse(Str.repeat(10)("a,b;c\n") + "a,b;c;d", options)
      expect(read.delimiter).toEqual(CsvDelimiterDetected.make({ delimiter: ";" }))
      expect(read.table.records[10]).toEqual(["a,b", "c", "d"])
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
        ["a\nb", semicolonFirst, CsvDelimiterFallback.make({}), [["a"], ["b"]]],
        [
          "a;b;c,d\nx;y;z,w",
          commaFirst,
          CsvDelimiterDetected.make({ delimiter: ";" }),
          [
            ["a", "b", "c,d"],
            ["x", "y", "z,w"]
          ]
        ],
        [
          "a;b\nc;d",
          commaFirst,
          CsvDelimiterDetected.make({ delimiter: ";" }),
          [
            ["a", "b"],
            ["c", "d"]
          ]
        ],
        ["a;b\nc;d\n", commaFirst, CsvDelimiterFallback.make({}), [["a;b"], ["c;d"]]]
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
    "includes the clean outcome in the read and its encoded form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError | S.SchemaError> {
      const read = yield* Csv.parse("a,b", fixed)
      expect(read).toEqual(
        CsvRead.make({
          table: CsvTable.make({ records: [["a", "b"]] }),
          delimiter: CsvDelimiterGiven.make({ delimiter: "," }),
          source: CsvFromText.make({ bom: false }),
          outcome: CsvClean.make({})
        })
      )
      expect((yield* S.encodeEffect(CsvRead)(read)).outcome).toEqual({ outcome: "Clean" })
    })
  )

  it("reports zero-based ragged record indexes in file order", () => {
    expect(CsvTable.ragged(CsvTable.make({ records: [] }))).toEqual([])
    expect(CsvTable.ragged(CsvTable.make({ records: [["a"], ["b"]] }))).toEqual([])
    expect(CsvTable.ragged(CsvTable.make({ records: [["a", "b"], ["c"], ["d", "e"], ["f", "g", "h"]] }))).toEqual([
      1, 3
    ])
  })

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
        ["Keep", ["c"]],
        ["Pad", ["c", ""]]
      ] as const) {
        const read = yield* Csv.parse(text, CsvReadOptions.make({ delimiter: comma, ragged }))
        const warnings = [CsvWarning.make({ finding: short }), CsvWarning.make({ finding: long })] as const
        expect(read).toEqual(
          CsvRead.make({
            table: CsvTable.make({ records: [["a", "b"], row, ["d", "e", "f"]] }),
            delimiter: CsvDelimiterGiven.make({ delimiter: "," }),
            source: CsvFromText.make({ bom: false }),
            outcome: CsvNoted.make({ warnings })
          })
        )
        expect(CsvRead.warnings(read)).toEqual(warnings)
      }
    })
  )

  it("rejects both shorter and longer records with fatal width counts", () => {
    const options = CsvReadOptions.make({ delimiter: comma, ragged: "Reject" })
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
      const read = yield* Csv.parse('\n""\n,', CsvReadOptions.make({ delimiter: comma, blankLines: "Skip" }))
      expect(read.table.records).toEqual([[""], ["", ""]])
    })
  )

  it("retains a quoted empty cell split across pieces and skips the following bare blank line", () => {
    const options = CsvReadOptions.make({ delimiter: comma, blankLines: "Skip" })
    const read = Csv.parseBytesInPiecesResult(encoder.encode('""\n\n'), {
      options,
      pieceChars: 1,
      onPiece: dual(3, (_records: number, _charsRead: number, _charsTotal: number): void => {})
    })
    assertSuccess(
      Result.map(read, (value) => value.table.records),
      [[""]]
    )
  })

  it.effect(
    "trims unquoted and quoted cells according to the trim option",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      for (const [trim, cells] of [
        ["None", [" a ", " b "]],
        ["Unquoted", ["a", " b "]],
        ["All", ["a", "b"]]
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
    "drops spaces after a closing quote at delimiters, line breaks and EOF only in lenient mode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const finding = TextAfterClosingQuote.make({
        record: 0,
        field: 0,
        at: CsvTextSpan.make({ offset: 5, length: 1, line: 0, character: 5 })
      })
      const strict = CsvReadOptions.make({ delimiter: comma, quotes: "Strict" })
      for (const [text, records] of [
        ['"a"  ,b', [["a", "b"]]],
        ['"a"  \nb', [["a"], ["b"]]],
        ['"a"  ', [["a"]]]
      ] as const) {
        const lenient = yield* Csv.parse(text, fixed)
        expect(lenient.table.records).toEqual(records)
        expect(CsvRead.warnings(lenient)).toEqual([])
        assertFailure(
          Result.mapError(Csv.parseResult(text, strict), (error) => error.diagnostics),
          [CsvFatal.make({ finding })]
        )
      }
      for (const [text, cell] of [
        ['"a"  x",b', 'a"  x'],
        ['"a"  ",b', 'a"  ']
      ] as const) {
        const resumed = yield* Csv.parse(text, fixed)
        expect(resumed.table.records).toEqual([[cell, "b"]])
        expect(CsvRead.warnings(resumed)).toEqual([CsvWarning.make({ finding })])
      }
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
            first: "Lf",
            other: "Crlf",
            at: CsvTextSpan.make({ offset: 2, length: 3, line: 1, character: 0 })
          })
        })
      ])
    })
  )
})

describe("header view", () => {
  const codec = Csv.recordsFromString(CsvCodecOptions.default)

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
      const rows = yield* S.decodeEffect(codec)("SKU,Qty\na\nb,2,extra\nc,")
      expect(rows).toEqual([
        { SKU: "a", Qty: "" },
        { SKU: "b", Qty: "2" },
        { SKU: "c", Qty: "" }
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
        { SKU: "b", Extra: "ignored" },
        { SKU: "c", Qty: "" }
      ])
      expect(encoded).toBe("Qty,SKU\r\n2,a\r\n,b\r\n,c\r\n")
    })
  )

  it.effect(
    "reads only a row's own properties, so a heading named like an inherited one is an empty cell where it is missing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      // On main each of these died: the second row's inherited `__proto__` or `constructor` was taken as its cell.
      const proto = yield* S.encodeEffect(codec)([{ ["__proto__"]: "value" }, {}])
      expect(proto).toBe('__proto__\r\nvalue\r\n""\r\n')
      const named = yield* S.encodeEffect(codec)([{ constructor: "x", toString: "y" }, {}])
      expect(named).toBe("constructor,toString\r\nx,y\r\n,\r\n")
    })
  )

  it.effect(
    "refuses, as a schema error, rows whose headings its own decode would refuse or the table cannot hold, never as a defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const refused = (rows: ReadonlyArray<Readonly<Record<string, string>>>) =>
        S.encodeEffect(codec)(rows).pipe(
          Effect.result,
          Effect.map((result) => Result.mapError(result, () => "refused"))
        )
      // On main the empty heading was written, and its own decode refused the text; no keys wrote one empty cell.
      const emptyHeading = yield* refused([{ "": "x" }])
      assertFailure(emptyHeading, "refused")
      const noHeading = yield* refused([{}])
      assertFailure(noHeading, "refused")
      // On main a row of more headings than a record may hold died.
      const wide = R.fromEntries(A.makeBy(MAX_FIELDS + 1, (index) => [`h${index}`, "x"] as const))
      const tooWide = yield* refused([wide])
      assertFailure(tooWide, "refused")
    })
  )
})

describe("bind", () => {
  it.effect(
    "decodes numeric quantities from the header and writes them back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const rows = Row.pipe(S.Array, Csv.bind(CsvCodecOptions.default))
      const decoded = yield* rows.decode("SKU,Qty\nBRK-040,12\nBLT-0042,3\n")
      expect(decoded).toEqual([Row.make({ SKU: "BRK-040", Qty: 12 }), Row.make({ SKU: "BLT-0042", Qty: 3 })])
      const encoded = yield* rows.encode(decoded)
      expect(encoded).toBe("SKU,Qty\r\nBRK-040,12\r\nBLT-0042,3\r\n")
    })
  )

  it.effect(
    "distinguishes repeated headers from invalid quantities",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const rows = Row.pipe(S.Array, Csv.bind(CsvCodecOptions.make({ read: fixed })))
      const badHeader = yield* rows.decode("SKU,SKU\na,1").pipe(Effect.result)
      const badQty = yield* rows.decode("SKU,Qty\na,bad").pipe(Effect.result)
      assertFailure(
        Result.mapError(badHeader, (error) => error.message),
        'CSV parse failed: heading 2 repeats "SKU" from heading 1'
      )
      assertFailure(
        Result.mapError(badQty, (error) => error.message),
        'Expected a finite number\n  at [0]["Qty"]'
      )
    })
  )
})

describe("canonical writing", () => {
  it("quotes a leading U+FEFF that belongs to the first cell", () => {
    const table = CsvTable.make({ records: [["\uFEFFSKU"]] })
    const write = CsvWriteOptions.make({ quoteStyle: "Minimal", bom: false, finalTerminator: false })
    const text = Csv.stringify(table, write)
    expect(text).toBe('"\uFEFFSKU"')
    assertSuccess(
      Result.map(Csv.parseResult(text, fixed), (read) => read.table.records),
      [["\uFEFFSKU"]]
    )
  })

  it("guards each formula prefix only in apostrophe mode", () => {
    const apostrophe = CsvWriteOptions.make({ formulaGuard: "Apostrophe", finalTerminator: false })
    const none = CsvWriteOptions.make({ formulaGuard: "None", finalTerminator: false })
    for (const [cell, guarded, unguarded] of [
      ["=1", "'=1", "=1"],
      ["+1", "'+1", "+1"],
      ["-1", "'-1", "-1"],
      ["@SUM", "'@SUM", "@SUM"],
      ["\t1", "'\t1", "\t1"],
      ["\r1", '"\'\r1"', '"\r1"'],
      ["", '""', '""'],
      ["normal", "normal", "normal"],
      ["a=1", "a=1", "a=1"]
    ] as const) {
      const table = CsvTable.make({ records: [[cell]] })
      expect(Csv.stringify(table, apostrophe)).toBe(guarded)
      expect(Csv.stringify(table, none)).toBe(unguarded)
    }
  })

  it.effect(
    "validates unknown table input at both codec encoding boundaries",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const options = CsvCodecOptions.default
      for (const input of [{ records: [[]] }, { records: [[1]] }]) {
        const text = yield* S.encodeUnknownEffect(Csv.fromString(options))(input).pipe(Effect.result)
        const bytes = yield* S.encodeUnknownEffect(Csv.fromBytes(options))(input).pipe(Effect.result)
        assertFailure(Result.mapError(text, S.isSchemaError), true)
        assertFailure(Result.mapError(bytes, S.isSchemaError), true)
      }
    })
  )

  it.effect(
    "writes exact text and bytes, including BOM, quotes, formula guard and final ending",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const table = CsvTable.make({
        records: [
          ["=1+1", "café"],
          ["normal", "😀"]
        ]
      })
      const endTexts = { Crlf: "\r\n", Lf: "\n" }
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
            formulaGuard: "Apostrophe",
            quoteStyle: "Always"
          })
          const mark = bom ? "\uFEFF" : ""
          const output = `${mark}"'=1+1","café"${end}"normal","😀"${finalTerminator ? end : ""}`
          const options = CsvCodecOptions.make({ write })
          const text = yield* S.encodeEffect(Csv.fromString(options))(table)
          const bytes = yield* S.encodeEffect(Csv.fromBytes(options))(table)
          expect(text).toBe(output)
          expect(bytes).toEqual(encoder.encode(output))
          expect(Csv.stringifyBytes(table, write)).toEqual(bytes)

          const empty = CsvTable.make({ records: [] })
          expect(Csv.stringify(empty, write)).toBe(mark)
          expect(Csv.stringifyBytes(empty, write)).toEqual(encoder.encode(mark))
        }
      }
    })
  )

  it("quotes a singleton empty record and preserves two empty cells", () => {
    const table = CsvTable.make({ records: [[""], ["", ""]] })
    expect(Csv.stringify(table, CsvWriteOptions.make({ terminator: "Lf" }))).toBe('""\n,\n')
    const writeOptions = S.decodeUnknownOption(CsvWriteOptions)
    assertNone(writeOptions({ terminator: "CR" }))
    assertNone(writeOptions({ terminator: "EndOfInput" }))
  })
})

describe("the machine's rules", () => {
  it("takes only a separator the reader knows", () => {
    const rules = { quotes: "Lenient", ragged: "Keep", blankLines: "Keep", trim: "None" }
    const decode = S.decodeUnknownResult(MachineConfig)
    // On main any text was a delimiter.
    assertFailure(
      Result.mapError(decode({ ...rules, delimiter: "x" }), () => "refused"),
      "refused"
    )
    assertSuccess(
      Result.map(decode({ ...rules, delimiter: ";" }), (config) => config.delimiter),
      ";"
    )
  })
})
