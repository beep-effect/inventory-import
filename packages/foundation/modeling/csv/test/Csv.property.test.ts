/**
 * The laws: a table written and read back is the same table; canonical text read and written back is the same text;
 * and reading in pieces, split anywhere, gives what reading at once gives.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { Csv } from "@beep/csv/Csv"
import { CsvFatal, InvalidUtf8, StrayQuote, UnterminatedQuote } from "@beep/csv/CsvDiagnostic"
import { CsvParseError } from "@beep/csv/CsvError"
import {
  CsvCodecOptions,
  CsvDelimiter,
  CsvDetectEncoding,
  CsvFixedDelimiter,
  CsvFixedEncoding,
  CsvReadOptions,
  CsvTerminator,
  CsvWriteOptions
} from "@beep/csv/CsvOptions"
import { CsvTextSpan } from "@beep/csv/CsvPosition"
import type { CsvRecord } from "@beep/csv/CsvTable"
import { CsvRecordSlice, CsvTable } from "@beep/csv/CsvTable"

import { SNIFF_WINDOW } from "../src/internal/sniff.ts"

const runs = { arbitrary: { runs: 200 } }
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

  // The codec with a fixed delimiter, as the laws above read: the default one detects the delimiter, so a table whose
  // cells are ";" and a line break is written with commas and read back split on ";". That one is held on one table.
  it.effect("the Schema codec with a fixed delimiter round-trips every table", () =>
    new TestSchema.Asserts(
      Csv.fromString(CsvCodecOptions.make({ read: readWith(CsvWriteOptions.default.delimiter) }))
    ).verifyRoundTripEffect(runs.arbitrary)
  )

  it.effect(
    "the default Schema codec round-trips a table with a comma and quotes in a cell",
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
      const options = CsvReadOptions.make({
        delimiter: CsvFixedDelimiter.make({ delimiter: "," }),
        encoding: CsvFixedEncoding.make({ encoding: "utf-8" })
      })
      const whole = Csv.parseBytesResult(bytes, options)
      const streamed = yield* Stream.fromIterable(chunks, { chunkSize: 1 }).pipe(
        Stream.pipeThroughChannel(Csv.decode(options)),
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
    { arbitrary: { ...runs.arbitrary, seed: 314159 } }
  )
})

describe("channel boundaries and progress", () => {
  it.effect(
    "counts skipped records and preserves the position of a quoted CRLF split across pulls",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const options = CsvReadOptions.make({ delimiter: CsvFixedDelimiter.make({ delimiter: "," }), blankLines: "skip" })
      const slices = yield* Stream.fromIterable(['\n"😀\r', '\nx",a\r\nb,c'], { chunkSize: 1 }).pipe(
        Stream.pipeThroughChannel(Csv.decodeString(options)),
        Stream.runCollect
      )
      expect(slices).toEqual([
        CsvRecordSlice.make({
          cells: ["😀\r\nx", "a"],
          record: 1,
          span: CsvTextSpan.make({ offset: 1, length: 11, line: 1, character: 0 }),
          end: "CRLF"
        }),
        CsvRecordSlice.make({
          cells: ["b", "c"],
          record: 2,
          span: CsvTextSpan.make({ offset: 12, length: 3, line: 3, character: 0 }),
          end: "EndOfInput"
        })
      ])
    })
  )

  it.effect(
    "preserves byte slice order and typed failures when many chunks arrive in one pull",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const options = CsvReadOptions.make({
        delimiter: CsvFixedDelimiter.make({ delimiter: "," }),
        encoding: CsvDetectEncoding.make({ window: ByteSize.bytes(1n) })
      })
      const encoder = new TextEncoder()
      const chunks = A.makeBy(512, (index) => encoder.encode(`a,${index}\n`))
      const malformed = A.append(chunks, Uint8Array.of(0xe2, 0x28, 0xa1))
      const byteOffset = A.reduce(chunks, 0, (count, bytes) => count + bytes.length)
      const collect = (chunkSize: number) => (input: ReadonlyArray<Uint8Array>) =>
        Stream.fromIterable(input, { chunkSize }).pipe(
          Stream.pipeThroughChannel(Csv.decode(options)),
          Stream.runCollect
        )

      const separate = yield* collect(1)(chunks)
      const batched = yield* collect(chunks.length)(chunks)
      expect(batched).toEqual(separate)
      expect(A.map(batched, (slice) => slice.cells)).toEqual(A.makeBy(chunks.length, (index) => ["a", `${index}`]))

      for (const chunkSize of [1, malformed.length]) {
        const failure = yield* collect(chunkSize)(malformed).pipe(Effect.result)
        assertFailure(
          failure,
          CsvParseError.make({ diagnostics: [CsvFatal.make({ finding: InvalidUtf8.make({ byteOffset }) })] })
        )
      }
    })
  )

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
      const slices = yield* Stream.fromIterable(["a;b\nc;x", "\ne;f"], { chunkSize: 1 }).pipe(
        Stream.pipeThroughChannel(Csv.decodeString(CsvReadOptions.default)),
        Stream.runCollect
      )
      expect(A.map(slices, (slice) => slice.cells)).toEqual([
        ["a", "b"],
        ["c", "x"],
        ["e", "f"]
      ])

      const padding = Str.repeat(SNIFF_WINDOW)("x")
      const pulls = yield* Ref.make(0)
      const first = yield* Stream.fromIterable([`a;b\nc;${padding}`, "\ne;f"], { chunkSize: 1 }).pipe(
        Stream.tap(() => Ref.update(pulls, (count) => count + 1)),
        Stream.pipeThroughChannel(Csv.decodeString(CsvReadOptions.default)),
        Stream.take(1),
        Stream.runCollect
      )
      expect(A.map(first, (slice) => slice.cells)).toEqual([["a", "b"]])
      const pullsForFirst = yield* Ref.get(pulls)
      expect(pullsForFirst).toBe(1)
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

  it.effect(
    "emits a row when the detection window ends inside a UTF-8 character",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const options = CsvReadOptions.make({
        delimiter: CsvFixedDelimiter.make({ delimiter: "," }),
        encoding: CsvDetectEncoding.make({ window: ByteSize.bytes(5n) })
      })
      const pulls = yield* Ref.make(0)
      const chunks = [Uint8Array.of(0x61, 0x2c, 0x62, 0x0a, 0xc3), Uint8Array.of(0xa9, 0x2c, 0x7a, 0x0a)]
      const read = Stream.fromIterable(chunks, { chunkSize: 1 }).pipe(
        Stream.tap(() => Ref.update(pulls, (count) => count + 1)),
        Stream.pipeThroughChannel(Csv.decode(options))
      )

      const first = yield* read.pipe(Stream.take(1), Stream.runCollect)
      expect(A.map(first, (slice) => slice.cells)).toEqual([["a", "b"]])
      const pullsForFirst = yield* Ref.get(pulls)
      expect(pullsForFirst).toBe(1)
      const all = yield* read.pipe(Stream.runCollect)
      expect(A.map(all, (slice) => slice.cells)).toEqual([
        ["a", "b"],
        ["é", "z"]
      ])
    })
  )

  it.effect(
    "emits a completed text slice before a fatal finding from the same pull",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const options = CsvReadOptions.make({ delimiter: CsvFixedDelimiter.make({ delimiter: "," }), quotes: "strict" })
      const read = Stream.make('a,b\nc,d"e').pipe(Stream.pipeThroughChannel(Csv.decodeString(options)))
      const first = yield* read.pipe(Stream.take(1), Stream.runCollect)
      expect(first).toEqual([
        CsvRecordSlice.make({
          cells: ["a", "b"],
          record: 0,
          span: CsvTextSpan.make({ offset: 0, length: 4, line: 0, character: 0 }),
          end: "LF"
        })
      ])

      const failure = yield* read.pipe(Stream.runCollect, Effect.result)
      assertFailure(
        Result.mapError(failure, (error) => error.diagnostics),
        [
          CsvFatal.make({
            finding: StrayQuote.make({
              at: CsvTextSpan.make({ offset: 7, length: 1, line: 1, character: 3 }),
              record: 1,
              field: 1
            })
          })
        ]
      )
    })
  )

  it.effect(
    "buffers equivalent byte prefixes through the detection threshold or EOF",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const encoder = new TextEncoder()
      const clean = encoder.encode("a,b\nc,é")
      const malformed = encoder.encode('a,b\nc,"é')
      const singleBytes = (bytes: Uint8Array) => A.makeBy(bytes.length, (index) => bytes.subarray(index, index + 1))
      for (const window of [ByteSize.bytes(5n), ByteSize.bytes(65_536n)]) {
        const options = CsvReadOptions.make({
          delimiter: CsvFixedDelimiter.make({ delimiter: "," }),
          encoding: CsvDetectEncoding.make({ window })
        })
        const collect = (chunks: ReadonlyArray<Uint8Array>) =>
          Stream.fromIterable(chunks, { chunkSize: 1 }).pipe(
            Stream.pipeThroughChannel(Csv.decode(options)),
            Stream.runCollect,
            Effect.result
          )
        for (const [input, invalid] of [
          [[clean], [malformed]],
          [singleBytes(clean), singleBytes(malformed)]
        ] as const) {
          const success = yield* collect(input)
          assertSuccess(
            Result.map(success, (slices) => A.map(slices, (slice) => slice.cells)),
            [
              ["a", "b"],
              ["c", "é"]
            ]
          )
          const failure = yield* collect(invalid)
          assertFailure(
            Result.mapError(failure, (error) => error.diagnostics),
            [
              CsvFatal.make({
                finding: UnterminatedQuote.make({
                  at: CsvTextSpan.make({ offset: 6, length: 1, line: 1, character: 2 }),
                  record: 1,
                  field: 1
                })
              })
            ]
          )
        }
      }
    })
  )

  it.effect(
    "keeps the original contents when a source reuses its byte buffer",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CsvParseError> {
      const options = CsvReadOptions.make({
        delimiter: CsvFixedDelimiter.make({ delimiter: "," }),
        encoding: CsvDetectEncoding.make({ window: ByteSize.bytes(5n) })
      })
      const piece = new Uint8Array(1)
      const bytes = new TextEncoder().encode("a,b\nc,d")
      const slices = yield* Stream.fromIterable(bytes, { chunkSize: 1 }).pipe(
        Stream.map((byte) => {
          piece.set([byte])
          return piece
        }),
        Stream.pipeThroughChannel(Csv.decode(options)),
        Stream.runCollect
      )
      expect(A.map(slices, (slice) => slice.cells)).toEqual([
        ["a", "b"],
        ["c", "d"]
      ])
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
  it("reports progress through a fatal row and skips it when bytes cannot be decoded", () => {
    const calls: Array<readonly [number, number, number]> = []
    const progress = {
      options: CsvReadOptions.make({
        delimiter: CsvFixedDelimiter.make({ delimiter: "," }),
        quotes: "strict",
        encoding: CsvFixedEncoding.make({ encoding: "utf-8" })
      }),
      pieceChars: 4,
      onPiece(records: number, read: number, total: number) {
        expect(this).toBe(progress)
        calls.push([records, read, total])
      }
    }
    const textFailure = Csv.parseBytesInPiecesResult(new TextEncoder().encode('a,b\nc,d"e\nf,g'), progress)
    assertFailure(
      Result.mapError(textFailure, (error) => error.diagnostics),
      [
        CsvFatal.make({
          finding: StrayQuote.make({
            at: CsvTextSpan.make({ offset: 7, length: 1, line: 1, character: 3 }),
            record: 1,
            field: 1
          })
        })
      ]
    )
    expect(calls).toEqual([
      [1, 4, 13],
      [1, 8, 13],
      [1, 13, 13]
    ])

    const byteFailure = Csv.parseBytesInPiecesResult(Uint8Array.of(0xff), progress)
    assertFailure(
      Result.mapError(byteFailure, (error) => error.diagnostics),
      [CsvFatal.make({ finding: InvalidUtf8.make({ byteOffset: 0 }) })]
    )
    expect(calls).toHaveLength(3)
  })
})
