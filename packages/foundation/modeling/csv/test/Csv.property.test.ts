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
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import * as Csv from "@beep/csv/Csv"
import { CsvFatal, InvalidUtf8, StrayQuote } from "@beep/csv/CsvDiagnostic"
import {
  CsvCodecOptions,
  CsvDelimiter,
  CsvFixedDelimiter,
  CsvFixedEncoding,
  CsvReadOptions,
  CsvTerminator,
  CsvWriteOptions
} from "@beep/csv/CsvOptions"
import { CsvTextSpan } from "@beep/csv/CsvPosition"
import { CsvTable } from "@beep/csv/CsvTable"

const runs = { arbitrary: { runs: 200 } }
const readWith = (delimiter: CsvDelimiter) => CsvReadOptions.make({ delimiter: CsvFixedDelimiter.make({ delimiter }) })

// Text over the characters that matter to CSV, so quotes, delimiters and line breaks meet often.
// literal-case: literal characters of the CSV input under test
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
      const pieces = Csv.parseBytesInPiecesResult(bytes, {
        options: readWith(","),
        pieceChars,
        onPiece: dual(3, (_records: number, _charsRead: number, _charsTotal: number): void => {})
      })
      expect(pieces).toEqual(whole)
    },
    runs
  )
})

describe("progress", () => {
  it("counts prepared characters and reports the final record when reading in pieces", () => {
    const bytes = new TextEncoder().encode("\uFEFFsep=;\na;b\nc;d")
    const progress: Array<readonly [number, number, number]> = []
    const options = CsvReadOptions.make({ excelSepHint: true })
    const result = Csv.parseBytesInPiecesResult(bytes, {
      options,
      pieceChars: 3,
      onPiece: dual(3, (records: number, charsRead: number, charsTotal: number): void => {
        progress.push([records, charsRead, charsTotal])
      })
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
        quotes: "Strict",
        encoding: CsvFixedEncoding.make({ encoding: "utf-8" })
      }),
      pieceChars: 4,
      // Dual by its arguments' count, so the body keeps the `this` the reader calls it with.
      onPiece: dual(
        (args: IArguments) => args.length >= 3,
        function (this: unknown, records: number, read: number, total: number): void {
          expect(this).toBe(progress)
          calls.push([records, read, total])
        }
      )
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
