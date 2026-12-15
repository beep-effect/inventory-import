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
export const roundTrips = <T, E>(subject: { readonly name: string; readonly schema: S.Codec<T, E> }): void => {
  const encode = S.encodeEffect(subject.schema)
  const decode = S.decodeEffect(subject.schema)
  const equivalent = S.toEquivalence(subject.schema)
  it.effect.prop(
    `${subject.name}: decode(encode(x)) equals x and decoding never fails`,
    { value: Arbitrary.schema(subject.schema) },
    Effect.fnUntraced(function* ({ value }): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* encode(value)
      const decoded = yield* decode(encoded)
      assertTrue(equivalent(decoded, value))
      const reencoded = yield* encode(decoded)
      assert.deepStrictEqual(reencoded, encoded)
    }),
    { arbitrary: fcRuns(100) }
  )
}
