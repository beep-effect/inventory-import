/**
 * The schema round-trip property every property test of this package runs over its schemas.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { fcRuns } from "./fcRuns.ts"

/**
 * The schema a round trip is run over, and the name its property is reported under.
 *
 * @category models
 */
export interface RoundTrip<T, E> {
  readonly name: string
  readonly schema: S.Codec<T, E>
}

/**
 * Assert that `decode(encode(x))` is equivalent to `x` and re-encodes to the same encoded value, for generated `x`.
 *
 * @category constructors
 */
export const roundTrips = <T, E>(params: RoundTrip<T, E>): void => {
  const equivalent = S.toEquivalence(params.schema)
  const encode = S.encodeEffect(params.schema)
  const decode = S.decodeEffect(params.schema)
  it.effect.prop(
    `${params.name}: decode(encode(x)) preserves x and re-encodes identically`,
    [Arbitrary.schema(params.schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* encode(value)
      const decoded = yield* decode(encoded)
      assertTrue(equivalent(decoded, value))
      const reencoded = yield* encode(decoded)
      assert.deepStrictEqual(reencoded, encoded)
    }),
    { arbitrary: fcRuns(100) }
  )
}
