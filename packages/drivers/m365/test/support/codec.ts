/**
 * Codec checks of this package's tests, each reading the schema it is given: a value survives its encoded shape, and a
 * wire input encodes back to exactly the shape Graph or a caller sends.
 *
 * @packageDocumentation
 */

import { assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

/**
 * Asserts that a value encodes, decodes back to an equivalent value, and encodes again to the same encoded shape.
 *
 * @category predicates
 */
export const assertRoundTrip = <A, I>(input: { readonly schema: S.Codec<A, I>; readonly value: A }): void => {
  const encoded = Result.getOrThrow(S.encodeResult(input.schema)(input.value))
  const decoded = Result.getOrThrow(S.decodeUnknownResult(input.schema)(encoded))

  deepStrictEqual(Result.getOrThrow(S.encodeResult(input.schema)(decoded)), encoded)
  assertTrue(S.toEquivalence(input.schema)(decoded, input.value))
}

/**
 * Asserts that a value encodes to exactly the given encoded shape.
 *
 * @category predicates
 */
export const assertEncoded = <A, I>(input: {
  readonly schema: S.Codec<A, I>
  readonly value: A
  readonly encoded: unknown
}): void => deepStrictEqual(Result.getOrThrow(S.encodeResult(input.schema)(input.value)), input.encoded)

/**
 * Decodes a wire input, asserts that it encodes back to exactly the given encoded shape, and gives the decoded value.
 *
 * @category predicates
 */
export const assertWire = <A, I>(input: {
  readonly schema: S.Codec<A, I>
  readonly input: unknown
  readonly encoded: unknown
}): A => {
  const value = Result.getOrThrow(S.decodeUnknownResult(input.schema)(input.input))
  assertEncoded({ schema: input.schema, value, encoded: input.encoded })
  return value
}
