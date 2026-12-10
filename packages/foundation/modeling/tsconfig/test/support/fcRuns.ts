/**
 * Shared property-test helpers for `@beep/tsconfig`.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

/**
 * The options of a property test that runs its property the given number of times.
 *
 * @category constructors
 */
export const fcRuns = (runs: number): Arbitrary.CheckOptions & { readonly runs: number } => ({ runs })

const defaultRuns = { arbitrary: fcRuns(100) }

/**
 * Verifies encode-decode structural round-trip fidelity for a schema.
 *
 * @category constructors
 */
export const roundTrips = <T, E>(params: {
  readonly name: string
  readonly schema: S.Codec<T, E>
  readonly canonicalize?: (value: T) => T
}): void => {
  const equivalent = S.toEquivalence(params.schema)
  const canonicalize = O.match(O.fromUndefinedOr(params.canonicalize), {
    onNone: () => identity<T>,
    onSome: identity
  })
  it.effect.prop(
    `${params.name}: encoding decodes successfully to an equivalent value`,
    [Arbitrary.schema(params.schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(params.schema)(value)
      const decoded = yield* S.decodeEffect(params.schema)(encoded)
      assertTrue(equivalent(decoded, canonicalize(value)))
      const reencoded = yield* S.encodeEffect(params.schema)(decoded)
      assert.deepStrictEqual(reencoded, encoded)
    }),
    defaultRuns
  )
}
