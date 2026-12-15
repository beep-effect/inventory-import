/**
 * Sealing secret values with libsodium's sealed-box format for GitHub's secrets API.
 *
 * **Details**
 *
 * The nonce hash is `blake2b` from `@noble/hashes` and the box is `tweetnacl`'s `crypto_box`; neither imports a
 * runtime builtin, so this module runs unchanged on Node, Bun and browsers.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Result from "effect/Result"
import * as Base64 from "effect/encoding/Base64"
import * as EncodingError from "effect/encoding/EncodingError"

import { blake2b } from "@noble/hashes/blake2.js"
import nacl from "tweetnacl"

const NONCE_BYTES = 24
const PUBLIC_KEY_BYTES = 32

const utf8 = new TextEncoder()

const wrongKeyLength =
  (publicKey: string) =>
  (bytes: Uint8Array): EncodingError.EncodingError =>
    new EncodingError.EncodingError({
      kind: "Decode",
      module: "encryptSecret",
      input: publicKey,
      message: `Expected a ${PUBLIC_KEY_BYTES}-byte public key, got ${bytes.length} bytes`
    })

const sealFor =
  (secretValue: string) =>
  (publicKeyBytes: Uint8Array): string => {
    const ephemeralKeyPair = nacl.box.keyPair()

    const nonceInput = new Uint8Array(PUBLIC_KEY_BYTES * 2)
    nonceInput.set(ephemeralKeyPair.publicKey)
    nonceInput.set(publicKeyBytes, PUBLIC_KEY_BYTES)
    const nonce = blake2b(nonceInput, { dkLen: NONCE_BYTES })

    const ciphertext = nacl.box(utf8.encode(secretValue), nonce, publicKeyBytes, ephemeralKeyPair.secretKey)

    const sealed = new Uint8Array(ephemeralKeyPair.publicKey.length + ciphertext.length)
    sealed.set(ephemeralKeyPair.publicKey)
    sealed.set(ciphertext, ephemeralKeyPair.publicKey.length)

    return Base64.encode(sealed)
  }

/**
 * Encrypt a secret with libsodium's sealed-box algorithm, the format GitHub's secrets API requires.
 *
 * **Details**
 *
 * `publicKey` is the repository, environment or organization public key, base64, as GitHub's
 * `.../secrets/public-key` endpoints return it; the result is the sealed box, base64, ready to send as
 * `encrypted_value`.
 *
 * A sealed box is `ephemeral_public_key (32 bytes) || ciphertext`. The sender mints a throwaway keypair, derives the
 * nonce deterministically from both public keys, encrypts with `crypto_box`, and discards the ephemeral secret key, so
 * nobody, including this process a moment later, can decrypt what it just wrote. Only the holder of `publicKey`'s
 * private half can.
 *
 * The nonce is `blake2b(ephemeral_pk || recipient_pk, 24)`. It is derived rather than random because the recipient
 * has to recompute it from the two public keys alone, having received no nonce alongside the box. Both the
 * concatenation order and the 24-byte length are fixed by the libsodium specification.
 *
 * Base64 goes through Effect's `Base64` and text through `TextEncoder`, so this module imports no builtin: neither
 * `@noble/hashes` nor `tweetnacl` (which feature-detects `getRandomValues`) ties it to a runtime.
 *
 * A malformed `publicKey` fails as a typed `Result` rather than throwing: garbage from the API is input, and input
 * failures are typed.
 *
 * **Gotchas**
 *
 * Changing the nonce's concatenation order or its length produces a box GitHub accepts and cannot decrypt: a silent
 * failure that surfaces as a workflow reading a corrupt secret rather than as an error here.
 *
 * @category converting
 */
export const encryptSecret: {
  /**
   * Data-last: the secret first, giving a function of the recipient's public key.
   *
   * **Example** (Reject a public key of the wrong length in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   *
   * import { encryptSecret } from "./crypto.ts"
   *
   * Result.isFailure(pipe("AA==", encryptSecret("secret"))) // => true
   * ```
   */
  (secretValue: string): (publicKey: string) => Result.Result<string, EncodingError.EncodingError>
  /**
   * Data-first: the recipient's public key and the secret.
   *
   * **Example** (Seal a secret for a recipient key)
   *
   * ```ts
   * import * as Base64 from "effect/encoding/Base64"
   * import * as Result from "effect/Result"
   *
   * import nacl from "tweetnacl"
   *
   * import { encryptSecret } from "./crypto.ts"
   *
   * const recipient = nacl.box.keyPair()
   * Result.isSuccess(encryptSecret(Base64.encode(recipient.publicKey), "secret")) // => true
   * ```
   */
  (publicKey: string, secretValue: string): Result.Result<string, EncodingError.EncodingError>
} = dual(2, (publicKey: string, secretValue: string): Result.Result<string, EncodingError.EncodingError> =>
  Base64.decode(publicKey).pipe(
    Result.flatMap((publicKeyBytes) =>
      publicKeyBytes.length === PUBLIC_KEY_BYTES
        ? Result.succeed(publicKeyBytes)
        : Result.fail(wrongKeyLength(publicKey)(publicKeyBytes))
    ),
    Result.map(sealFor(secretValue))
  )
)
