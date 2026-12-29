/**
 * SHA-256 of a text, for the digests two sides compare.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Digest from "effect/crypto/Digest"

const encoder = new TextEncoder()

/**
 * The SHA-256 of a text's UTF-8 bytes, as 64 lowercase hexadecimal digits.
 *
 * @category converting
 */
export const sha256 = Effect.fnUntraced(function* (text: string): Effect.fn.Return<string, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  return yield* digest.digestHex(Digest.sha256, encoder.encode(text))
})
