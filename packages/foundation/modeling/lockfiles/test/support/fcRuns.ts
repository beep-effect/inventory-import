/**
 * Fast-check run budget and codec round-trip assertions for `@beep/lockfiles` property suites.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

type LockfileRoundTrips = {
  <T, E>(schema: S.Codec<T, E>): (name: string) => void
  <T, E>(name: string, schema: S.Codec<T, E>): void
}

/**
 * Assert that a codec round-trips values produced by an explicit generator schema.
 *
 * @category combinators
 */
export const roundTripsWith = <T, E>(params: {
  readonly name: string
  readonly schema: S.Codec<T, E>
  readonly generation: S.Schema<T>
}): void => {
  const equivalent = S.toEquivalence(params.schema)
  const encode = S.encodeEffect(params.schema)
  const decode = S.decodeEffect(params.schema)
  it.effect.prop(
    `${params.name}: encoded values decode without failure and preserve the model`,
    [Arbitrary.schema(params.generation)],
    Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* encode(sample)
      const decoded = yield* decode(encoded)
      assertTrue(equivalent(decoded, sample))
      const reencoded = yield* encode(decoded)
      assert.deepStrictEqual(reencoded, encoded)
    }),
    defaultRuns
  )
}

/**
 * Default fast-check options shared across lockfile property suites.
 *
 * @category constants
 */
export const defaultRuns = { arbitrary: { runs: 100 } } as const

/**
 * Assert that a codec round-trips values generated directly by the schema itself.
 *
 * @category combinators
 */
export const roundTrips: LockfileRoundTrips = dual(2, function <T, E>(name: string, schema: S.Codec<T, E>): void {
  return roundTripsWith({ name, schema, generation: schema })
})
