import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type { ConfigCodec, ConfigCodecError } from "@beep/config-file/ConfigCodec"
import { ConfigEncryptionError, EncryptedCodec, EncryptedCodecKey } from "@beep/config-file/EncryptedCodec"
import { JsonCodec } from "@beep/config-file/JsonCodec"
import { JsoncCodec } from "@beep/config-file/JsoncCodec"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }

const roundTrips = <T, E>(subject: { readonly name: string; readonly schema: S.Codec<T, E> }): void => {
  it.effect.prop(
    `${subject.name}: decoding an encoded value succeeds and recovers the value`,
    [Arbitrary.schema(subject.schema)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* S.encodeEffect(subject.schema)(value)
      const decoded = yield* S.decodeEffect(subject.schema)(encoded)
      assert.isTrue(S.toEquivalence(subject.schema)(decoded, value))
      const again = yield* S.encodeEffect(subject.schema)(decoded)
      assert.deepStrictEqual(again, encoded)
    }),
    runs
  )
}

describe("EncryptedCodec schema properties", () => {
  roundTrips({ name: "ConfigEncryptionError", schema: ConfigEncryptionError })
})

const generatedKey = EncryptedCodecKey.fromCryptoKey(
  Effect.promise(() =>
    globalThis.crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])
  )
)

const preservesDocuments = (codec: ConfigCodec<ConfigCodecError | ConfigEncryptionError>): void => {
  it.effect.prop(
    `${codec.name}: decrypting an encoded value succeeds and preserves document fidelity`,
    [Arbitrary.schema(S.Json)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      ConfigCodecError | ConfigEncryptionError | S.SchemaError
    > {
      const encoded = yield* codec.stringify(value)
      const parsed = yield* codec.parse(encoded)
      const decoded = yield* S.decodeUnknownEffect(S.Json)(parsed)
      assert.isTrue(S.toEquivalence(S.Json)(decoded, value), "a generated key skips PBKDF2 yet still runs real AES-GCM")
      const again = yield* codec.stringify(decoded)
      const reparsed = yield* codec.parse(again)
      assert.deepStrictEqual(reparsed, decoded)
      const reparsedText = yield* JsonCodec.stringify(reparsed)
      const decodedText = yield* JsonCodec.stringify(decoded)
      assert.strictEqual(reparsedText, decodedText, "compare plaintext, since each random IV changes the ciphertext")
    }),
    runs
  )
}

preservesDocuments(EncryptedCodec(JsonCodec, generatedKey))
preservesDocuments(EncryptedCodec(generatedKey)(JsoncCodec))
