/**
 * Compare exact byte windows on the rebuild machine. No candidate bytes leave the matcher.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Digest from "effect/crypto/Digest"

import type { Sha256 } from "@beep/agent-record-model/Common"

/**
 * The length is in stored UTF-8 bytes, independent of JavaScript string length.
 *
 * @category models
 */
export interface Fingerprint {
  readonly fingerprint: Sha256
  readonly byteLength: number
}

/**
 * Return the chunks touched by any matching window; consecutive calls can carry only the remaining suffix.
 *
 * @category getters
 */
export const scanChunks = Effect.fn("erase.scanChunks")(function* (input: {
  readonly target: Fingerprint
  readonly chunks: ReadonlyArray<{ readonly bytes: Uint8Array; readonly key: string }>
}): Effect.fn.Return<HashSet.HashSet<string>, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  const { byteLength, fingerprint } = input.target
  const length = A.reduce(input.chunks, 0, (sum, chunk) => sum + chunk.bytes.length)
  let matches = HashSet.empty<string>()
  if (length < byteLength) return matches
  const bytes =
    A.isReadonlyArrayNonEmpty(input.chunks) && input.chunks.length === 1
      ? A.headNonEmpty(input.chunks).bytes
      : new Uint8Array(length)
  if (input.chunks.length > 1) {
    let position = 0
    for (const chunk of input.chunks) {
      bytes.set(chunk.bytes, position)
      position += chunk.bytes.length
    }
  }
  for (let offset = 0; offset <= length - byteLength; offset++) {
    if ((yield* digest.digestHex(Digest.sha256, bytes.subarray(offset, offset + byteLength))) !== fingerprint) continue
    let start = 0
    for (const chunk of input.chunks) {
      const end = start + chunk.bytes.length
      if (start < offset + byteLength && end > offset) matches = HashSet.add(matches, chunk.key)
      start = end
    }
  }
  return matches
})
