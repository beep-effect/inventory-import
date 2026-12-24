/**
 * The cryptographic steps behind `EncryptedCodec`: PBKDF2 key derivation, AES-GCM encryption and decryption, and the
 * base64 envelope that carries the IV in front of the ciphertext.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Base64 from "effect/encoding/Base64"

import { CryptoPhase } from "../ConfigCodec.errors.ts"
import { $I } from "./identity.ts"

const owaspPbkdf2Sha256Iterations = 600_000

/**
 * AES-GCM's standard IV length, in bytes.
 *
 * @category constants
 */
export const IV_LENGTH = 12

/**
 * The words a message uses for each cryptographic step.
 *
 * @category formatting
 */
export const cryptoPhaseWords = CryptoPhase.match({
  KeyDerivation: () => "key-derivation",
  Encrypt: () => "encrypt",
  Decrypt: () => "decrypt",
  Encoding: () => "encoding"
})

/**
 * A cryptographic step's failure, before it is made public.
 *
 * @see {@link CryptoFailure.Encoded} for the `cause` and `phase` fields
 * @category models
 */
export class CryptoFailure extends S.Opaque<CryptoFailure, { readonly brand: unique symbol }>()(
  S.Struct({
    cause: S.Defect().pipe(S.annotateKey({ description: "The host failure, preserved structurally." })),
    phase: CryptoPhase.pipe(S.annotateKey({ description: "The cryptographic step that failed." }))
  }).pipe($I.annotate("CryptoFailure", { description: "A cryptographic step's failure, before it is made public." }))
) {}

export declare namespace CryptoFailure {
  /**
   * `CryptoFailure` as it is encoded.
   *
   * @see {@link CryptoFailure} for the schema that checks the `cause` and `phase` fields
   * @category models
   */
  export interface Encoded {
    readonly cause: S.Json
    readonly phase: CryptoPhase.Encoded
  }
}

/**
 * The AES-GCM key type the host's Web Crypto hands back, read from the global `crypto` rather than from DOM types.
 *
 * @category models
 */
export type CryptoKey = Parameters<typeof globalThis.crypto.subtle.encrypt>[1]

const fail =
  (phase: CryptoPhase) =>
  (cause: unknown): CryptoFailure =>
    CryptoFailure.make({ phase, cause })

/**
 * A copy of `src` backed by a plain `ArrayBuffer`, which the Web Crypto APIs that take a `BufferSource` require.
 *
 * @category converting
 */
export const toArrayBufferView = (src: Uint8Array): Uint8Array<ArrayBuffer> => {
  const view = new Uint8Array(new ArrayBuffer(src.length))
  view.set(src)
  return view
}

/**
 * An AES-GCM key derived from a passphrase with PBKDF2.
 *
 * **Details**
 *
 * The caller memoizes this so PBKDF2 runs once per codec instance.
 *
 * @category constructors
 */
export const deriveKey: {
  /**
   * Data-last: the salt first, giving a function of the passphrase.
   *
   * **Example** (Derive a key from a passphrase in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { deriveKey } from "./crypto.ts"
   *
   * Effect.isEffect(pipe("correct horse", deriveKey(new Uint8Array(16)))) // => true
   * ```
   */
  (salt: Uint8Array): (passphrase: string) => Effect.Effect<CryptoKey, CryptoFailure>
  /**
   * Data-first: the passphrase and the salt.
   *
   * **Example** (Derive a key from a passphrase)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { deriveKey } from "./crypto.ts"
   *
   * Effect.isEffect(deriveKey("correct horse", new Uint8Array(16))) // => true
   * ```
   */
  (passphrase: string, salt: Uint8Array): Effect.Effect<CryptoKey, CryptoFailure>
} = dual(2, (passphrase: string, salt: Uint8Array): Effect.Effect<CryptoKey, CryptoFailure> =>
  Effect.tryPromise({
    try: () =>
      globalThis.crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]),
    catch: fail("KeyDerivation")
  }).pipe(
    Effect.flatMap((keyMaterial) =>
      Effect.tryPromise({
        try: () =>
          globalThis.crypto.subtle.deriveKey(
            {
              name: "PBKDF2",
              salt: toArrayBufferView(salt),
              iterations: owaspPbkdf2Sha256Iterations,
              hash: "SHA-256"
            },
            keyMaterial,
            { name: "AES-GCM", length: 256 },
            false,
            ["encrypt", "decrypt"]
          ),
        catch: fail("KeyDerivation")
      })
    )
  )
)

/**
 * The PBKDF2 key derivation a passphrase-keyed codec resolves its key with.
 *
 * **Details**
 *
 * Defaults to {@link deriveKey}. It is read from the fiber that first resolves a codec's key, so a test can wrap the
 * real derivation with `Effect.provideService` and count PBKDF2 runs per codec instance without a global spy. That
 * count stays exact while other tests derive keys concurrently.
 *
 * @category services
 */
export const PassphraseKeyDerivation = Context.Reference<
  (passphrase: string, salt: Uint8Array) => Effect.Effect<CryptoKey, CryptoFailure>
>($I.id("PassphraseKeyDerivation"), {
  defaultValue: () => deriveKey
})

/**
 * The bytes a base64 text spells.
 *
 * @category converting
 */
export const fromBase64 = (raw: string): Effect.Effect<Uint8Array<ArrayBuffer>, CryptoFailure> =>
  Effect.fromResult(Base64.decode(raw)).pipe(
    Effect.mapBoth({ onSuccess: (bytes) => new Uint8Array(bytes), onFailure: fail("Encoding") })
  )

/**
 * The IV followed by the ciphertext, as one base64 envelope.
 *
 * @category converting
 */
export const toBase64: {
  /**
   * Data-last: the ciphertext first, giving a function of the IV.
   *
   * **Example** (Envelope an empty ciphertext in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { toBase64 } from "./crypto.ts"
   *
   * Effect.runSync(pipe(new Uint8Array(12), toBase64(new ArrayBuffer(0)))) // => "AAAAAAAAAAAAAAAA"
   * ```
   */
  (ciphertext: ArrayBuffer): (iv: Uint8Array) => Effect.Effect<string, CryptoFailure>
  /**
   * Data-first: the IV and the ciphertext.
   *
   * **Example** (Envelope an empty ciphertext)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { toBase64 } from "./crypto.ts"
   *
   * Effect.runSync(toBase64(new Uint8Array(12), new ArrayBuffer(0))) // => "AAAAAAAAAAAAAAAA"
   * ```
   */
  (iv: Uint8Array, ciphertext: ArrayBuffer): Effect.Effect<string, CryptoFailure>
} = dual(2, (iv: Uint8Array, ciphertext: ArrayBuffer): Effect.Effect<string, CryptoFailure> =>
  Effect.try({
    try: () => {
      const ciphertextBytes = new Uint8Array(ciphertext)
      const result = new Uint8Array(new ArrayBuffer(IV_LENGTH + ciphertextBytes.length))
      result.set(iv, 0)
      result.set(ciphertextBytes, IV_LENGTH)
      return Base64.encode(result)
    },
    catch: fail("Encoding")
  })
)

/**
 * The plaintext of AES-GCM ciphertext under `iv`.
 *
 * @category converting
 */
export const decrypt: {
  /**
   * Data-last: the IV and the ciphertext, giving a function of the key.
   *
   * **Example** (Prepare to decrypt with a key supplied later)
   *
   * ```ts
   * import { decrypt, randomIv } from "./crypto.ts"
   *
   * const decryptWith = decrypt(randomIv(), new Uint8Array(new ArrayBuffer(4)))
   * typeof decryptWith // => "function"
   * ```
   */
  (
    iv: Uint8Array<ArrayBuffer>,
    ciphertext: Uint8Array<ArrayBuffer>
  ): (key: CryptoKey) => Effect.Effect<ArrayBuffer, CryptoFailure>
  /**
   * Data-first: the key, the IV and the ciphertext.
   *
   * **Example** (Decrypt under a derived key)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { deriveKey, decrypt, randomIv } from "./crypto.ts"
   *
   * const program = Effect.flatMap(deriveKey("correct horse", new Uint8Array(16)), (key) =>
   *   decrypt(key, randomIv(), new Uint8Array(new ArrayBuffer(4)))
   * )
   * Effect.isEffect(program) // => true
   * ```
   */
  (
    key: CryptoKey,
    iv: Uint8Array<ArrayBuffer>,
    ciphertext: Uint8Array<ArrayBuffer>
  ): Effect.Effect<ArrayBuffer, CryptoFailure>
} = dual(
  3,
  (
    key: CryptoKey,
    iv: Uint8Array<ArrayBuffer>,
    ciphertext: Uint8Array<ArrayBuffer>
  ): Effect.Effect<ArrayBuffer, CryptoFailure> =>
    Effect.tryPromise({
      try: () => globalThis.crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ciphertext),
      catch: fail("Decrypt")
    })
)

/**
 * The AES-GCM ciphertext of `plaintext` under `iv`.
 *
 * @category converting
 */
export const encrypt: {
  /**
   * Data-last: the IV and the plaintext, giving a function of the key.
   *
   * **Example** (Prepare to encrypt with a key supplied later)
   *
   * ```ts
   * import { encrypt, randomIv } from "./crypto.ts"
   *
   * const encryptWith = encrypt(randomIv(), new Uint8Array(new ArrayBuffer(4)))
   * typeof encryptWith // => "function"
   * ```
   */
  (
    iv: Uint8Array<ArrayBuffer>,
    plaintext: Uint8Array<ArrayBuffer>
  ): (key: CryptoKey) => Effect.Effect<ArrayBuffer, CryptoFailure>
  /**
   * Data-first: the key, the IV and the plaintext.
   *
   * **Example** (Encrypt under a derived key)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { deriveKey, encrypt, randomIv } from "./crypto.ts"
   *
   * const program = Effect.flatMap(deriveKey("correct horse", new Uint8Array(16)), (key) =>
   *   encrypt(key, randomIv(), new Uint8Array(new ArrayBuffer(4)))
   * )
   * Effect.isEffect(program) // => true
   * ```
   */
  (
    key: CryptoKey,
    iv: Uint8Array<ArrayBuffer>,
    plaintext: Uint8Array<ArrayBuffer>
  ): Effect.Effect<ArrayBuffer, CryptoFailure>
} = dual(
  3,
  (
    key: CryptoKey,
    iv: Uint8Array<ArrayBuffer>,
    plaintext: Uint8Array<ArrayBuffer>
  ): Effect.Effect<ArrayBuffer, CryptoFailure> =>
    Effect.tryPromise({
      try: () => globalThis.crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext),
      catch: fail("Encrypt")
    })
)

/**
 * A fresh cryptographically random 12-byte IV.
 *
 * @category constructors
 */
export const randomIv = (): Uint8Array<ArrayBuffer> =>
  globalThis.crypto.getRandomValues(new Uint8Array(new ArrayBuffer(IV_LENGTH)))
