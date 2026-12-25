/**
 * The erase matcher finds an invented secret by its hash, its length and its checksum: in one stored object, split
 * across two, or nowhere. It names only the objects a matching window touches, and hashes only where the checksum
 * agrees.
 *
 * @packageDocumentation
 */

import { layer } from "@effect/vitest"
import { assertFalse, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { Fingerprint } from "../src/Fingerprint.schema.ts"
import { fingerprintOf, scanChunks } from "../src/Fingerprint.task.ts"
import { checksumOf } from "../src/RollingChecksum.rules.ts"

const secret = "invented-☃-secret"
const bytesOf = (text: string) => new TextEncoder().encode(text)

const target = fingerprintOf(bytesOf(secret))

const found = (input: {
  readonly target: Fingerprint
  readonly chunks: ReadonlyArray<{ readonly bytes: Uint8Array; readonly key: string }>
}) => scanChunks(input).pipe(Effect.map((matches) => matches.pipe(A.fromIterable, A.sort(Str.Order))))

layer(Digest.layerWebCrypto)("the erase fingerprint matcher", (it) => {
  it.effect(
    "names the one object that holds the secret, and none that does not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      const fingerprint = yield* target
      const held = yield* found({
        target: fingerprint,
        chunks: [{ key: "held", bytes: bytesOf(`before ${secret} after`) }]
      })
      deepStrictEqual(held, ["held"])
      const clean = yield* found({
        target: fingerprint,
        chunks: [{ key: "clean", bytes: bytesOf(Str.repeat("x", 64)) }]
      })
      deepStrictEqual(clean, [])
    })
  )

  it.effect(
    "names both objects when the secret is split across them, and not a third it does not touch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      const fingerprint = yield* target
      const whole = bytesOf(`lead-${secret}`)
      const cut = bytesOf("lead-invented-").length + 1
      const matches = yield* found({
        target: fingerprint,
        chunks: [
          { key: "left", bytes: whole.subarray(0, cut) },
          { key: "right", bytes: whole.subarray(cut) },
          { key: "after", bytes: bytesOf("unrelated tail") }
        ]
      })
      deepStrictEqual(matches, ["left", "right"])
      const later = yield* found({
        target: fingerprint,
        chunks: [
          { key: "before", bytes: bytesOf("unrelated head") },
          { key: "holder", bytes: bytesOf(secret) }
        ]
      })
      deepStrictEqual(later, ["holder"])
    })
  )

  it.effect(
    "matches nothing in bytes shorter than the secret",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      const fingerprint = yield* target
      const short = yield* found({ target: fingerprint, chunks: [{ key: "short", bytes: bytesOf("invented") }] })
      deepStrictEqual(short, [])
      const none = yield* found({ target: fingerprint, chunks: [] })
      deepStrictEqual(none, [])
    })
  )

  it.effect(
    "finds the same without a checksum, by hashing at every offset",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      const { fingerprint, byteLength } = yield* target
      const held = yield* found({
        target: Fingerprint.make({ fingerprint, byteLength, checksum: O.none() }),
        chunks: [
          { key: "holder", bytes: bytesOf(`${secret} first`) },
          { key: "clean", bytes: bytesOf("nothing here") }
        ]
      })
      deepStrictEqual(held, ["holder"])
    })
  )

  it.effect(
    "hashes only where the checksum agrees, and passes over other text that shares it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      const looked = yield* target
      // Another text of the same length that has the same checksum.
      const twin = "-------------532150"
      strictEqual(checksumOf(bytesOf(twin)), checksumOf(bytesOf(secret)))
      strictEqual(bytesOf(twin).length, bytesOf(secret).length)
      const digest = yield* Digest.Digest
      const hashed = yield* Ref.make(0)
      const counting = Digest.Digest.of({
        digest: digest.digest,
        digestHex: Effect.fnUntraced(function* (algorithm, data): Effect.fn.Return<string> {
          yield* Ref.update(hashed, Num.increment)
          return yield* digest.digestHex(algorithm, data)
        })
      })
      const filler = Str.repeat("x", 500)
      const held = yield* found({
        target: looked,
        chunks: [
          { key: "twin", bytes: bytesOf(`${filler}${twin}${filler}`) },
          { key: "holder", bytes: bytesOf(secret) }
        ]
      }).pipe(Effect.provideService(Digest.Digest, counting))
      deepStrictEqual(held, ["holder"])
      const count = yield* Ref.get(hashed)
      // The twin and the secret, of more than a thousand places.
      strictEqual(count, 2)
    })
  )

  it("refuses a length that is not a whole number of bytes, and a checksum that is not four hex digits", () => {
    const accepts = ({
      byteLength = 19,
      checksum = "8c03"
    }: {
      readonly byteLength?: number
      readonly checksum?: string
    }) => S.is(Fingerprint)({ fingerprint: Str.repeat("a", 64), byteLength, checksum: O.some(checksum) })
    assertTrue(accepts({}))
    for (const byteLength of [Number.NaN, 0, -1, 1.5]) assertFalse(accepts({ byteLength }))
    for (const checksum of ["8c0", "8C03", "8c033", "8c0g"]) assertFalse(accepts({ checksum }))
  })
})
