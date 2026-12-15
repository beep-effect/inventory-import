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

interface Codec<T, E> {
  readonly encode: (value: T) => Effect.Effect<E, S.SchemaError>
  readonly decode: (encoded: E) => Effect.Effect<T, S.SchemaError>
  readonly equivalent: (left: T, right: T) => boolean
}

const codecOf = <T, E>(schema: S.Codec<T, E>): Codec<T, E> => ({
  encode: S.encodeEffect(schema),
  decode: S.decodeEffect(schema),
  equivalent: S.toEquivalence(schema)
})

/**
 * Registers a property test: encoding then decoding any value of `schema` gives
 * back an equivalent value, decoding never fails, and encoding is stable.
 *
 * @category constructors
 */
export const roundTrips = <T, E>({ name, schema }: { readonly name: string; readonly schema: S.Codec<T, E> }): void => {
  const codec = codecOf(schema)
  it.effect.prop(
    `${name}: decode(encode(x)) equals x and decoding never fails`,
    { value: Arbitrary.schema(schema) },
    Effect.fnUntraced(function* ({ value }): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* codec.encode(value)
      const decoded = yield* codec.decode(encoded)
      assertTrue(codec.equivalent(decoded, value))
      const reencoded = yield* codec.encode(decoded)
      assert.deepStrictEqual(reencoded, encoded)
    }),
    { arbitrary: fcRuns(100) }
  )
}
