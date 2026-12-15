import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { CryptoFailure } from "../../src/internal/crypto.ts"
import {
  IV_LENGTH,
  decrypt,
  encrypt,
  fromBase64,
  randomIv,
  toArrayBufferView,
  toBase64
} from "../../src/internal/crypto.ts"
import { $I } from "../../src/internal/identity.ts"
import { fcRuns } from "../support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const Byte = S.Int.check(S.isBetween({ minimum: 0, maximum: 255 }))

class Envelope extends S.Opaque<Envelope, { readonly brand: unique symbol }>()(
  S.Struct({ iv: S.Array(Byte).check(S.isBetweenLength(IV_LENGTH, IV_LENGTH)), payload: S.Array(Byte) }).pipe(
    $I.annotate("CryptoEnvelope", { description: "An initialisation vector and the payload bytes after it." })
  )
) {}

/** A copy of the bytes after the IV, in storage of their own. */
const tailBuffer = (bytes: Uint8Array): ArrayBuffer => toArrayBufferView(bytes.subarray(IV_LENGTH)).buffer

describe("crypto byte fidelity properties", () => {
  it.effect.prop(
    "base64 envelopes recover every IV and payload byte and canonical encoding is idempotent",
    [Arbitrary.schema(Envelope)],
    Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, CryptoFailure> {
      const iv = new Uint8Array(sample.iv)
      const payload = new Uint8Array(sample.payload)
      const encoded = yield* toBase64(iv, payload.buffer)
      const decoded = yield* fromBase64(encoded)
      assert.deepStrictEqual(decoded, new Uint8Array(A.appendAll(sample.iv, sample.payload)))
      const normalized = yield* toBase64(decoded.subarray(0, IV_LENGTH), tailBuffer(decoded))
      assert.strictEqual(normalized, encoded)
      const reparsed = yield* fromBase64(normalized)
      assert.deepStrictEqual(reparsed, decoded)
      const value = yield* toBase64(tailBuffer(reparsed))(reparsed.subarray(0, IV_LENGTH))
      assert.strictEqual(value, normalized)
    }),
    runs
  )

  it.effect.prop(
    "AES-GCM recovers arbitrary plaintext bytes through both calling styles and the base64 envelope",
    [Byte.pipe(S.Array, Arbitrary.schema)],
    Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void, CryptoFailure> {
      const key = yield* Effect.promise(() =>
        globalThis.crypto.subtle.importKey("raw", new Uint8Array(32), "AES-GCM", false, ["encrypt", "decrypt"])
      )
      const iv = randomIv()
      const plaintext = toArrayBufferView(new Uint8Array(sample))
      const ciphertext = yield* encrypt(iv, plaintext)(key)
      const text = yield* toBase64(iv, ciphertext)
      const envelope = yield* fromBase64(text)
      const decoded = yield* decrypt(
        key,
        toArrayBufferView(envelope.subarray(0, IV_LENGTH)),
        toArrayBufferView(envelope.subarray(IV_LENGTH))
      )
      assert.deepStrictEqual(new Uint8Array(decoded), plaintext)
      const direct = yield* encrypt(key, iv, plaintext)
      assert.deepStrictEqual(direct, ciphertext)
      const again = yield* decrypt(iv, new Uint8Array(direct))(key)
      assert.deepStrictEqual(new Uint8Array(again), plaintext)
    }),
    runs
  )

  it.effect.prop(
    "ArrayBuffer views copy all bytes without retaining the source storage",
    [Byte.pipe(S.Array, Arbitrary.schema)],
    Effect.fnUntraced(function* ([sample]): Effect.fn.Return<void> {
      const source = new Uint8Array(sample)
      const copy = toArrayBufferView(source)
      assert.deepStrictEqual(copy, source)
      assert.notStrictEqual(copy.buffer, source.buffer)
      source.fill(0)
      assert.deepStrictEqual(copy, new Uint8Array(sample))
    }),
    runs
  )
})
