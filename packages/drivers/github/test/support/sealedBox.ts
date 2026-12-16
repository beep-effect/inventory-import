/**
 * Opening a sealed box the way its recipient does, so a test can prove what `encryptSecret` wrote.
 *
 * @packageDocumentation
 */

import * as Result from "effect/Result"
import * as Base64 from "effect/encoding/Base64"

import { blake2b } from "@noble/hashes/blake2.js"
import nacl from "tweetnacl"

import { encryptSecret } from "../../src/internal/crypto.ts"

/**
 * The length of a box public key, and of the ephemeral key at the front of a sealed box.
 *
 * @category constants
 */
export const PUBLIC_KEY_BYTES = 32

/**
 * The bytes of the sealed box `encryptSecret` writes for `publicKey`, failing the test when it refuses.
 *
 * @category constructors
 */
export const sealBytes = (request: { readonly publicKey: string; readonly value: string }): Uint8Array =>
  encryptSecret(request.publicKey, request.value).pipe(Result.flatMap(Base64.decode), Result.getOrThrow)

/**
 * The plaintext bytes of a sealed box, opened with `secretKey` and the nonce derived from the ephemeral key and
 * `recipientPublicKey`; `null` when the key cannot open it.
 *
 * @category converting
 */
export const openSealed = (box: {
  readonly sealed: Uint8Array
  readonly recipientPublicKey: Uint8Array
  readonly secretKey: Uint8Array
}): Uint8Array | null => {
  const ephemeralPublicKey = box.sealed.subarray(0, PUBLIC_KEY_BYTES)
  const nonceInput = new Uint8Array(PUBLIC_KEY_BYTES * 2)
  nonceInput.set(ephemeralPublicKey)
  nonceInput.set(box.recipientPublicKey, PUBLIC_KEY_BYTES)
  const nonce = blake2b(nonceInput, { dkLen: 24 })
  return nacl.box.open(box.sealed.subarray(PUBLIC_KEY_BYTES), nonce, ephemeralPublicKey, box.secretKey)
}
