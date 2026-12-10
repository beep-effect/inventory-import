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
  const equivalent = S.toEquivalence(schema)
  const checkSample = ([sample]: readonly [T]): Effect.Effect<void, S.SchemaError> =>
    Effect.Do.pipe(
      Effect.bind("wire", () => S.encodeEffect(schema)(sample)),
      Effect.bind("decoded", ({ wire }) => S.decodeEffect(schema)(wire)),
      Effect.tap(({ decoded }) =>
        Effect.sync(() => {
          assertTrue(equivalent(decoded, sample))
        })
      ),
      Effect.bind("rewired", ({ decoded }) => S.encodeEffect(schema)(decoded)),
      Effect.tap(({ rewired, wire }) =>
        Effect.sync(() => {
          assert.deepStrictEqual(rewired, wire)
        })
      ),
      Effect.asVoid
    )
  it.effect.prop(
    `${name}: decode(encode(x)) equals x and never fails`,
    [Arbitrary.schema(schema)],
    checkSample,
    defaultRuns
  )
})
