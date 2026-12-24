/**
 * AES-GCM encryption around any config codec, keyed by a `CryptoKey` effect or a PBKDF2-derived passphrase key.
 *
 * **Details**
 *
 * The codec predates `effect/crypto/Kdf` and `effect/crypto/Aead` (effect 4.1.0); the effect 4.0 crypto service had
 * no PBKDF2 or AES-GCM, so the codec uses WebCrypto (`globalThis.crypto.subtle`) as an internal algorithm primitive;
 * it is neither wrapped nor re-exported.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Semaphore from "effect/Semaphore"

import type { ConfigCodec } from "./ConfigCodec.errors.ts"
import { CryptoPhase } from "./ConfigCodec.errors.ts"
import type { CryptoFailure } from "./internal/crypto.ts"
import {
  IV_LENGTH,
  PassphraseKeyDerivation,
  cryptoPhaseWords,
  decrypt,
  encrypt,
  fromBase64,
  randomIv,
  toBase64
} from "./internal/crypto.ts"
import { $I } from "./internal/identity.ts"

/** The encrypted envelope is too short to contain an IV and ciphertext. */
class CiphertextTooShortError extends S.TaggedError<CiphertextTooShortError, { readonly brand: unique symbol }>(
  $I.id("CiphertextTooShortError")
)(
  "CiphertextTooShortError",
  { message: S.String },
  { description: "The encrypted envelope is too short to contain an IV and ciphertext." }
) {}

/**
 * Indicates that an encryption, decryption, key-derivation or base64 step failed.
 *
 * **Details**
 *
 * Its own error rather than a value of `ConfigCodecError`'s operation, so an encryption-only concern does not leak into
 * every codec's error type. `cause` preserves the underlying host failure structurally.
 *
 * **Example** (Identify a decryption failure)
 *
 * ```ts
 * import { ConfigEncryptionError } from "@beep/config-file/EncryptedCodec"
 *
 * ConfigEncryptionError.make({ phase: "Decrypt", cause: "Invalid ciphertext" }).message
 * // => "Config encryption failed during decrypt"
 * ```
 *
 * @see {@link ConfigEncryptionError.Encoded} for fields such as `_tag` and `phase`
 * @category errors
 */
export class ConfigEncryptionError extends S.TaggedError<ConfigEncryptionError, { readonly brand: unique symbol }>(
  $I.id("ConfigEncryptionError")
)(
  "ConfigEncryptionError",
  {
    phase: CryptoPhase.pipe(S.annotateKey({ description: "Which cryptographic stage failed." })),
    cause: S.Defect().pipe(S.annotateKey({ description: "The underlying failure, preserved structurally." }))
  },
  { description: "Indicates that an encryption, decryption, key-derivation or base64 step failed." }
) {
  static readonly is = S.is(ConfigEncryptionError)

  /**
   * Names the cryptographic stage that failed.
   *
   * @category formatting
   */
  override get message(): string {
    return `Config encryption failed during ${cryptoPhaseWords(this.phase)}`
  }
}

export declare namespace ConfigEncryptionError {
  /**
   * `ConfigEncryptionError` as it is encoded.
   *
   * @see {@link ConfigEncryptionError} for the schema that checks fields such as `_tag` and `phase`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ConfigEncryptionError"
    readonly phase: CryptoPhase.Encoded
    readonly cause: S.Json
  }
}

const toPublic = (failure: CryptoFailure): ConfigEncryptionError =>
  ConfigEncryptionError.make({ phase: failure.phase, cause: failure.cause })

/**
 * The AES-GCM key a {@link EncryptedCodecKey} resolves to, the type the host's Web Crypto hands back, read from the
 * global `crypto` rather than from DOM types.
 *
 * @category models
 */
export type CryptoKey = Parameters<typeof globalThis.crypto.subtle.encrypt>[1]

export type EncryptedCodecKey = Data.TaggedEnum<{
  readonly CryptoKey: { readonly key: Effect.Effect<CryptoKey, ConfigEncryptionError> }
  readonly Passphrase: { readonly passphrase: string; readonly salt: Uint8Array }
}>

const KeySource = Data.taggedEnum<EncryptedCodecKey>()

const fromCryptoKey = (key: Effect.Effect<CryptoKey, ConfigEncryptionError>): EncryptedCodecKey =>
  KeySource.CryptoKey({ key })

const fromPassphrase: {
  (salt: Uint8Array): (passphrase: string) => EncryptedCodecKey
  (passphrase: string, salt: Uint8Array): EncryptedCodecKey
} = dual(2, (passphrase: string, salt: Uint8Array): EncryptedCodecKey => KeySource.Passphrase({ passphrase, salt }))

/**
 * The constructors of an {@link EncryptedCodecKey}, and its guard and matcher.
 *
 * **Details**
 *
 * A key source says where an {@link EncryptedCodec} gets its key: a `CryptoKey` effect, or a passphrase and salt
 * derived with PBKDF2.
 *
 * - `fromCryptoKey(key)` uses a ready `CryptoKey` effect. It is resolved once per codec instance and its success is
 *   reused for every encrypt and decrypt. A failure or an interruption is not cached: the next operation resolves it
 *   again. Supply your own `Effect.retry` inside it to bound retries, or wrap it in `Effect.cached` for a failure to be
 *   terminal. A `throw` from it is a programmer bug and stays a defect; signal recoverable failure with `Effect.fail`.
 * - `fromPassphrase(passphrase, salt)` derives a `CryptoKey` with PBKDF2, lazily on the first encrypt or decrypt, with
 *   the same caching: a success is reused, a failure or an interruption derives again next time.
 * - `$is(tag)` and `$match(key, cases)` tell the two apart.
 *
 * **Example** (Describe a lazily derived passphrase key)
 *
 * ```ts
 * import { EncryptedCodecKey } from "@beep/config-file/EncryptedCodec"
 *
 * EncryptedCodecKey.$is("Passphrase")(EncryptedCodecKey.fromPassphrase("correct horse", new Uint8Array(16))) // => true
 * ```
 *
 * @category constructors
 */
export const EncryptedCodecKey = {
  fromCryptoKey,
  fromPassphrase,
  $is: KeySource.$is,
  $match: KeySource.$match
} as const

const keyEffect = (keySource: EncryptedCodecKey): Effect.Effect<CryptoKey, ConfigEncryptionError> =>
  KeySource.$match(keySource, {
    CryptoKey: ({ key }) => key,
    Passphrase: ({ passphrase, salt }) =>
      Effect.mapError(
        PassphraseKeyDerivation.use((derive) => derive(passphrase, salt)),
        toPublic
      )
  })

/**
 * Wrap any `ConfigCodec` with AES-GCM encryption.
 *
 * **Details**
 *
 * `stringify` serializes with the inner codec, generates a random 12-byte IV, encrypts, prepends the IV to the
 * ciphertext and base64-encodes the result. `parse` reverses that: the first 12 bytes of the decoded envelope are the
 * IV, the remainder is the ciphertext, and the plaintext is handed to the inner codec's `parse`.
 *
 * The error channel widens to `E | ConfigEncryptionError` rather than flattening: the inner codec's failures stay
 * distinguishable from cryptographic ones.
 *
 * **Gotchas**
 *
 * The key resolves lazily, once per codec instance, shared across forked fibers (one resolution at a time), and only a
 * successful resolution is kept. `Effect.cached` alone would keep the whole `Exit`, so an interrupt from whichever
 * fiber touched the key first would be replayed forever outside the declared error channel; a failure or an
 * interruption is kept nowhere, and the next call resolves again.
 *
 * `parse` rejects a malformed envelope before it resolves the key, so bad input can never force a key resolution such
 * as a KMS round trip.
 *
 * @category combinators
 */
export const EncryptedCodec: {
  /**
   * Data-last: the key source first, the inner codec after.
   *
   * **Example** (Encrypt JSON configuration in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { EncryptedCodec, EncryptedCodecKey } from "@beep/config-file/EncryptedCodec"
   * import { JsonCodec } from "@beep/config-file/JsonCodec"
   *
   * const salt = new Uint8Array(16) // use a stored, random per-deployment salt
   * pipe(JsonCodec, EncryptedCodec(EncryptedCodecKey.fromPassphrase("correct horse", salt))).name // => "encrypted(json)"
   * ```
   */
  (keySource: EncryptedCodecKey): <E>(inner: ConfigCodec<E>) => ConfigCodec<E | ConfigEncryptionError>
  /**
   * Data-first: the inner codec and the key source.
   *
   * **Example** (Encrypt JSON configuration with a passphrase)
   *
   * ```ts
   * import { EncryptedCodec, EncryptedCodecKey } from "@beep/config-file/EncryptedCodec"
   * import { JsonCodec } from "@beep/config-file/JsonCodec"
   *
   * const salt = new Uint8Array(16) // use a stored, random per-deployment salt
   * EncryptedCodec(JsonCodec, EncryptedCodecKey.fromPassphrase("correct horse", salt)).name // => "encrypted(json)"
   * ```
   */
  <E>(inner: ConfigCodec<E>, keySource: EncryptedCodecKey): ConfigCodec<E | ConfigEncryptionError>
} = dual(2, <E>(inner: ConfigCodec<E>, keySource: EncryptedCodecKey): ConfigCodec<E | ConfigEncryptionError> => {
  const name = `encrypted(${inner.name})`

  const cachedKey = Ref.makeUnsafe<O.Option<CryptoKey>>(O.none())
  const keyLock = Semaphore.makeUnsafe(1)
  const keyMemoizedOnSuccess: Effect.Effect<CryptoKey, ConfigEncryptionError> = Ref.get(cachedKey).pipe(
    Effect.flatMap(
      O.match({
        onNone: () => Effect.tap(keyEffect(keySource), (key) => Ref.set(cachedKey, O.some(key))),
        onSome: (key) => Effect.succeed(key)
      })
    ),
    keyLock.withPermits(1)
  )

  const parse = Effect.fn("EncryptedCodec.parse")(function* (
    raw: string
  ): Effect.fn.Return<unknown, E | ConfigEncryptionError> {
    const combined = yield* Effect.mapError(fromBase64(raw), toPublic)

    if (combined.length <= IV_LENGTH) {
      return yield* ConfigEncryptionError.make({
        phase: "Decrypt",
        cause: CiphertextTooShortError.make({ message: "Ciphertext too short to contain IV" })
      })
    }

    const key = yield* keyMemoizedOnSuccess
    const iv = combined.subarray(0, IV_LENGTH)
    const ciphertext = combined.subarray(IV_LENGTH)
    const plaintext = yield* Effect.mapError(decrypt(key, iv, ciphertext), toPublic)

    return yield* inner.parse(new TextDecoder().decode(plaintext))
  })

  const stringify = Effect.fn("EncryptedCodec.stringify")(function* (
    value: unknown
  ): Effect.fn.Return<string, E | ConfigEncryptionError> {
    const key = yield* keyMemoizedOnSuccess
    const serialized = yield* inner.stringify(value)

    const encoded = new TextEncoder().encode(serialized)
    const iv = randomIv()
    const ciphertext = yield* Effect.mapError(encrypt(key, iv, encoded), toPublic)

    return yield* Effect.mapError(toBase64(iv, ciphertext), toPublic)
  })

  return { name, parse, stringify }
})
