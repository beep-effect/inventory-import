/**
 * A moment D1 stores is compared as text: `createdAt < before`, `createdAt >= since`. SQLite compares TEXT byte by
 * byte, so the text a moment is bound as must sort exactly as the moments do, for any two the schema accepts.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { D1Instant } from "@beep/d1/D1Instant"

const runs = { arbitrary: { runs: 500 } }
const instants = new TestSchema.Asserts(D1Instant)

describe("a moment as D1 stores it", () => {
  // The first and the last moment with a four-digit year.
  it.effect.each(["0000-01-01T00:00:00.000Z", "9999-12-31T23:59:59.999Z"])(
    "reads %s and binds it as itself",
    Effect.fnUntraced(function* (text: string): Effect.fn.Return<void> {
      const moment = DateTime.makeUnsafe(text)
      yield* instants.decoding().succeedEffect(text, moment)
      yield* instants.encoding().succeedEffect(moment, text)
    })
  )

  // The moment just outside each: written with a sign and six digits, which would sort before 1970.
  it.effect.each(["-000001-12-31T23:59:59.999Z", "+010000-01-01T00:00:00.000Z"])(
    "refuses to read %s, or to bind it",
    Effect.fnUntraced(function* (text: string): Effect.fn.Return<void, DateTime.Utc | string> {
      const unread = yield* Effect.flip(D1Instant.decodeEffect(text))
      const unbound = yield* DateTime.makeUnsafe(text).pipe(D1Instant.encodeEffect, Effect.flip)
      assertTrue(S.isSchemaError(unread))
      assertTrue(S.isSchemaError(unbound))
    })
  )

  // The same moment in another form would sort elsewhere as text: only the form it is written in is read.
  it.effect.each([
    "2026-11-22T11:00:00+01:00",
    "2026-11-22T10:00:00Z",
    "2026-11-22T10:00:00.000+00:00",
    "2026-11-22 10:00:00",
    "2026-02-30T00:00:00.000Z"
  ])(
    "refuses to read %s, which is not the form a moment is written in",
    Effect.fnUntraced(function* (text: string): Effect.fn.Return<void, DateTime.Utc> {
      const unread = yield* Effect.flip(D1Instant.decodeEffect(text))
      expect(unread.message).toContain("an instant written as YYYY-MM-DDTHH:mm:ss.sssZ in UTC")
    })
  )

  it.effect.prop(
    "two moments compare as text the way they compare in time",
    [Arbitrary.schema(D1Instant), Arbitrary.schema(D1Instant)],
    Effect.fnUntraced(function* ([a, b]: readonly [D1Instant, D1Instant]): Effect.fn.Return<void, S.SchemaError> {
      const [textA, textB] = [yield* D1Instant.encodeEffect(a), yield* D1Instant.encodeEffect(b)]
      // SQLite's BINARY collation on ASCII text is the order of code units, shorter first on a common prefix.
      expect(Str.Order(textA, textB)).toBe(DateTime.Order(a, b))
    }),
    runs
  )

  it.effect("reads back as the moment it was bound as", () => instants.verifyRoundTripEffect(runs.arbitrary))
})
