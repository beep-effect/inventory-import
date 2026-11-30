/**
 * A moment the server recorded travels as ISO text, and the text is what a store compares (`createdAt < before`) and
 * what a list is sorted by. So the text of any two moments the schema accepts sorts exactly as the moments do, and a
 * moment whose ISO text would not (a year past 9999 is written `+010000-…`, a year before 0 `-000001-…`) is refused.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"

import { Instant } from "@inventory/kernel/Text"

const runs = { arbitrary: { runs: 500 } }
const written = S.encodeEffect(Instant)
const firstText = "0000-01-01T00:00:00.000Z"
const lastText = "9999-12-31T23:59:59.999Z"

/** Text compared code unit by code unit, as SQLite's BINARY collation and a plain sort do. */
const textOrder: {
  (b: string): (a: string) => -1 | 0 | 1
  (a: string, b: string): -1 | 0 | 1
} = dual(2, (a: string, b: string): -1 | 0 | 1 => (a < b ? -1 : a > b ? 1 : 0))

const assertYearRangeRefusal = Effect.fnUntraced(function* (input: unknown): Effect.fn.Return<void, DateTime.Utc> {
  const refused = yield* S.decodeUnknownEffect(Instant)(input).pipe(Effect.flip)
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
      const [textA, textB] = [yield* written(a), yield* written(b)]
      const inTime = DateTime.isLessThan(a, b) ? -1 : DateTime.isGreaterThan(a, b) ? 1 : 0
      expect(textOrder(textA, textB)).toBe(inTime)
    }),
    runs
  )

  it.effect("round-trips both limits on the wire and refuses the adjacent milliseconds", () =>
    Effect.gen(function* () {
      const first = yield* S.decodeEffect(Instant)(firstText)
      const last = yield* S.decodeEffect(Instant)(lastText)
      const [encodedFirst, encodedLast] = [yield* written(first), yield* written(last)]
      expect([encodedFirst, encodedLast]).toEqual([firstText, lastText])

      yield* assertYearRangeRefusal("-000001-12-31T23:59:59.999Z")
      yield* assertYearRangeRefusal("+010000-01-01T00:00:00.000Z")
    })
  )

  it.effect.prop(
    "past year 9999 or before year 0 is refused",
    [Arbitrary.schema(AfterYear9999), Arbitrary.schema(BeforeYear0)],
    Effect.fnUntraced(function* ([late, early]): Effect.fn.Return<void, DateTime.Utc> {
      yield* late.pipe(DateTime.formatIso, assertYearRangeRefusal)
      yield* early.pipe(DateTime.formatIso, assertYearRangeRefusal)
    }),
    runs
  )

  it.effect.prop(
    "reads back as the moment it was written as",
    [Arbitrary.schema(Instant)],
    Effect.fnUntraced(function* ([moment]): Effect.fn.Return<void, S.SchemaError> {
      const text = yield* written(moment)
      const read = yield* S.decodeEffect(Instant)(text)
      expect(DateTime.toEpochMillis(read)).toBe(DateTime.toEpochMillis(moment))
    }),
    runs
  )
})
