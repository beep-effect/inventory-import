/**
 * Fast-check run budget and codec round-trip helper for `@beep/sbom` property tests.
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
 * Bound fast-check runs for `@beep/sbom` property tests.
 *
 * @category constructors
 */
export const fcRuns = (runs: number): Arbitrary.CheckOptions & { readonly runs: number } => ({ runs })

/**
 * Default fast-check options for `@beep/sbom` property suites.
 *
 * @category constants
 */
export const defaultRuns = { arbitrary: fcRuns(100) } as const

interface SbomRoundTrips {
  <T, E>(schema: S.Codec<T, E>): (name: string) => void
  <T, E>(name: string, schema: S.Codec<T, E>): void
}

/**
 * Assert that a codec round-trips every generated value through its encoded representation.
 *
 * @category combinators
 */
export const roundTrips: SbomRoundTrips = dual(2, function <T, E>(name: string, schema: S.Codec<T, E>): void {
  const same = S.toEquivalence(schema)
  it.effect.prop(
    name,
    [Arbitrary.schema(schema)],
    Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, S.SchemaError> {
      const wire = yield* S.encodeEffect(schema)(sample)
      const roundTripped = yield* S.decodeEffect(schema)(wire)
      assertTrue(same(roundTripped, sample))
      const stable = yield* S.encodeEffect(schema)(roundTripped)
      assert.deepStrictEqual(stable, wire)
    }),
    defaultRuns
  )
})
