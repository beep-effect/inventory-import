/**
 * A moment the server recorded travels as ISO text, and the text is what a store compares (`createdAt < before`) and
 * what a list is sorted by. So the text of any two moments the schema accepts sorts exactly as the moments do, and a
 * moment whose ISO text would not (a year past 9999 is written `+010000-…`, a year before 0 `-000001-…`) is refused.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as TestSchema from "effect/testing/TestSchema"

import { Instant } from "@inventory/kernel/Text"

const runs = { arbitrary: { runs: 500 } }
const firstText = "0000-01-01T00:00:00.000Z"
const lastText = "9999-12-31T23:59:59.999Z"

/** Text compared code unit by code unit, as SQLite's BINARY collation and a plain sort do. */
const textOrder: {
  (b: string): (a: string) => -1 | 0 | 1
  (a: string, b: string): -1 | 0 | 1
} = dual(2, (a: string, b: string): -1 | 0 | 1 => (a < b ? -1 : a > b ? 1 : 0))

const assertYearRangeRefusal = Effect.fnUntraced(function* (input: unknown): Effect.fn.Return<void, DateTime.Utc> {
  const refused = yield* Instant.decodeUnknownEffect(input).pipe(Effect.flip)
  expect(SchemaIssue.makeFormatterStandardSchemaV1()(refused.issue).issues).toStrictEqual([
    { path: [], message: `Expected a value between DateTime.Utc(${firstText}) and DateTime.Utc(${lastText})` }
  ])
})

// The moments just past each end of the four-digit years, generated: what a clock gone wrong or a typed year could be.
const isAfter = S.makeIsGreaterThan({ order: DateTime.Order })
const isBefore = S.makeIsLessThan({ order: DateTime.Order })
const AfterYear9999 = S.DateTimeUtc.check(isAfter(DateTime.makeUnsafe(lastText)))
const BeforeYear0 = S.DateTimeUtc.check(isBefore(DateTime.makeUnsafe(firstText)))

describe("a moment the server recorded", () => {
  it.effect.prop(
    "two moments compare as text the way they compare in time",
    [Arbitrary.schema(Instant), Arbitrary.schema(Instant)],
    Effect.fnUntraced(function* ([a, b]): Effect.fn.Return<void, S.SchemaError> {
      const [textA, textB] = [yield* Instant.encodeEffect(a), yield* Instant.encodeEffect(b)]
      const inTime = DateTime.isLessThan(a, b) ? -1 : DateTime.isGreaterThan(a, b) ? 1 : 0
      expect(textOrder(textA, textB)).toBe(inTime)
    }),
    runs
  )

  it.effect(
    "round-trips both limits on the wire and refuses the adjacent milliseconds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, DateTime.Utc | S.SchemaError> {
      const first = yield* Instant.decodeEffect(firstText)
      const last = yield* Instant.decodeEffect(lastText)
      const [encodedFirst, encodedLast] = [yield* Instant.encodeEffect(first), yield* Instant.encodeEffect(last)]
      expect([encodedFirst, encodedLast]).toEqual([firstText, lastText])

      yield* assertYearRangeRefusal("-000001-12-31T23:59:59.999Z")
      yield* assertYearRangeRefusal("+010000-01-01T00:00:00.000Z")
    })
  )

  it.effect.each([
    ["2024-02-29T00:30:00+05:30", "2024-02-28T19:00:00.000Z"],
    ["2024-02-29T23:15-01:30", "2024-03-01T00:45:00.000Z"],
    ["2024-02-29t12:30:45.123456z", "2024-02-29T12:30:45.123Z"],
    ["2024-02-29T12:30:45+0530", "2024-02-29T07:00:45.000Z"],
    ["2024-02-29T24:00:00Z", "2024-03-01T00:00:00.000Z"],
    ["0000-02-29T00:00Z", "0000-02-29T00:00:00.000Z"],
    ["+010000-01-01T00:00:00+00:01", "9999-12-31T23:59:00.000Z"]
  ] as const)(
    "decodes %s with its explicit zone and writes %s",
    Effect.fnUntraced(function* ([text, expected]): Effect.fn.Return<void, S.SchemaError> {
      const at = yield* Instant.decodeEffect(text)
      const encoded = yield* Instant.encodeEffect(at)
      expect(encoded).toBe(expected)
    })
  )

  it.each([
    "3/4/26",
    "2026-12-04",
    "2026-12-04T12:30:45",
    "2026-12-04T12:30:45Z\n",
    "2026-12-04T12:30:45+01:60",
    "2026-12-04T12:30:45+24:00",
    "2026-12-04T24:00:00.001Z",
    "2026-02-30T12:30:45+01:00",
    "2023-02-29T12:30:45Z",
    "2026-04-31T00:00Z",
    "0000-01-01T00:00:00+00:01",
    "9999-12-31T23:59:59-00:01"
  ])("refuses invalid explicit-zone input %s", (text) => assertNone(Instant.decodeOption(text)))

  it.effect.prop(
    "past year 9999 or before year 0 is refused",
    [Arbitrary.schema(AfterYear9999), Arbitrary.schema(BeforeYear0)],
    Effect.fnUntraced(function* ([late, early]): Effect.fn.Return<void, DateTime.Utc> {
      yield* late.pipe(DateTime.formatIso, assertYearRangeRefusal)
      yield* early.pipe(DateTime.formatIso, assertYearRangeRefusal)
    }),
    runs
  )

  // Compared as moments are, by their milliseconds since 1970.
  it.effect("reads back as the moment it was written as", () =>
    new TestSchema.Asserts(Instant).verifyRoundTripEffect(runs.arbitrary)
  )
})
