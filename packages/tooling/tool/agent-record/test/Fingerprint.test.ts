/**
 * The erase matcher finds an invented secret by its SHA-256 and UTF-8 length alone: in one stored object, split across
 * two, or nowhere, and names only the objects a matching window touches.
 *
 * @packageDocumentation
 */

import { layer } from "@effect/vitest"
import { deepStrictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { Sha256 } from "@beep/agent-record-model/Common"

import type { Fingerprint } from "../src/Fingerprint.task.ts"
import { scanChunks } from "../src/Fingerprint.task.ts"

const secret = "invented-☃-secret"
const bytesOf = (text: string) => new TextEncoder().encode(text)

const target = Effect.gen(function* () {
  const digest = yield* Digest.Digest
  const bytes = bytesOf(secret)
  const hex = yield* digest.digestHex(Digest.sha256, bytes)
  const fingerprint = Sha256.make(hex)
  return { fingerprint, byteLength: bytes.length }
})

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
    "matches nothing in bytes shorter than the secret or for a length that is not a number",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Digest.Digest> {
      const fingerprint = yield* target
      const short = yield* found({ target: fingerprint, chunks: [{ key: "short", bytes: bytesOf("invented") }] })
      deepStrictEqual(short, [])
      const none = yield* found({ target: fingerprint, chunks: [] })
      deepStrictEqual(none, [])
      const unmeasured = yield* found({
        target: { fingerprint: fingerprint.fingerprint, byteLength: Number.NaN },
        chunks: [{ key: "held", bytes: bytesOf(secret) }]
      })
      deepStrictEqual(unmeasured, [])
    })
  )
})
