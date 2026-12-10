/**
 * Integrity and completeness checks for the historical lockfile fixture corpus.
 *
 * @packageDocumentation
 */

import { assert, describe, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"

import captures from "./fixtures/digests.json" with { type: "json" }
import { corpus, fixture, unsuffixedCaptures } from "./support/fixtures.ts"

const WebCryptoSha256 = Layer.mergeAll(Digest.layerWebCrypto, SecureRandom.layerWebCrypto)

describe("historical lockfile documents", () => {
  layer(WebCryptoSha256)((it) => {
    it.effect(
      "preserves every captured document verbatim behind a non-installable filename",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
        assert.strictEqual(captures.length, 38)
        assert.deepStrictEqual(unsuffixedCaptures, [])
        for (const { logicalPath, sha256 } of captures) {
          assert.isTrue(R.has(corpus, logicalPath), logicalPath)
          const utf8Sha256 = yield* JsoncFingerprint.hashText(fixture(logicalPath))
          assert.strictEqual(utf8Sha256, sha256, logicalPath)
        }
      })
    )

    it.effect(
      "enumerates the stored corpus so a new capture cannot escape the byte-preservation guard",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        assert.deepStrictEqual(
          A.sort(
            A.map(captures, ({ logicalPath }) => logicalPath),
            Str.Order
          ),
          A.sort(R.keys(corpus), Str.Order)
        )
      })
    )
  })
})
