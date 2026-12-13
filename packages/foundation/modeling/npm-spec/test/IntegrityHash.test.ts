import * as NodeBuffer from "node:buffer"

import { assert, describe, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { IntegrityHashBrand } from "@beep/npm-spec/IntegrityHash"
import {
  CorepackIntegrityHash,
  IntegrityHash,
  InvalidIntegrityHashError,
  InvalidSriIntegrityHashError,
  SriIntegrityHash
} from "@beep/npm-spec/IntegrityHash"
import { PackageManagerPin } from "@beep/npm-spec/PackageManagerPin"

const corepack0340OwnYarnPinSha224Tail = "sha224.877304e3c9e5b53431969ee2ca17ee44f366533b0da5a4ba9c2bd447"

describe("IntegrityHash schema", () => {
  const sri = "sha512-tsPuRLBpQ2xk6+8HB4vP0Wq1v0EYlv6q6qz1oqTgU5U+lgY7Zp3Xf5sT2xM2mQ=="
  const corepack = "sha512.5be7cee7ff4d9c25bda31e3b5f6f3f9f2a"
  const yarn = "10c0/99a4b0f0e7991796b1e7e3f52dceb9137cae2a9dfc8fc0784a550dc4c558e15a"

  it.effect(
    "accepts all three textual forms",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decodedSri = yield* IntegrityHash.decodeEffect(sri)
      assert.strictEqual(decodedSri, sri)
      const decodedCorepack = yield* IntegrityHash.decodeEffect(corepack)
      assert.strictEqual(decodedCorepack, corepack)
      const decodedYarn = yield* IntegrityHash.decodeEffect(yarn)
      assert.strictEqual(decodedYarn, yarn)
      const decodedSha1 = yield* IntegrityHash.decodeEffect("sha1-abcd")
      assert.strictEqual(decodedSha1, "sha1-abcd")
      const decodedSha256 = yield* IntegrityHash.decodeEffect("sha256.deadbeef")
      assert.strictEqual(decodedSha256, "sha256.deadbeef")
      const decodedShortYarn = yield* IntegrityHash.decodeEffect("9c0/deadbeef")
      assert.strictEqual(decodedShortYarn, "9c0/deadbeef")
    })
  )

  it.effect(
    "rejects malformed hashes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, IntegrityHashBrand> {
      for (const bad of ["", "md5-abcd", "sha512-", "sha512.NOTHEX", "sha512.", "abc", "sha999.deadbeef"]) {
        const error = yield* Effect.flip(IntegrityHash.decodeEffect(bad))
        assert.instanceOf(error, S.SchemaError, bad)
      }
    })
  )
})

describe("IntegrityHash statics", () => {
  it("classifies SRI vs corepack vs yarn", () => {
    assert.isTrue(IntegrityHash.isSri("sha512-abc/def+=="))
    assert.isTrue(IntegrityHash.isSri("sha512-YWJj"))
    assert.isFalse(IntegrityHash.isCorepack("sha512-YWJj"))
    assert.isTrue(IntegrityHash.isCorepack("sha512.abc"))
    assert.isFalse(IntegrityHash.isSri("sha512.abc"))
    assert.isTrue(
      IntegrityHash.isCorepack(corepack0340OwnYarnPinSha224Tail),
      "sha224 is corepack-only: corepack's transparent default yarn pin emits it"
    )
    assert.isFalse(IntegrityHash.isSri("sha224-YWJj"), "the SRI spec does not include sha224")
    assert.isTrue(IntegrityHash.isYarnChecksum("10c0/deadbeef"))
    assert.isTrue(IntegrityHash.isYarnChecksum("9c0/abc123"))
    assert.isFalse(IntegrityHash.isYarnChecksum("sha512-YWJj"))
    assert.isFalse(IntegrityHash.isSri("10c0/deadbeef"))
    assert.isFalse(IntegrityHash.isCorepack("10c0/deadbeef"))
    assert.isTrue(IntegrityHash.isValid("10c0/deadbeef"))
    assert.isFalse(IntegrityHash.isValid("nope"))
  })

  it("extracts the algorithm from the SRI and corepack forms, none from yarn", () => {
    assertSome(IntegrityHash.algorithmOf("sha512-YWJj"), "sha512")
    assertSome(IntegrityHash.algorithmOf("sha1.abcd"), "sha1")
    assertSome(IntegrityHash.algorithmOf("sha256.deadbeef"), "sha256")
    assertNone(IntegrityHash.algorithmOf("10c0/deadbeef"))
    assertNone(IntegrityHash.algorithmOf("not-a-hash"))
  })

  it.effect(
    "decode returns the branded value and fails typed on garbage",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidIntegrityHashError | IntegrityHashBrand> {
      const decoded = yield* IntegrityHash.decode("sha512.abc")
      assert.strictEqual(decoded, "sha512.abc")
      const error = yield* Effect.flip(IntegrityHash.decode("garbage"))
      assert.instanceOf(error, InvalidIntegrityHashError)
      assert.strictEqual(error.input, "garbage")
    })
  )
})

describe("CorepackIntegrityHash, the pin-tail schema both pin fields consume", () => {
  it.effect(
    "accepts every corepack form, including corepack's own sha224 default pins",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const good of [
        "sha512.deadbeef01",
        "sha256.0badf00d",
        "sha1.ac34549e6aa8e7ead463a7407e1c7390f61a6610",
        corepack0340OwnYarnPinSha224Tail
      ]) {
        const decoded = yield* CorepackIntegrityHash.decodeUnknownEffect(good)
        assert.strictEqual(decoded, good, good)
      }
    })
  )

  it.effect(
    "rejects the two other forms the IntegrityHash brand accepts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | IntegrityHashBrand> {
      for (const wrongForm of ["sha512-tsPuRLBpQ2xk6+8HB4vP0Wq1v0EYlv6q6qz1oqTgU5U=", "10c0/deadbeef0123"]) {
        const value = yield* IntegrityHash.decodeEffect(wrongForm)
        assert.strictEqual(value, wrongForm)
        const error = yield* Effect.flip(CorepackIntegrityHash.decodeUnknownEffect(wrongForm))
        assert.instanceOf(error, S.SchemaError, wrongForm)
      }
    })
  )

  it.effect(
    "rejects malformed corepack-shaped hashes: uppercase hex, an unknown algorithm, an empty digest, an empty string",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, IntegrityHashBrand> {
      for (const bad of ["sha512.DEADBEEF", "md5.deadbeef", "sha512.", "", "sha512"]) {
        const error = yield* Effect.flip(CorepackIntegrityHash.decodeUnknownEffect(bad))
        assert.instanceOf(error, S.SchemaError, bad)
      }
    })
  )

  it.effect(
    "decodes to the same brand as the unrestricted schema — no second brand",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const restricted = yield* CorepackIntegrityHash.decodeUnknownEffect("sha512.deadbeef01")
      const stopsCompilingIfASecondBrandAppears: IntegrityHashBrand = restricted
      const value = yield* IntegrityHash.decodeEffect("sha512.deadbeef01")
      assert.strictEqual(stopsCompilingIfASecondBrandAppears, value, "equal at the value level too")
    })
  )

  it("PackageManagerPin.integrity IS this schema, not a copy that agrees with it", () => {
    const schemaInsideOptionalKey = PackageManagerPin.fields.integrity.schema
    assert.strictEqual(
      schemaInsideOptionalKey,
      CorepackIntegrityHash,
      "PackageManagerPin must consume the shared corepack schema, not re-derive the restriction"
    )
    assert.notStrictEqual<unknown>(schemaInsideOptionalKey, IntegrityHash)
  })
})

describe("SriIntegrityHash", () => {
  it.effect(
    "accepts every SRI algorithm, including base64 carrying + and /",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      for (const good of [
        "sha512-m35mtvgU4nbE8ZHd4EFqKu5jJeQY0gPUYHzKTno57JT/QeHzM9RRLNQsIcG0npsFYBxJfJ1tC/NH4zEWc2gdxQ==",
        "sha512-6GbxZtliXuGHKFzJGFkqqNAbZzErb42XvCLdnr29KVR3OwvwU+D1MxNPpfzKOkde/TlM/KLsciuNqqmCSS/Yag==",
        "sha384-oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K/uxy9rx7HNQlGYl1kPzQho1wx4JwY8wC",
        "sha256-tsPuRLBpQ2xk6+8HB4vP0Wq1v0EYlv6q6qz1oqTgU5U=",
        "sha1-rAaRyuqI5+rUBqc0B+HHOQ9hZhA="
      ]) {
        const decoded = yield* SriIntegrityHash.decodeUnknownEffect(good)
        assert.strictEqual(decoded, good, good)
      }
    })
  )

  it.effect(
    "rejects the two other forms the IntegrityHash brand accepts",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | IntegrityHashBrand> {
      for (const wrongForm of ["sha512.deadbeef01", "10c0/deadbeef0123"]) {
        const value = yield* IntegrityHash.decodeEffect(wrongForm)
        assert.strictEqual(value, wrongForm)
        const error = yield* Effect.flip(SriIntegrityHash.decodeUnknownEffect(wrongForm))
        assert.instanceOf(error, S.SchemaError, wrongForm)
      }
    })
  )

  it.effect(
    "rejects malformed SRI-shaped hashes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, IntegrityHashBrand> {
      for (const bad of ["sha224-3q2+7w==", "md5-3q2+7w==", "sha512-", "sha512-not base64", ""]) {
        const error = yield* Effect.flip(SriIntegrityHash.decodeUnknownEffect(bad))
        assert.instanceOf(error, S.SchemaError, bad)
      }
    })
  )

  it.effect(
    "decodes to the same brand as the unrestricted schema — no second brand",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const input = "sha256-tsPuRLBpQ2xk6+8HB4vP0Wq1v0EYlv6q6qz1oqTgU5U="
      const restricted = yield* SriIntegrityHash.decodeUnknownEffect(input)
      const wide: IntegrityHashBrand = restricted
      const value = yield* IntegrityHash.decodeEffect(input)
      assert.strictEqual(wide, value)
    })
  )

  it("is a distinct schema from both the unrestricted brand and the corepack narrowing", () => {
    assert.notStrictEqual<unknown>(SriIntegrityHash, IntegrityHash)
    assert.notStrictEqual<unknown>(SriIntegrityHash, CorepackIntegrityHash)
  })
})

describe('CorepackIntegrityHash.FromSri on both spellings of the sha512 digest of "hello"', () => {
  const sriBase64 = "m3HSJL1i83hdltRq0+o9czGb+8KJDKra4t/3JRlnPKcjI8PZm6XBHXx6zG4UuMXaDEZjR1wuXDre9G9zvN7AQw=="
  const sri = `sha512-${sriBase64}`
  const corepack =
    "sha512.9b71d224bd62f3785d96d46ad3ea3d73319bfbc2890caadae2dff72519673ca72323c3d99ba5c11d7c7acc6e14b8c5da0c4663475c2e5c3adef46f73bcdec043"

  it.effect(
    "converts a known SRI value to the corepack form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const converted = yield* CorepackIntegrityHash.FromSri.decodeUnknownEffect(sri)
      assert.strictEqual(converted, corepack)
      assert.strictEqual(converted, `sha512.${NodeBuffer.Buffer.from(sriBase64, "base64").toString("hex")}`)
      assert.isTrue(IntegrityHash.isCorepack(converted))
      const checked = yield* CorepackIntegrityHash.decodeEffect(converted)
      assert.strictEqual(checked, converted)
    })
  )

  it.effect(
    "tolerates one layer of JSON quotes around the input and unwraps it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | IntegrityHashBrand> {
      const decoded = yield* CorepackIntegrityHash.FromSri.decodeUnknownEffect(`"${sri}"`)
      assert.strictEqual(decoded, corepack)
      const error = yield* Effect.flip(CorepackIntegrityHash.FromSri.decodeUnknownEffect(`"${sri}`))
      assert.instanceOf(error, S.SchemaError)
    })
  )

  it.effect(
    "accepts the unpadded canonical spelling",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* CorepackIntegrityHash.FromSri.decodeUnknownEffect(`sha512-${Str.slice(0, -2)(sriBase64)}`)
      assert.strictEqual(decoded, corepack)
    })
  )

  it.effect(
    "rejects non-sha512 SRI hashes — corepack accepts nothing weaker",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | IntegrityHashBrand> {
      for (const bad of [`sha256-${sriBase64}`, `sha1-${sriBase64}`, `sha384-${sriBase64}`]) {
        const value = yield* IntegrityHash.decodeEffect(bad)
        assert.strictEqual(value, bad)
        const error = yield* Effect.flip(CorepackIntegrityHash.FromSri.decodeUnknownEffect(bad))
        assert.instanceOf(error, S.SchemaError, bad)
      }
      const error = yield* Effect.flip(CorepackIntegrityHash.FromSri.decodeUnknownEffect("garbage"))
      assert.instanceOf(error, S.SchemaError)
    })
  )

  it.effect(
    "rejects an already-corepack-form input — the conversion is one-way from SRI",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | IntegrityHashBrand> {
      const value = yield* CorepackIntegrityHash.decodeEffect(corepack)
      assert.strictEqual(value, corepack)
      const error = yield* Effect.flip(CorepackIntegrityHash.FromSri.decodeUnknownEffect(corepack))
      assert.instanceOf(error, S.SchemaError)
    })
  )

  it.effect(
    "rejects malformed and non-canonical base64",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, IntegrityHashBrand> {
      for (const [whyRejected, bad] of [
        ["a valid base64 payload that is not a 64-byte digest", "sha512-YWJj"],
        ["an empty digest", "sha512-"],
        ["a length no base64 output has (remainder 1)", `sha512-${Str.repeat(85)("A")}`],
        ["padding that does not match the body length", `sha512-${Str.slice(0, -1)(sriBase64)}`],
        ["an interior =", `sha512-${Str.slice(0, -4)(sriBase64)}=${Str.slice(-4)(sriBase64)}`],
        ["a character outside the base64 alphabet", "sha512-ab!c"],
        ["non-zero trailing bits", `sha512-${Str.slice(0, -3)(sriBase64)}x==`]
      ] as const) {
        const error = yield* Effect.flip(CorepackIntegrityHash.FromSri.decodeUnknownEffect(bad))
        assert.instanceOf(error, S.SchemaError, whyRejected)
      }
    })
  )

  it.effect(
    "fromSri is the Effect convenience: same conversion, typed error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, InvalidSriIntegrityHashError | IntegrityHashBrand> {
      const bare = yield* CorepackIntegrityHash.fromSri(sri)
      assert.strictEqual(bare, corepack)
      const quoted = yield* CorepackIntegrityHash.fromSri(`"${sri}"`)
      assert.strictEqual(quoted, corepack)
      const error = yield* Effect.flip(CorepackIntegrityHash.fromSri(`sha256-${sriBase64}`))
      assert.instanceOf(error, InvalidSriIntegrityHashError)
      assert.strictEqual(error.input, `sha256-${sriBase64}`)
    })
  )

  it.effect(
    "encodes back to the canonical padded SRI spelling",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* CorepackIntegrityHash.FromSri.encodeUnknownEffect(corepack)
      assert.strictEqual(encoded, sri)
      const decoded = yield* CorepackIntegrityHash.FromSri.decodeUnknownEffect(`"${sri}"`)
      const reencoded = yield* CorepackIntegrityHash.FromSri.encodeUnknownEffect(decoded)
      assert.strictEqual(reencoded, sri)
    })
  )

  it.effect(
    "encode fails typed for corepack hashes SRI cannot carry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | string> {
      for (const bad of [corepack0340OwnYarnPinSha224Tail, "sha512.deadbeef"]) {
        const value = yield* CorepackIntegrityHash.decodeEffect(bad)
        assert.strictEqual(value, bad)
        const error = yield* Effect.flip(CorepackIntegrityHash.FromSri.encodeUnknownEffect(bad))
        assert.instanceOf(error, S.SchemaError, bad)
      }
    })
  )
})

describe("SriIntegrityHash validates shape, not the digest", () => {
  it.effect(
    "accepts a digest CorepackIntegrityHash.fromSri then rejects",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | IntegrityHashBrand> {
      const value = "sha512-oldHash=="
      const parsed = yield* SriIntegrityHash.decodeExit(value)
      assert.strictEqual(parsed, value)
      const converted = yield* Effect.flip(CorepackIntegrityHash.fromSri(value))
      assert.instanceOf(converted, InvalidSriIntegrityHashError)
    })
  )
})

describe("IntegrityHash properties", () => {
  it.effect.prop(
    "every SRI integrity hash is also accepted by the umbrella schema",
    [SriIntegrityHash],
    Effect.fnUntraced(function* ([sri]): Effect.fn.Return<void, S.SchemaError> {
      const value = yield* IntegrityHash.decodeEffect(sri)
      assert.strictEqual(value, sri)
      IntegrityHash.algorithmOf(sri).pipe(O.isSome, assertTrue)
    })
  )
})
