/**
 * Strict mode against Effect's own `effect/encoding/Csv`, the only file that imports it: on RFC 4180 text both accept
 * the same records, on text with misplaced quotes both refuse, and each reads the other's output back unchanged.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as EffectCsv from "effect/encoding/Csv"

import * as Csv from "@beep/csv/Csv"
import type { CsvParseError } from "@beep/csv/CsvError"
import { CsvFixedDelimiter, CsvReadOptions, CsvWriteOptions } from "@beep/csv/CsvOptions"
import { CsvRecord, CsvTable } from "@beep/csv/CsvTable"

const runs = { arbitrary: { runs: 200 } }
const strict = CsvReadOptions.make({ delimiter: CsvFixedDelimiter.make({ delimiter: "," }), quotes: "Strict" })

const effectRead = Effect.fn("CsvOracle.effectRead")((text: string) =>
  Stream.make(text).pipe(
    Stream.pipeThroughChannel(EffectCsv.decodeString()),
    Stream.runCollect,
    Effect.map((rows) => A.map(rows, (row) => [...row])),
    Effect.result
  )
)

const effectWrite = Effect.fn("CsvOracle.effectWrite")((records: ReadonlyArray<CsvRecord>) =>
  Stream.fromIterable(records).pipe(
    Stream.pipeThroughChannel(EffectCsv.encodeString()),
    Stream.runCollect,
    Effect.map((parts) => A.join(parts, ""))
  )
)

// Records without blank lines: Effect reads a blank line differently only in what it counts.
const Records = CsvRecord.check(S.isMinLength(2)).pipe(S.Array)
// literal-case: literal characters of the CSV input under test
const quotey = Arbitrary.schema(S.Literals(['"', ",", "\n", "a", "b"]).pipe(S.Array))

describe("strict mode agrees with effect/encoding/Csv", () => {
  it.effect.prop(
    "on Effect's own output, both read the same records",
    [Arbitrary.schema(Records)],
    Effect.fnUntraced(function* ([records]: readonly [ReadonlyArray<CsvRecord>]): Effect.fn.Return<void> {
      const text = yield* effectWrite(records)
      const theirs = yield* effectRead(text)
      const ours = Csv.parseResult(text, strict)
      assertSuccess<ReadonlyArray<ReadonlyArray<string>>, EffectCsv.CsvError>(theirs, records)
      assertSuccess<ReadonlyArray<ReadonlyArray<string>>, CsvParseError>(
        Result.map(ours, (read) => read.table.records),
        records
      )
    }),
    runs
  )

  it.effect.prop(
    "on our output, Effect reads the same records",
    [Arbitrary.schema(Records)],
    Effect.fnUntraced(function* ([records]: readonly [ReadonlyArray<CsvRecord>]): Effect.fn.Return<void> {
      const text = Csv.stringify(CsvTable.make({ records: records }), CsvWriteOptions.default)
      const theirs = yield* effectRead(text)
      assertSuccess<ReadonlyArray<ReadonlyArray<string>>, EffectCsv.CsvError>(theirs, records)
    }),
    runs
  )

  it.effect.prop(
    "on text with quotes anywhere, both accept or both refuse, and agree when they accept",
    [quotey],
    Effect.fnUntraced(function* ([chars]: readonly [
      ReadonlyArray<'"' | "," | "\n" | "a" | "b">
    ]): Effect.fn.Return<void> {
      const text = A.join(chars, "")
      const theirs = yield* effectRead(text)
      const ours = Csv.parseResult(text, strict)
      Result.match(theirs, {
        onFailure: () =>
          assertFailure(
            Result.mapError(ours, () => "rejected"),
            "rejected"
          ),
        onSuccess: (records) =>
          assertSuccess<ReadonlyArray<ReadonlyArray<string>>, CsvParseError>(
            Result.map(ours, (read) => read.table.records),
            records
          )
      })
    }),
    runs
  )
})
