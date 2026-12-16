import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { GuardMeasurement, GuardReason } from "@beep/glob/GlobGuard"

import { GuardExceeded, InvalidCap } from "../../src/internal/limits.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const roundTrips: {
  <T, E>(name: string, schema: S.Codec<T, E>): void
  <T, E>(schema: S.Codec<T, E>): (name: string) => void
} = dual(2, <T, E>(name: string, schema: S.Codec<T, E>): void => {
  it.effect.prop(
    `${name}: decode(encode(x)) equals x without failure`,
    [Arbitrary.schema(schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(schema)(value)
      const decoded = yield* S.decodeEffect(schema)(encoded)
      assert.isTrue(S.toEquivalence(schema)(decoded, value))
      const value1 = yield* S.encodeEffect(schema)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
})
describe("guard schema property floor", () => {
  it.effect(
    "round-trips the overflow sentinel and compares measurements",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(GuardMeasurement)(Number.POSITIVE_INFINITY)
      assert.strictEqual(encoded, Number.POSITIVE_INFINITY)
      const decoded = yield* S.decodeEffect(GuardMeasurement)(encoded)
      assert.strictEqual(decoded, Number.POSITIVE_INFINITY)
      const equivalent = S.toEquivalence(GuardMeasurement)
      assert.isTrue(equivalent(decoded, Number.POSITIVE_INFINITY))
      assert.isFalse(equivalent(decoded, 100_000))
    })
  )
  roundTrips("InvalidCap", InvalidCap)
  roundTrips("GuardReason", GuardReason)
  roundTrips("GuardMeasurement", GuardMeasurement)
  roundTrips("GuardExceeded", GuardExceeded)
})

describe("guard signal name", () => {
  it.effect("uses the GuardExceeded class name", () =>
    Effect.sync(() => {
      assert.strictEqual(GuardExceeded.fromReason("PatternTooLong", 65_536, 65_537).name, "@beep/glob/GuardExceeded")
    })
  )
})
