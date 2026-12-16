/**
 * The run count and shared schema round-trip helper for this package's property tests.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

/**
 * The options of a property test that runs its property the given number of times.
 *
 * @category constructors
 */
export const fcRuns = (runs: number): Arbitrary.CheckOptions & { readonly runs: number } => ({ runs })

const defaultRuns = { arbitrary: fcRuns(100) }

/**
 * Assert that `decode(encode(x))` round-trips and re-encodes identically.
 *
 * @category combinators
 */
export const roundTrips: {
  <T, E>(name: string, schema: S.Codec<T, E>): void
  <T, E>(schema: S.Codec<T, E>): (name: string) => void
} = dual(2, <T, E>(name: string, schema: S.Codec<T, E>): void => {
  const encode = S.encodeEffect(schema)
  const decode = S.decodeEffect(schema)
  const equivalent = S.toEquivalence(schema)
  it.effect.prop(
    `${name}: decode(encode(x)) equals x and never fails`,
    [Arbitrary.schema(schema)],
    Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, S.SchemaError> {
      const wire = yield* encode(sample)
      const roundTripped = yield* decode(wire)
      assertTrue(equivalent(roundTripped, sample))
      const rewired = yield* encode(roundTripped)
      assert.deepStrictEqual(rewired, wire)
    }),
    defaultRuns
  )
})
