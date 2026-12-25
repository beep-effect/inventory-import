/**
 * Compare exact byte windows on the rebuild machine. No candidate bytes leave the matcher.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bytes from "effect/Bytes"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { Sha256 } from "@beep/agent-record-model/Common"

import { Fingerprint, RollingChecksum } from "./Fingerprint.schema.ts"
import { candidateOffsets, checksumOf } from "./RollingChecksum.rules.ts"

/**
 * Take the fingerprint of a secret's UTF-8 bytes, which is all that an erase is told of it.
 *
 * @see {@link scanChunks} for the search that uses it
 * @category getters
 */
export const fingerprintOf = Effect.fn("erase.fingerprintOf")(function* (
  bytes: Uint8Array
): Effect.fn.Return<Fingerprint, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  const hex = yield* digest.digestHex(Digest.sha256, bytes)
  return Fingerprint.make({
    fingerprint: Sha256.make(hex),
    byteLength: bytes.length,
    checksum: O.some(RollingChecksum.make(pipe(checksumOf(bytes).toString(16), Str.padStart(4, "0"))))
  })
})

/** The offsets worth hashing: those where the checksum agrees, or every one when none was given. */
const offsetsOf = (input: { readonly target: Fingerprint; readonly bytes: Uint8Array }): Iterable<number> => {
  const { bytes, target } = input
  const { byteLength, checksum } = target
  if (bytes.length < byteLength) return A.empty()
  return O.match(checksum, {
    onNone: () => Iterable.range(0, bytes.length - byteLength),
    onSome: (hex): Iterable<number> => candidateOffsets({ bytes, byteLength, checksum: Number.parseInt(hex, 16) })
  })
}

/**
 * Return the chunks touched by any matching window; consecutive calls can carry only the remaining suffix.
 *
 * **Details**
 *
 * The checksum says where to hash and the hash decides. Without a checksum every offset is hashed, which only suits a
 * short text.
 *
 * @see {@link fingerprintOf} for the target
 * @category getters
 */
export const scanChunks = Effect.fn("erase.scanChunks")(function* (input: {
  readonly target: Fingerprint
  readonly chunks: ReadonlyArray<{ readonly bytes: Uint8Array; readonly key: string }>
}): Effect.fn.Return<HashSet.HashSet<string>, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  const { chunks, target } = input
  const { byteLength, fingerprint } = target
  const bytes =
    A.isReadonlyArrayNonEmpty(chunks) && chunks.length === 1
      ? A.headNonEmpty(chunks).bytes
      : Bytes.concat(A.map(chunks, (chunk) => chunk.bytes))
  return yield* Effect.reduce(
    offsetsOf({ target, bytes }),
    HashSet.empty<string>,
    Effect.fnUntraced(function* (matches, offset): Effect.fn.Return<HashSet.HashSet<string>> {
      if ((yield* digest.digestHex(Digest.sha256, bytes.subarray(offset, offset + byteLength))) !== fingerprint)
        return matches
      return A.reduce(chunks, { matches, start: 0 }, (state, chunk) => {
        const end = state.start + chunk.bytes.length
        const overlaps = state.start < offset + byteLength && end > offset
        return { matches: overlaps ? HashSet.add(state.matches, chunk.key) : state.matches, start: end }
      }).matches
    })
  )
})
