import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { Comparator, InvalidComparatorError } from "@beep/semver/Comparator"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const roundTrips: {
  <T, E>(schema: S.Codec<T, E>): (name: string) => void
  <T, E>(name: string, schema: S.Codec<T, E>): void
} = dual(2, <T, E>(name: string, schema: S.Codec<T, E>): void => {
  it.effect.prop(
    `${name}: encoding then decoding preserves the value and never fails`,
    [Arbitrary.schema(schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(schema)(value)
      const decoded = yield* S.decodeEffect(schema)(encoded)
      assert.isTrue(S.toEquivalence(schema)(value, decoded))
      const value1 = yield* S.encodeEffect(schema)(decoded)
      assert.deepStrictEqual(value1, encoded)
    }),
    runs
  )
})

describe("Comparator property floor", () => {
  roundTrips("Comparator", Comparator)
  roundTrips("Comparator.FromString", Comparator.FromString)
  roundTrips("InvalidComparatorError", InvalidComparatorError)
  it.effect.prop(
    "parse and parseResult preserve canonical comparator formatting",
    [Arbitrary.schema(Comparator)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, InvalidComparatorError | S.SchemaError> {
      const text = value.toString()
      assert.strictEqual(inspect(value), text)
      const parsed = yield* Comparator.parse(` ${text} `)
      const value2 = yield* S.encodeEffect(Comparator)(parsed)
      const value4 = yield* S.encodeEffect(Comparator)(value)
      assert.deepStrictEqual(value2, value4)
      assert.strictEqual(parsed.toString(), text)
      const again = yield* Effect.fromResult(Comparator.parseResult(parsed.toString()))
      const value3 = yield* S.encodeEffect(Comparator)(again)
      const value5 = yield* S.encodeEffect(Comparator)(parsed)
      assert.deepStrictEqual(value3, value5)
    }),
    runs
  )
})

const inspect = (value: unknown): unknown => {
  const key = Symbol.for("nodejs.util.inspect.custom")
  if (P.hasProperty(value, key) && P.isFunction(value[key])) return value[key].call(value)
  return assert.fail("Expected a custom inspection method")
}
