/**
 * The laws: a table written and read back is the same table; canonical text read and written back is the same text;
 * and reading in pieces, split anywhere, gives what reading at once gives.
 *
 * @packageDocumentation
 */
import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import { Csv } from "@beep/csv/Csv"
import {
  CsvDelimiter,
  CsvDetectEncoding,
  CsvFixedDelimiter,
  CsvReadOptions,
  CsvTerminator,
  CsvWriteOptions
} from "@beep/csv/CsvOptions"
import type { CsvParseError } from "@beep/csv/CsvError"
import { $CsvId } from "../src/internal/identity.ts"
import { SNIFF_WINDOW } from "../src/internal/sniff.ts"
import type { CsvRecord } from "@beep/csv/CsvTable"
import { CsvTextSpan } from "@beep/csv/CsvPosition"
import * as ByteSize from "effect/ByteSize"
import { CsvRecordSlice, CsvTable } from "@beep/csv/CsvTable"

const runs = { arbitrary: { runs: 200 } }
const $I = $CsvId.create("test/Csv.property")

const readWith = (delimiter: CsvDelimiter) => CsvReadOptions.make({ delimiter: CsvFixedDelimiter.make({ delimiter }) })

// Text over the characters that matter to CSV, so quotes, delimiters and line breaks meet often.
const messyText = Arbitrary.schema(S.Literals(['"', ",", "\r", "\n", " ", "a", "é", "😀", ";"]).pipe(S.Array))

describe("round trip", () => {
  for (const delimiter of CsvDelimiter.literals) {
    for (const terminator of CsvTerminator.literals) {
      it.prop(
        `decode(encode(t)) = t, ${delimiter === "\t" ? "tab" : delimiter} ${terminator}`,
        [Arbitrary.schema(CsvTable)],
        ([table]) => {
          const text = Csv.stringify(table, CsvWriteOptions.make({ delimiter, terminator }))
          const result = Csv.parseResult(text, readWith(delimiter))
          assertSuccess(
            Result.map(result, (read) => read.table.records),
            table.records
          )
          const canonical = Result.map(result, (read) =>
            Csv.stringify(read.table, CsvWriteOptions.make({ delimiter, terminator }))
          )
          assertSuccess(canonical, text)
        },
        runs
      )
    }
  }

  it.effect(
    "the Schema codec round-trips",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const table = CsvTable.make({
        records: [
          ["SKU", "Name"],
          ["BRK-040", 'Bracket, "40" mm']
        ]
      })
      const text = yield* S.encodeEffect(Csv.CsvFromString)(table)
      const back = yield* S.decodeEffect(Csv.CsvFromString)(text)
      expect(back.records).toEqual(table.records)
    })
  )
})

describe("chunk invariance", () => {
  it.prop(
    "reading bytes in pieces gives what reading at once gives",
    [messyText, Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 64 })))],
    ([chars, pieceChars]) => {
      const text = A.join(chars, "")
      const bytes = new TextEncoder().encode(text)
      const whole = Csv.parseBytesResult(bytes, readWith(","))
      const pieces = Csv.parseBytesInPiecesResult(bytes, { options: readWith(","), pieceChars, onPiece: () => {} })
      expect(pieces).toEqual(whole)
    },
    runs
  )

  it.effect.prop(
    "the text channel, chunked anywhere, gives the one-shot records",
    [messyText, Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 9 })).pipe(S.Array))],
    Effect.fnUntraced(function* ([chars, cuts]: readonly [
      ReadonlyArray<string>,
      ReadonlyArray<number>
    ]): Effect.fn.Return<void> {
      const text = A.join(chars, "")
      const chunks: Array<string> = []
      let at = 0
      for (const cut of cuts) {
        if (at >= text.length) break
        chunks.push(Str.slice(at, at + cut)(text))
        at += cut
      }
      if (at < text.length) chunks.push(Str.slice(at)(text))
      const whole = Csv.parseResult(text, readWith(","))
      const streamed = yield* Stream.fromIterable(chunks, { chunkSize: 1 }).pipe(
        Stream.pipeThroughChannel(Csv.decodeString(readWith(","))),
        Stream.runCollect,
        Effect.result
      )
      Result.match(whole, {
        onFailure: (error) =>
          assertFailure(
            Result.mapError(streamed, (failure) => failure.diagnostics),
            error.diagnostics
          ),
        onSuccess: (read) =>
          assertSuccess<ReadonlyArray<CsvRecord>, CsvParseError>(
            Result.map(streamed, (slices) => A.map(slices, (slice) => slice.cells)),
            read.table.records
          )
      })
    }),
    runs
  )

  it.effect.prop(
    "the bytes channel, split inside UTF-8 sequences, gives the one-shot records",
    [messyText, Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 5 })))],
    Effect.fnUntraced(function* ([chars, size]: readonly [ReadonlyArray<string>, number]): Effect.fn.Return<void> {
      const text = A.join(chars, "")
      const bytes = new TextEncoder().encode(text)
      const chunks: Array<Uint8Array> = []
      for (let at = 0; at < bytes.length; at += size) chunks.push(bytes.subarray(at, at + size))
      const whole = Csv.parseBytesResult(bytes, readWith(","))
      const streamed = yield* Stream.fromIterable(chunks, { chunkSize: 1 }).pipe(
        Stream.pipeThroughChannel(Csv.decode(readWith(","))),
        Stream.runCollect,
        Effect.result
      )
      Result.match(whole, {
        onFailure: (error) =>
          assertFailure(
            Result.mapError(streamed, (failure) => failure.diagnostics),
            error.diagnostics
          ),
        onSuccess: (read) =>
          assertSuccess<ReadonlyArray<CsvRecord>, CsvParseError>(
            Result.map(streamed, (slices) => A.map(slices, (slice) => slice.cells)),
            read.table.records
          )
      })
    }),
    runs
  )
})

describe("decodeSchema", () => {
  it.effect(
    "decodes rows through the header view",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError | S.SchemaError> {
      class Row extends S.Opaque<Row, { readonly brand: unique symbol }>()(
        S.Struct({ SKU: S.String, Qty: S.FiniteFromString }).pipe(
          $I.annoteSchema("Row", { description: "A stock code and its decoded quantity" })
        )
      ) {}
      const bytes = new TextEncoder().encode("SKU,Qty\nBRK-040,12\nBLT-0042,3\n")
      const rows = yield* Stream.make(bytes).pipe(
        Stream.pipeThroughChannel(Csv.decodeSchema(Row)(CsvReadOptions.default)),
        Stream.runCollect
      )
      expect(rows).toEqual([Row.make({ SKU: "BRK-040", Qty: 12 }), Row.make({ SKU: "BLT-0042", Qty: 3 })])
    })
  )
})

describe("channel boundaries and progress", () => {
  it.effect(
    "keeps an escaped quote and CRLF across text pulls, then flushes the final record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const slices = yield* Stream.fromIterable(['"a"', '"b",x\r', "\ny,z"], { chunkSize: 1 }).pipe(
        Stream.pipeThroughChannel(Csv.decodeString(readWith(","))),
        Stream.runCollect
      )
      expect(slices).toEqual([
        CsvRecordSlice.make({
          cells: ['a"b', "x"],
          record: 0,
          span: CsvTextSpan.make({ offset: 0, length: 10, line: 0, character: 0 }),
          end: "CRLF"
        }),
        CsvRecordSlice.make({
          cells: ["y", "z"],
          record: 1,
          span: CsvTextSpan.make({ offset: 10, length: 3, line: 1, character: 0 }),
          end: "EndOfInput"
        })
      ])
    })
  )

  it.effect(
    "detects the delimiter both before EOF and when EOF flushes the sniff window",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const padding = Str.repeat(SNIFF_WINDOW)("x")
      for (const prefix of ["x", padding]) {
        const slices = yield* Stream.fromIterable([`a;b\nc;${prefix}`, "\ne;f"], { chunkSize: 1 }).pipe(
          Stream.pipeThroughChannel(Csv.decodeString(CsvReadOptions.default)),
          Stream.runCollect
        )
        expect(A.map(slices, (slice) => slice.cells)).toEqual([
          ["a", "b"],
          ["c", prefix],
          ["e", "f"]
        ])
      }
    })
  )

  it.effect(
    "carries a four-byte UTF-8 character after the encoding window has closed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const options = CsvReadOptions.make({
        delimiter: CsvFixedDelimiter.make({ delimiter: "," }),
        encoding: CsvDetectEncoding.make({ window: ByteSize.bytes(1n) })
      })
      const chunks = [Uint8Array.of(0x61, 0x2c), Uint8Array.of(0xf0, 0x9f), Uint8Array.of(0x98, 0x80)]
      const slices = yield* Stream.fromIterable(chunks, { chunkSize: 1 }).pipe(
        Stream.pipeThroughChannel(Csv.decode(options)),
        Stream.runCollect
      )
      expect(A.map(slices, (slice) => slice.cells)).toEqual([["a", "😀"]])
    })
  )

  it("counts prepared characters and reports the final record when reading in pieces", () => {
    const bytes = new TextEncoder().encode("\uFEFFsep=;\na;b\nc;d")
    const progress: Array<readonly [number, number, number]> = []
    const options = CsvReadOptions.make({ excelSepHint: true })
    const result = Csv.parseBytesInPiecesResult(bytes, {
      options,
      pieceChars: 3,
      onPiece: (records, charsRead, charsTotal) => progress.push([records, charsRead, charsTotal])
    })
    assertSuccess(
      Result.map(result, (read) => read.table.records),
      [
        ["a", "b"],
        ["c", "d"]
      ]
    )
    expect(progress).toEqual([
      [0, 3, 7],
      [1, 6, 7],
      [2, 7, 7]
    ])
  })
})
