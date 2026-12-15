import { assert, describe, it } from "@effect/vitest"
import { assertExitFailure, assertSome } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { ConfigCodec } from "@beep/config-file/ConfigCodec"
import { ConfigCodecError } from "@beep/config-file/ConfigCodec"
import { ConfigEncryptionError, EncryptedCodec, EncryptedCodecKey } from "@beep/config-file/EncryptedCodec"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { throwInTest } from "@beep/test-throw"

import type { CryptoKey } from "../src/internal/crypto.ts"
import { PassphraseKeyDerivation, deriveKey } from "../src/internal/crypto.ts"
import { TestFailure } from "./support/TestFailure.ts"

const salt = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])
const key = (): EncryptedCodecKey => EncryptedCodecKey.fromPassphrase("correct horse battery staple", salt)

const generateKeyForTest = (): Effect.Effect<CryptoKey, ConfigEncryptionError> =>
  Effect.promise(() =>
    globalThis.crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])
  )

const passthrough: ConfigCodec<never> = {
  name: "raw",
  parse: (raw) => Effect.succeed(raw),
  stringify: (value) => {
    if (!P.isString(value)) return assert.fail("expected raw text to encrypt")
    return Effect.succeed(value)
  }
}

interface CountingDerivation {
  readonly count: () => number
  readonly provide: <A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
}

const countingDerivation = (): CountingDerivation => {
  let derivations = 0
  return {
    count: () => derivations,
    provide: (self) =>
      Effect.provideService(self, PassphraseKeyDerivation, (passphrase, given) =>
        Effect.suspend(() => {
          derivations++
          return deriveKey(passphrase, given)
        })
      )
  }
}

type CodecFailure = ConfigCodecError | ConfigEncryptionError

describe("EncryptedCodec", () => {
  it.effect(
    "round-trips a value through encryption",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CodecFailure> {
      const codec = EncryptedCodec(JsonCodec, key())
      const ciphertext = yield* codec.stringify({ port: 8080 })
      const parsed = yield* codec.parse(ciphertext)
      assert.deepStrictEqual(parsed, { port: 8080 })
    })
  )

  it.effect(
    "the ciphertext does not leak the plaintext",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CodecFailure> {
      const codec = EncryptedCodec(JsonCodec, key())
      const ciphertext = yield* codec.stringify({ port: 8080, secret: "hunter2" })
      assert.notInclude(ciphertext, "8080", "neither the base64 envelope nor its decoded bytes may hold the plaintext")
      assert.notInclude(ciphertext, "hunter2")
      const decoded = atob(ciphertext)
      assert.notInclude(decoded, "8080")
      assert.notInclude(decoded, "hunter2")
      assert.notInclude(decoded, "port")
    })
  )

  it.effect(
    "produces a different ciphertext each time: the IV is random",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CodecFailure> {
      const codec = EncryptedCodec(JsonCodec, key())
      const a = yield* codec.stringify({ port: 1 })
      const b = yield* codec.stringify({ port: 1 })
      assert.notStrictEqual(a, b)
      assert.notStrictEqual(Str.slice(0, 12)(atob(a)), Str.slice(0, 12)(atob(b)), "the 12-byte IV prefix differs")
      const first = yield* codec.parse(a)
      assert.deepStrictEqual(first, { port: 1 }, "both ciphertexts still decrypt to the same plaintext")
      const second = yield* codec.parse(b)
      assert.deepStrictEqual(second, { port: 1 })
    })
  )

  it.effect(
    "fails with ConfigEncryptionError when the ciphertext is too short for an IV",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const codec = EncryptedCodec(JsonCodec, key())
      const error = yield* codec.parse(btoa("short")).pipe(Effect.asVoid, Effect.flip)
      assert.isTrue(ConfigEncryptionError.is(error))
      assert.strictEqual(ConfigEncryptionError.is(error) && error.phase, "Decrypt")
    })
  )

  it.effect(
    "a too-short ciphertext fails typed, never as a defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const codec = EncryptedCodec(JsonCodec, key())
      const exit = yield* Effect.exit(codec.parse(btoa("short")))
      const cause = exit.pipe(Exit.getCause, O.getOrThrow)
      assertSome(Exit.getCause(exit), cause)
      assertExitFailure(exit, cause)
      assert.isTrue(Cause.hasFails(cause))
      assert.isFalse(Cause.hasDies(cause))
    })
  )

  it.effect(
    "fails with phase Encoding when the input is not valid base64",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      const codec = EncryptedCodec(JsonCodec, key())
      const error = yield* codec.parse("!!! not base64 !!!").pipe(Effect.asVoid, Effect.flip)
      if (!ConfigEncryptionError.is(error)) return assert.fail("expected ConfigEncryptionError")
      assert.strictEqual(error.phase, "Encoding")
      assert.notStrictEqual(
        typeof error.cause,
        "string",
        "the caught host failure rides along structurally, never String(e)"
      )
    })
  )

  it.effect(
    "fails with ConfigEncryptionError on a wrong passphrase",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CodecFailure | void> {
      const ciphertext = yield* EncryptedCodec(JsonCodec, key()).stringify({ port: 1 })
      const wrong = EncryptedCodec(JsonCodec, EncryptedCodecKey.fromPassphrase("wrong", salt))
      const error = yield* wrong.parse(ciphertext).pipe(Effect.asVoid, Effect.flip)
      if (!ConfigEncryptionError.is(error)) return assert.fail("expected ConfigEncryptionError")
      assert.strictEqual(error.phase, "Decrypt")
    })
  )

  it.effect(
    "a wrong passphrase fails typed, never as a defect",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CodecFailure> {
      const ciphertext = yield* EncryptedCodec(JsonCodec, key()).stringify({ port: 1 })
      const wrong = EncryptedCodec(JsonCodec, EncryptedCodecKey.fromPassphrase("wrong", salt))
      const exit = yield* Effect.exit(wrong.parse(ciphertext))
      const cause = exit.pipe(Exit.getCause, O.getOrThrow)
      assertSome(Exit.getCause(exit), cause)
      assertExitFailure(exit, cause)
      assert.isTrue(Cause.hasFails(cause))
      assert.isFalse(Cause.hasDies(cause))
    })
  )

  it.effect(
    "surfaces the inner codec's error after successful decryption",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ConfigEncryptionError | void> {
      const ciphertext = yield* EncryptedCodec(passthrough, key()).stringify("{ not json")
      const error = yield* EncryptedCodec(JsonCodec, key()).parse(ciphertext).pipe(Effect.asVoid, Effect.flip)
      assert.isTrue(
        ConfigCodecError.is(error),
        "passthrough encrypted invalid JSON; json surfaces its error, widened not flattened"
      )
      assert.isFalse(ConfigEncryptionError.is(error))
      assert.instanceOf(
        error.cause,
        S.SchemaError,
        "the SchemaError reaches the caller intact, so a stringified cause fails here"
      )
    })
  )

  it("names itself after the codec it wraps", () => {
    assert.strictEqual(EncryptedCodec(JsonCodec, key()).name, "encrypted(json)")
  })

  it("tells a passphrase key from a ready key", () => {
    assert.isTrue(EncryptedCodecKey.$is("Passphrase")(key()))
    assert.isTrue(EncryptedCodecKey.$is("CryptoKey")(EncryptedCodecKey.fromCryptoKey(generateKeyForTest())))
    assert.isTrue(EncryptedCodecKey.$is("Passphrase")(EncryptedCodecKey.fromPassphrase(salt)("correct horse")))
  })

  it.effect(
    "derives the key exactly once across many operations",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CodecFailure> {
      let derivations = 0
      const counting = EncryptedCodecKey.fromCryptoKey(
        Effect.suspend(() => {
          derivations++
          return generateKeyForTest()
        })
      )
      const codec = EncryptedCodec(JsonCodec, counting)

      const a = yield* codec.stringify({ a: 1 })
      yield* codec.stringify({ a: 2 })
      yield* codec.parse(a)

      assert.strictEqual(derivations, 1, "count derivations, never wall-clock time")
    })
  )

  it.effect(
    "does not derive the key until the codec is first used",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CodecFailure> {
      let derivations = 0
      const counting = EncryptedCodecKey.fromCryptoKey(
        Effect.suspend(() => {
          derivations++
          return generateKeyForTest()
        })
      )
      const codec = EncryptedCodec(JsonCodec, counting)
      assert.strictEqual(derivations, 0, "constructing the codec must not run the key effect")
      yield* codec.stringify({ a: 1 })
      assert.strictEqual(derivations, 1)
    })
  )

  it.effect(
    "runs PBKDF2 exactly once per codec instance across parse and stringify",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CodecFailure> {
      const derivation = countingDerivation()
      const codec = EncryptedCodec(JsonCodec, key())

      const a = yield* derivation.provide(codec.stringify({ a: 1 }))
      yield* derivation.provide(codec.stringify({ a: 2 }))
      yield* derivation.provide(codec.parse(a))
      yield* derivation.provide(codec.parse(a))

      assert.strictEqual(
        derivation.count(),
        1,
        "PBKDF2 counted at its seam, provided to this program only, not a global spy"
      )
    })
  )

  it.effect(
    "a separate codec instance derives its own key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CodecFailure> {
      const derivation = countingDerivation()
      yield* derivation.provide(EncryptedCodec(JsonCodec, key()).stringify({ a: 1 }))
      yield* derivation.provide(EncryptedCodec(JsonCodec, key()).stringify({ a: 1 }))
      assert.strictEqual(derivation.count(), 2)
    })
  )

  it.effect(
    "a failing key effect is retried after failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string | void> {
      let attempts = 0
      const boom = ConfigEncryptionError.make({ phase: "KeyDerivation", cause: "kms down" })
      const failing = EncryptedCodecKey.fromCryptoKey(
        Effect.suspend(() => {
          attempts++
          return Effect.fail(boom)
        })
      )
      const codec = EncryptedCodec(JsonCodec, failing)

      const first = yield* Effect.flip(codec.stringify({ a: 1 }))
      const second = yield* codec.parse(btoa(Str.repeat(32)("x"))).pipe(Effect.asVoid, Effect.flip)
      assert.strictEqual(first, boom, "the deterministic failure fails by identity every time")
      assert.strictEqual(second, boom, "a well-formed envelope passes the length guard, so parse reaches the key")
      assert.strictEqual(attempts, 2, "only success is memoized, so each operation resolves the key again")
    })
  )

  it.effect(
    "an interrupted operation does not poison the codec",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CodecFailure> {
      let attempts = 0
      const counting = EncryptedCodecKey.fromCryptoKey(
        Effect.suspend((): Effect.Effect<CryptoKey, ConfigEncryptionError> => {
          attempts++
          return attempts === 1 ? Effect.never : generateKeyForTest()
        })
      )
      const codec = EncryptedCodec(JsonCodec, counting)

      const exit = yield* Effect.exit(
        Effect.all([codec.stringify({ a: 1 }), Effect.fail("sibling")], { concurrency: 2 })
      )
      assertExitFailure(exit, exit.pipe(Exit.getCause, O.getOrThrow))

      const ciphertext = yield* codec.stringify({ port: 8080 })
      const parsed = yield* codec.parse(ciphertext)
      assert.deepStrictEqual(
        parsed,
        { port: 8080 },
        "the interrupt was not memoized, so the codec re-resolves and works"
      )
      assert.strictEqual(
        attempts,
        2,
        "a failing sibling interrupts the parked first resolution; a sleep would never fire under the TestClock"
      )
    })
  )

  it.effect(
    "a transient key failure recovers on the next operation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CodecFailure | string> {
      let attempts = 0
      const flaky = EncryptedCodecKey.fromCryptoKey(
        Effect.suspend((): Effect.Effect<CryptoKey, ConfigEncryptionError> => {
          attempts++
          return attempts === 1
            ? Effect.fail(ConfigEncryptionError.make({ phase: "KeyDerivation", cause: "kms down" }))
            : generateKeyForTest()
        })
      )
      const codec = EncryptedCodec(JsonCodec, flaky)

      const failed = yield* Effect.flip(codec.stringify({ a: 1 }))
      assert.isTrue(ConfigEncryptionError.is(failed))
      const ciphertext = yield* codec.stringify({ port: 8080 })
      const parsed = yield* codec.parse(ciphertext)
      assert.deepStrictEqual(parsed, { port: 8080 }, "the failure was not cached, so the retry derives a usable key")
      assert.strictEqual(attempts, 2)
    })
  )

  it.effect(
    "a key effect that throws instead of failing is a defect, not a typed error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const throwing = EncryptedCodecKey.fromCryptoKey(
        Effect.suspend((): Effect.Effect<CryptoKey, ConfigEncryptionError> =>
          throwInTest(TestFailure.make({ message: "bug" }))
        )
      )
      const exit = yield* Effect.exit(EncryptedCodec(JsonCodec, throwing).stringify({ a: 1 }))
      const cause = exit.pipe(Exit.getCause, O.getOrThrow)
      assertSome(Exit.getCause(exit), cause)
      assertExitFailure(exit, cause)
      assert.isTrue(
        Cause.hasDies(cause),
        "a throw in caller key code is a bug, not laundered into ConfigEncryptionError"
      )
      assert.isFalse(Cause.hasFails(cause))
    })
  )

  it.effect(
    "a ciphertext written by one instance decrypts in another with the same passphrase",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CodecFailure> {
      const written = yield* EncryptedCodec(JsonCodec, key()).stringify({ port: 8080 })
      const read = yield* EncryptedCodec(JsonCodec, key()).parse(written)
      assert.deepStrictEqual(read, { port: 8080 })
    })
  )
})
