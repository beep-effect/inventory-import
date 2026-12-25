/**
 * Compare exact byte windows on the rebuild machine. No candidate bytes leave the matcher.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Stream from "effect/Stream"
import * as Digest from "effect/crypto/Digest"

import type { Sha256 } from "@beep/agent-record-model/Common"

/**
 * The length is in the captured text's UTF-8 bytes, out of its frame and independent of JavaScript string length.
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
  if (length < byteLength || Number.isNaN(byteLength)) return HashSet.empty<string>()
  const bytes =
    A.isReadonlyArrayNonEmpty(input.chunks) && input.chunks.length === 1
      ? A.headNonEmpty(input.chunks).bytes
      : Bytes.concat(A.map(input.chunks, (chunk) => chunk.bytes))
  return yield* Stream.runFoldEffect(
    Stream.range(0, length - byteLength),
    HashSet.empty<string>,
    Effect.fnUntraced(function* (matches, offset): Effect.fn.Return<HashSet.HashSet<string>> {
      if ((yield* digest.digestHex(Digest.sha256, bytes.subarray(offset, offset + byteLength))) !== fingerprint)
        return matches
      return A.reduce(input.chunks, { matches, start: 0 }, (state, chunk) => {
        const end = state.start + chunk.bytes.length
        const overlaps = state.start < offset + byteLength && end > offset
        return { matches: overlaps ? HashSet.add(state.matches, chunk.key) : state.matches, start: end }
      }).matches
    })
  )
})
