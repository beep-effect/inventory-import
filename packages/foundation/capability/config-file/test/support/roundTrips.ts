/**
 * The schema round-trip property this package's property tests share.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { fcRuns } from "./fcRuns.ts"

/**
 * Declares a property test that encodes generated values of a schema, decodes them back and expects the same value
 * and the same encoding.
 *
 * @category constructors
 */
export const roundTrips = <T, E>(subject: { readonly name: string; readonly schema: S.Codec<T, E> }): void => {
  it.effect.prop(
    `${subject.name}: decoding an encoded value succeeds and recovers the value`,
    [Arbitrary.schema(subject.schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(subject.schema)(value)
      const decoded = yield* S.decodeEffect(subject.schema)(encoded)
      assert.isTrue(S.toEquivalence(subject.schema)(decoded, value))
      const again = yield* S.encodeEffect(subject.schema)(decoded)
      assert.deepStrictEqual(again, encoded)
    }),
    { arbitrary: fcRuns(100) }
  )
}
