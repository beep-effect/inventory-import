/**
 * The round-trip check this package's schema property tests share.
 *
 * @packageDocumentation
 */

import { assert } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

/**
 * Encodes a value with its schema, decodes the result, and asserts the decoded
 * value equals the original.
 *
 * @category programs
 */
export const assertSchemaRoundTrip = Effect.fnUntraced(function* <
  Schema extends S.Codec<unknown, unknown, never, never>
>(check: { readonly schema: Schema; readonly value: Schema["Type"] }): Effect.fn.Return<void, S.SchemaError> {
  const encoded = yield* S.encodeEffect(check.schema)(check.value)
  const decoded = yield* S.decodeUnknownEffect(check.schema)(encoded)
  assert.isTrue(S.toEquivalence(check.schema)(decoded, check.value))
})
