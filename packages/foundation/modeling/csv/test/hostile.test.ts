/**
 * Hostile input fails typed, with its finding and position, never as a defect or a stack overflow.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import * as Csv from "@beep/csv/Csv"
import type { CsvFatalFinding } from "@beep/csv/CsvDiagnostic"
import { CsvFatal, LimitExceeded, TooManyBytes, UnterminatedQuote } from "@beep/csv/CsvDiagnostic"
import { CsvFixedDelimiter, CsvFixedEncoding, CsvLimits, CsvReadOptions } from "@beep/csv/CsvOptions"
import { CsvTextSpan } from "@beep/csv/CsvPosition"

const assertFinding: {
  (options: CsvReadOptions, expected: CsvFatalFinding): (text: string) => void
  (text: string, options: CsvReadOptions, expected: CsvFatalFinding): void
} = dual(3, (text: string, options: CsvReadOptions, expected: CsvFatalFinding): void => {
  const result = Csv.parseResult(text, options)
  assertFailure(
    Result.mapError(result, (error) => error.diagnostics),
    [CsvFatal.make({ finding: expected })]
  )
})

describe("hostile input", () => {
  it("rejects a 20 MiB cell above the field-length cap, at the first unit past the cap", () => {
    const size = 20 * 1024 * 1024
    // The cell starts at 2, and its 16 MiB + 1st unit is the first past the cap: the finding is just after it.
    const offset = 2 + 16 * 1024 * 1024 + 1
    assertFinding(
      `a,${Str.repeat(size)("x")}\n`,
      CsvReadOptions.default,
      LimitExceeded.make({
        limit: "FieldLength",
        maximum: 16 * 1024 * 1024,
        at: CsvTextSpan.make({ offset, length: 0, line: 0, character: offset })
      })
    )
  })
  it("100,001 records under a cap of 100,000", () => {
    const options = CsvReadOptions.make({ limits: CsvLimits.make({ maxRecords: 100_000 }) })
    assertFinding(
      Str.repeat(100_001)("a,b\n"),
      options,
      LimitExceeded.make({
        limit: "Records",
        maximum: 100_000,
        at: CsvTextSpan.make({ offset: 400_000, length: 4, line: 100_000, character: 0 })
      })
    )
  })
  it("counts only emitted records against the record cap when blank lines are skipped", () => {
    const options = CsvReadOptions.make({
      delimiter: CsvFixedDelimiter.make({ delimiter: "," }),
      blankLines: "Skip",
      limits: CsvLimits.make({ maxRecords: 2 })
    })
    const atCap = "\na,b\n\nc,d\n"
    assertSuccess(
      Result.map(Csv.parseResult(atCap, options), (read) => read.table.records),
      [
        ["a", "b"],
        ["c", "d"]
      ]
    )
    assertFinding(
      atCap + "e,f",
      options,
      LimitExceeded.make({
        limit: "Records",
        maximum: 2,
        at: CsvTextSpan.make({ offset: 10, length: 3, line: 4, character: 0 })
      })
    )
  })

  it("an unclosed quote at the start of a large file names where it opened", () => {
    assertFinding(
      `"${Str.repeat(200_000)("a,b\n")}`,
      CsvReadOptions.default,
      UnterminatedQuote.make({
        record: 0,
        field: 0,
        at: CsvTextSpan.make({ offset: 0, length: 1, line: 0, character: 0 })
      })
    )
  })
  it("a record of 100,001 cells", () => {
    assertFinding(
      `${Str.repeat(100_000)(",")}\n`,
      CsvReadOptions.default,
      LimitExceeded.make({
        limit: "FieldsPerRecord",
        maximum: 100_000,
        at: CsvTextSpan.make({ offset: 100_001, length: 0, line: 1, character: 0 })
      })
    )
  })

  it("caps input by byte length before decoding", () => {
    const maximum = ByteSize.bytes(2n)
    const options = CsvReadOptions.make({ limits: CsvLimits.make({ maxInputBytes: maximum }) })
    const encoder = new TextEncoder()
    assertSuccess(
      Result.map(Csv.parseBytesResult(encoder.encode("é"), options), (read) => read.table.records),
      [["é"]]
    )
    const strictUtf8 = CsvReadOptions.make({
      limits: options.limits,
      encoding: CsvFixedEncoding.make({ encoding: "utf-8" })
    })
    for (const [bytes, readOptions] of [
      [encoder.encode("éa"), options],
      [Uint8Array.of(0x61, 0x2c, 0xff), strictUtf8]
    ] as const) {
      const over = Csv.parseBytesResult(bytes, readOptions)
      assertFailure(
        Result.mapError(over, (error) => error.diagnostics),
        [CsvFatal.make({ finding: TooManyBytes.make({ maximum, actual: ByteSize.bytes(3n) }) })]
      )
      assertFailure(
        Result.mapError(over, (error) => error.message),
        "CSV parse failed: the input has 3 bytes, over the cap of 2"
      )
    }
  })

  it("caps the entire record even when each cell fits", () => {
    const options = CsvReadOptions.make({
      delimiter: CsvFixedDelimiter.make({ delimiter: "," }),
      limits: CsvLimits.make({ maxFieldLength: 3, maxRecordLength: 7 })
    })
    assertSuccess(
      Result.map(Csv.parseResult("a,bb,cc", options), (read) => read.table.records),
      [["a", "bb", "cc"]]
    )
    const over = Csv.parseResult("a,bb,ccc", options)
    assertFailure(
      Result.mapError(over, (error) => error.diagnostics),
      [
        CsvFatal.make({
          finding: LimitExceeded.make({
            limit: "RecordLength",
            maximum: 7,
            at: CsvTextSpan.make({ offset: 8, length: 0, line: 0, character: 8 })
          })
        })
      ]
    )
  })

  it("renders the cap and the one-based position in the public error message", () => {
    const options = CsvReadOptions.make({
      delimiter: CsvFixedDelimiter.make({ delimiter: "," }),
      limits: CsvLimits.make({ maxFieldLength: 2 })
    })
    const result = Csv.parseResult("a,b\nabcd,b", options)
    assertFailure(
      Result.mapError(result, (error) => [error.diagnostics[0], error.message] as const),
      [
        CsvFatal.make({
          finding: LimitExceeded.make({
            limit: "FieldLength",
            maximum: 2,
            at: CsvTextSpan.make({ offset: 7, length: 0, line: 1, character: 3 })
          })
        }),
        "CSV parse failed: the fieldLength cap of 2 was passed at 2:4"
      ]
    )
  })
  it("names the same unit past the field cap however the text is cut into pieces", () => {
    const options = CsvReadOptions.make({
      delimiter: CsvFixedDelimiter.make({ delimiter: "," }),
      limits: CsvLimits.make({ maxFieldLength: 2 })
    })
    const bytes = new TextEncoder().encode("abcdef")
    const at = (pieceChars: number) =>
      Result.mapError(
        Csv.parseBytesInPiecesResult(bytes, {
          options,
          pieceChars,
          onPiece: dual(3, (_records: number, _read: number, _total: number): void => {})
        }),
        (error) => error.diagnostics
      )
    const expected = A.of(
      CsvFatal.make({
        finding: LimitExceeded.make({
          limit: "FieldLength",
          maximum: 2,
          at: CsvTextSpan.make({ offset: 3, length: 0, line: 0, character: 3 })
        })
      })
    )
    // On main the one piece said 6 and the pieces of 3 said 3.
    for (const pieceChars of [1, 2, 3, 6, 100]) assertFailure(at(pieceChars), expected)
  })

  it("checks the field cap after a quote joins the field", () => {
    const options = (quotes: "Lenient" | "Strict") =>
      CsvReadOptions.make({
        delimiter: CsvFixedDelimiter.make({ delimiter: "," }),
        quotes,
        limits: CsvLimits.make({ maxFieldLength: 1 })
      })
    const capAt = (offset: number) =>
      LimitExceeded.make({
        limit: "FieldLength",
        maximum: 1,
        at: CsvTextSpan.make({ offset, length: 0, line: 0, character: offset })
      })
    // A stray quote kept by the lenient rule: on main the cell a" came back with no finding.
    assertFinding('a"', options("Lenient"), capAt(2))
    // An escaped quote inside quotes: on main the cell a" came back with no finding.
    assertFinding('"a"""', options("Lenient"), capAt(4))
    // Text after a closing quote, kept by the lenient rule.
    assertFinding('"a"b', options("Lenient"), capAt(3))
  })

  it("reads the whole input as one piece when the piece size is not a whole number of one or more", () => {
    const bytes = new TextEncoder().encode("a,b\nc,d\n")
    for (const pieceChars of [Number.NaN, 0, -3, 0.5, Number.POSITIVE_INFINITY]) {
      const read = Csv.parseBytesInPiecesResult(bytes, {
        options: CsvReadOptions.make({ delimiter: CsvFixedDelimiter.make({ delimiter: "," }) }),
        pieceChars,
        onPiece: dual(3, (_records: number, _read: number, _total: number): void => {})
      })
      // On main NaN read no record and succeeded.
      assertSuccess(
        Result.map(read, (value) => value.table.records),
        [
          ["a", "b"],
          ["c", "d"]
        ]
      )
    }
  })
})
