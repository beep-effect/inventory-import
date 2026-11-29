/**
 * A moment D1 stores is compared as text: `createdAt < before`, `createdAt >= since`. SQLite compares TEXT byte by
 * byte, so the text a moment is bound as must sort exactly as the moments do, for any two the schema accepts.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { D1Instant } from "@beep/d1/D1Instant"

const runs = { arbitrary: { runs: 500 } }
const bound = S.encodeEffect(D1Instant)
const read = S.decodeEffect(D1Instant)

describe("a moment as D1 stores it", () => {
  it.effect("includes both four-digit year endpoints and rejects their adjacent instants", () =>
    Effect.gen(function* () {
      const endpoints = ["0000-01-01T00:00:00.000Z", "9999-12-31T23:59:59.999Z"]
      const outside = ["-000001-12-31T23:59:59.999Z", "+010000-01-01T00:00:00.000Z"]
      const instants = yield* Effect.forEach(endpoints, (text) => read(text), { concurrency: 1 })
      const encoded = yield* Effect.forEach(instants, (instant) => bound(instant), { concurrency: 1 })
      expect(encoded).toEqual(endpoints)
      const decodeFailures = yield* Effect.forEach(outside, (text) => read(text).pipe(Effect.flip), { concurrency: 1 })
      const encodeFailures = yield* Effect.forEach(
        A.map(outside, DateTime.makeUnsafe),
        (instant) => bound(instant).pipe(Effect.flip),
        { concurrency: 1 }
      )
      expect(A.every(decodeFailures, S.isSchemaError)).toBe(true)
      expect(A.every(encodeFailures, S.isSchemaError)).toBe(true)
    })
  )

  it.effect.prop(
    "two moments compare as text the way they compare in time",
    [Arbitrary.schema(D1Instant), Arbitrary.schema(D1Instant)],
    Effect.fnUntraced(function* ([a, b]: readonly [D1Instant, D1Instant]): Effect.fn.Return<void, S.SchemaError> {
      const [textA, textB] = [yield* bound(a), yield* bound(b)]
      // SQLite's BINARY collation on ASCII text is the order of code units, shorter first on a common prefix.
      expect(Str.Order(textA, textB)).toBe(DateTime.Order(a, b))
    }),
    runs
  )

  it.effect.prop(
    "reads back as the moment it was bound as",
    [Arbitrary.schema(D1Instant)],
    Effect.fnUntraced(function* ([moment]: readonly [D1Instant]): Effect.fn.Return<void, S.SchemaError> {
      const text = yield* bound(moment)
      const decoded = yield* read(text)
      expect(DateTime.toEpochMillis(decoded)).toBe(DateTime.toEpochMillis(moment))
    }),
    runs
  )
})
