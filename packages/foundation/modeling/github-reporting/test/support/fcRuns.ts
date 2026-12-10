/**
 * The run count and shared schema round-trip helper for this package's property tests.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

/**
 * The options of a property test that runs its property the given number of times.
 *
 * @category constructors
 */
export const fcRuns = (runs: number): Arbitrary.CheckOptions & { readonly runs: number } => ({ runs })

const assertCodecRoundTrip = <T, E>(params: {
  readonly schema: S.Codec<T, E>
  readonly sample: T
}): Effect.Effect<void, S.SchemaError> => {
  const equivalent = S.toEquivalence(params.schema)
  return S.encodeEffect(params.schema)(params.sample).pipe(
    Effect.flatMap((encoded) =>
      S.decodeEffect(params.schema)(encoded).pipe(
        Effect.flatMap((decoded) => {
          assertTrue(equivalent(decoded, params.sample))
          return S.encodeEffect(params.schema)(decoded).pipe(
            Effect.map((reencoded) => {
              assert.deepStrictEqual(reencoded, encoded)
            })
          )
        })
      )
    )
  )
}

/**
 * Assert that `decode(encode(x))` round-trips and re-encodes identically.
 *
 * @category combinators
 */
export const roundTrips = <T, E>(params: { readonly name: string; readonly schema: S.Codec<T, E> }): void => {
  it.effect.prop(
    `${params.name}: decode(encode(x)) equals x and never fails`,
    [Arbitrary.schema(params.schema)],
    ([sample]) => assertCodecRoundTrip({ schema: params.schema, sample }),
    { arbitrary: fcRuns(100) }
  )
}
