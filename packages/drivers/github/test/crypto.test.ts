import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Result from "effect/Result"
import * as Base64 from "effect/encoding/Base64"
import * as EncodingError from "effect/encoding/EncodingError"
import * as Hex from "effect/encoding/Hex"

import { blake2b } from "@noble/hashes/blake2.js"
import nacl from "tweetnacl"

import { encryptSecret } from "../src/internal/crypto.ts"
import { openSealed, PUBLIC_KEY_BYTES, sealBytes } from "./support/sealedBox.ts"

const refusalOf = (publicKey: string): EncodingError.EncodingError =>
  encryptSecret(publicKey, "hunter2").pipe(Result.flip, Result.getOrThrow)

describe("encryptSecret", () => {
  it("produces a sealed box the recipient can open", () => {
    const recipient = nacl.box.keyPair()
    const sealed = sealBytes({ publicKey: Base64.encode(recipient.publicKey), value: "hunter2" })

    const opened = openSealed({ sealed, recipientPublicKey: recipient.publicKey, secretKey: recipient.secretKey })

    assert.isNotNull(opened, "the recipient derives the nonce from the two public keys alone")
    assert.deepStrictEqual(opened, new TextEncoder().encode("hunter2"))
  })

  it("puts the ephemeral public key in the first 32 bytes", () => {
    const publicKey = Base64.encode(nacl.box.keyPair().publicKey)

    const first = sealBytes({ publicKey, value: "x" }).subarray(0, PUBLIC_KEY_BYTES)
    const second = sealBytes({ publicKey, value: "x" }).subarray(0, PUBLIC_KEY_BYTES)

    assert.lengthOf(first, PUBLIC_KEY_BYTES)
    assert.notStrictEqual(
      Base64.encode(first),
      Base64.encode(second),
      "a reused ephemeral keypair would seal the same box twice"
    )
  })

  it("cannot be opened by a different recipient", () => {
    const recipient = nacl.box.keyPair()
    const stranger = nacl.box.keyPair()
    const sealed = sealBytes({ publicKey: Base64.encode(recipient.publicKey), value: "hunter2" })

    assert.isNull(openSealed({ sealed, recipientPublicKey: recipient.publicKey, secretKey: stranger.secretKey }))
  })

  it("fails as a typed Result on a public key that is not base64", () => {
    const error = refusalOf("!!! not base64 !!!")

    assert.isTrue(EncodingError.isEncodingError(error), "a typed failure lets the caller map it onto a GitHubError")
  })

  it("never returns the plaintext", () => {
    const publicKey = Base64.encode(nacl.box.keyPair().publicKey)

    const text = encryptSecret(publicKey, "hunter2").pipe(Result.getOrThrow)

    assert.notInclude(text, "hunter2")
    assert.notInclude(new TextDecoder().decode(sealBytes({ publicKey, value: "hunter2" })), "hunter2")
  })
})

describe("the sealed-box nonce is BLAKE2b with a 24-byte output length, not a sliced 64-byte digest", () => {
  it("matches the BLAKE2b-192 known answer for a 64-byte key pair input", () => {
    const input = new Uint8Array(A.makeBy(PUBLIC_KEY_BYTES * 2, (index) => index))
    assert.strictEqual(
      Hex.encode(blake2b(input, { dkLen: 24 })),
      "aa054507b4916837a6d2b35b1ce7c525facdb7868ed55a8a",
      "known answer from CPython hashlib.blake2b(digest_size=24)"
    )
  })

  it("matches the BLAKE2b-192 known answer for the empty input", () => {
    assert.strictEqual(
      Hex.encode(blake2b(new Uint8Array(0), { dkLen: 24 })),
      "ab3b5331a7135ed50d0f182d026e60abdb3646fd51bcf8a3",
      "known answer from CPython hashlib.blake2b(digest_size=24)"
    )
  })
})

describe("encryptSecret key shape", () => {
  for (const size of [0, 31, 33]) {
    it(`returns an EncodingError Result for a ${size}-byte public key`, () => {
      const publicKey = Base64.encode(new Uint8Array(size))
      const error = refusalOf(publicKey)
      assert.isTrue(EncodingError.isEncodingError(error))
      assert.strictEqual(error.kind, "Decode")
      assert.strictEqual(error.module, "encryptSecret")
      assert.strictEqual(error.input, publicKey)
      assert.include(error.message, `got ${size} bytes`)
      assert.notInclude(error.message, "hunter2")
    })
  }
})
