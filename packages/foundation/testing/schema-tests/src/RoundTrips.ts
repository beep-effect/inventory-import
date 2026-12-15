/**
 * The schema round-trip property a package's property tests run over its schemas: encoding a generated value and
 * decoding it back gives an equivalent value, and encoding that again gives the same encoded value.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

/**
 * The schema a round trip is run over, and the name its property is reported under.
 *
 * @category models
 */
export interface RoundTrip<T, E> {
  /**
   * The name the property is reported under, usually the schema's own.
   */
  readonly name: string
  /**
   * The schema whose values are generated, encoded and decoded.
   */
  readonly schema: S.Codec<T, E>
}

/**
 * Registers a property test that `decode(encode(x))` is equivalent to `x` and re-encodes to the same encoded value,
 * for a hundred values generated from the schema.
 *
 * **When to use**
 *
 * In a property test file, once per schema, at the level where `it` may be called (a module or a `describe`).
 *
 * **Example** (Registering the round trip of a schema)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { roundTrips } from "@beep/schema-tests/RoundTrips"
 *
 * const registerName = (): void => roundTrips({ name: "Name", schema: S.String })
 * typeof registerName // => "function"
 * ```
 *
 * @category programs
 */
export const roundTrips = <T, E>(subject: RoundTrip<T, E>): void => {
  const equivalent = S.toEquivalence(subject.schema)
  const encode = S.encodeEffect(subject.schema)
  const decode = S.decodeEffect(subject.schema)
  it.effect.prop(
    `${subject.name}: decode(encode(x)) preserves x and re-encodes identically`,
    [Arbitrary.schema(subject.schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* encode(value)
      const decoded = yield* decode(encoded)
      assertTrue(equivalent(decoded, value))
      const reencoded = yield* encode(decoded)
      assert.deepStrictEqual(reencoded, encoded)
    }),
    { arbitrary: { runs: 100 } }
  )
}
