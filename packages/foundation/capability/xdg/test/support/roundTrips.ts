/**
 * The round-trip law every schema of this package is held to.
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
 * Registers a property test: encoding then decoding any value of `schema` gives
 * back an equivalent value, decoding never fails, and encoding is stable.
 *
 * @category constructors
 */
export const roundTrips = <T, E>({ name, schema }: { readonly name: string; readonly schema: S.Codec<T, E> }): void => {
  const equivalent = S.toEquivalence(schema)
  it.effect.prop(
    `${name}: decode(encode(x)) equals x and decoding never fails`,
    [Arbitrary.schema(schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(schema)(value)
      const decoded = yield* S.decodeEffect(schema)(encoded)
      assertTrue(equivalent(decoded, value))
      assert.deepStrictEqual(yield* S.encodeEffect(schema)(decoded), encoded)
    }),
    { arbitrary: fcRuns(100) }
  )
}
