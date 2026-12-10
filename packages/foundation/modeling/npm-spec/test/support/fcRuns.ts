import { assert, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

/**
 * Bound fast-check runs for property suites in `@beep/npm-spec`.
 *
 * @category constructors
 */
export const fcRuns = (defaultRuns: number): { readonly numRuns: number } => ({
  numRuns: defaultRuns
})

/**
 * Default fast-check options shared across property suites.
 *
 * @category constants
 */
export const defaultRuns = { arbitrary: fcRuns(100) }

/**
 * Assert that a codec round-trips every generated value through its encoded representation.
 *
 * @category combinators
 */
export const roundTrips: {
  <T, E>(name: string, schema: S.Codec<T, E>, generation?: S.Schema<T>): void
  <T, E>(schema: S.Codec<T, E>, generation?: S.Schema<T>): (name: string) => void
} = dual(
  (args) => typeof args[0] === "string",
  <T, E>(name: string, schema: S.Codec<T, E>, generation: S.Schema<T> = schema): void => {
    const equivalent = S.toEquivalence(schema)
    it.effect.prop(
      `${name}: decoding an encoded value succeeds and preserves it`,
      [Arbitrary.schema(generation)],
      Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
        const encoded = yield* S.encodeEffect(schema)(value)
        const decoded = yield* S.decodeEffect(schema)(encoded)
        assertTrue(equivalent(decoded, value))
        const reencoded = yield* S.encodeEffect(schema)(decoded)
        assert.deepStrictEqual(reencoded, encoded)
      }),
      defaultRuns
    )
  }
)
