/** Exercises the one-object permit and authenticated snapshot transport with synthetic values. */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess, fail } from "@effect/vitest/utils"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as HashMap from "effect/HashMap"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Base64Url from "effect/encoding/Base64Url"

import type { RehearsalAuthorization, RehearsalRun, RehearsalScope } from "../src/internal/rehearsalEnvelope.ts"
import {
  encodeRehearsalSnapshot,
  openRehearsalSnapshot,
  sealRehearsalSnapshot,
  signRehearsalRequest,
  verifyRehearsalRequest
} from "../src/internal/rehearsalEnvelope.ts"

const fixture = () => {
  const source: RehearsalRun = {
    runId: "synthetic-rehearsal",
    expiresAt: DateTime.toEpochMillis(DateTime.nowUnsafe()) + 60_000,
    secret: Base64Url.encode(new Uint8Array(32).fill(1)),
    authorizationSecret: Base64Url.encode(new Uint8Array(32).fill(2))
  }
  const target: RehearsalRun = { ...source, authorizationSecret: Base64Url.encode(new Uint8Array(32).fill(3)) }
  const scope: RehearsalScope = { runId: source.runId, model: "Catalog", logicalName: "example-object" }
  const capture = {
    operation: "capture",
    binding: {
      accountId: Str.repeat("1", 32),
      workerName: "example-source-worker",
      objectId: Str.repeat("2", 64)
    }
  } satisfies RehearsalAuthorization
  return { source, target, scope, capture }
}

/** Expects the effect to fail or die, as a refused permit or a rejected ciphertext does. */
const refused = <A, E>(effect: Effect.Effect<A, E>): Effect.Effect<void> =>
  Effect.exit(effect).pipe(
    Effect.map(Exit.match({ onSuccess: () => fail("expected a refusal"), onFailure: () => undefined }))
  )

it.effect(
  "preserves SQLite blobs and structured KV values across different authorization keys",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const { source, target, scope } = fixture()
    const snapshot = {
      rows: [[new Uint8Array([0, 1, 200, 255]).buffer, "circle ⭕", 3.125, null]],
      kv: [
        [
          "data",
          {
            label: "a private synthetic label",
            when: DateTime.toDateUtc(DateTime.makeUnsafe(1_750_000_000_000)),
            count: 9007199254740993n
          }
        ],
        ["special", [undefined, -0, NaN, Infinity, -Infinity]],
        ["literal", { ["__proto__"]: { stored: true }, tag: ["buffer", "an ordinary array"] }]
      ]
    }
    const sealed = yield* sealRehearsalSnapshot(source, scope, snapshot)
    const reopened = yield* openRehearsalSnapshot(target, scope, sealed)
    expect(sealed).not.toContain("a private synthetic label")
    // The envelope's own bytes, one character a byte: the ASCII label must not appear in them either.
    const sealedBytes = Result.getOrThrow(Base64Url.decode(sealed))
    expect(new TextDecoder("latin1").decode(sealedBytes)).not.toContain("a private synthetic label")
    expect(reopened).toStrictEqual(snapshot)
    expect(encodeRehearsalSnapshot(reopened)).toEqual(encodeRehearsalSnapshot(snapshot))
    const resealed = yield* sealRehearsalSnapshot(source, scope, snapshot)
    expect(resealed).not.toBe(sealed)
  })
)

it("counts escaped JSON and multibyte text against the snapshot limit", () => {
  const text = Str.repeat("é", 4 * 1024 * 1024 - 2)
  const snapshot = text + "\n"
  assertSuccess(
    Result.map(encodeRehearsalSnapshot(snapshot), (json) => new TextEncoder().encode(json).byteLength),
    8 * 1024 * 1024
  )
  assertFailure(
    Result.mapError(encodeRehearsalSnapshot(snapshot + "a"), (error) => error.message),
    "The rehearsal snapshot contains a value the transport cannot preserve."
  )
})

it.effect(
  "refuses unexpected run, model, object, expiry, ciphertext or key before opening",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const { source, target, scope } = fixture()
    const envelope = yield* sealRehearsalSnapshot(source, scope, { rows: [1, 2, 3] })
    yield* refused(openRehearsalSnapshot(target, { ...scope, runId: "alternate" }, envelope))
    yield* refused(openRehearsalSnapshot(target, { ...scope, model: "Usage" }, envelope))
    yield* refused(openRehearsalSnapshot(target, { ...scope, logicalName: "alternate" }, envelope))
    yield* refused(openRehearsalSnapshot({ ...target, expiresAt: target.expiresAt + 1 }, scope, envelope))
    yield* refused(openRehearsalSnapshot({ ...target, expiresAt: 0 }, scope, envelope))
    yield* refused(openRehearsalSnapshot({ ...target, secret: "" }, scope, envelope))
    yield* refused(openRehearsalSnapshot({ ...target, secret: source.authorizationSecret }, scope, envelope))
    const tampered = (Str.startsWith(envelope, "A") ? "B" : "A") + Str.slice(envelope, 1)
    yield* refused(openRehearsalSnapshot(target, scope, tampered))
  })
)

it.effect(
  "authorizes only the signed operation, binding, logical identity and restore inputs",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const { source, target, scope, capture } = fixture()
    const sourceGrant = yield* signRehearsalRequest(source, scope, capture)
    const sourceVerified = yield* verifyRehearsalRequest(source, scope, capture, sourceGrant)
    expect(sourceVerified).toBeUndefined()
    yield* refused(verifyRehearsalRequest(target, scope, capture, sourceGrant))
    yield* refused(verifyRehearsalRequest(source, { ...scope, model: "Usage" }, capture, sourceGrant))
    yield* refused(verifyRehearsalRequest(source, { ...scope, logicalName: "different-object" }, capture, sourceGrant))
    yield* refused(verifyRehearsalRequest({ ...source, expiresAt: 0 }, scope, capture, sourceGrant))

    const envelope = yield* sealRehearsalSnapshot(source, scope, { rows: [] })
    const restore = {
      operation: "restore",
      binding: {
        accountId: Str.repeat("3", 32),
        workerName: "example-target-worker",
        objectId: Str.repeat("4", 64)
      },
      schemaSha256: Str.repeat("5", 64),
      envelope
    } satisfies RehearsalAuthorization
    const signingConfiguration = {
      runId: target.runId,
      expiresAt: target.expiresAt,
      authorizationSecret: target.authorizationSecret
    }
    const targetGrant = yield* signRehearsalRequest(signingConfiguration, scope, restore)
    const targetVerified = yield* verifyRehearsalRequest(target, scope, restore, targetGrant)
    expect(targetVerified).toBeUndefined()
    yield* refused(verifyRehearsalRequest(target, scope, restore, sourceGrant))
    const wrongRoleGrant = yield* signRehearsalRequest(source, scope, restore)
    yield* refused(verifyRehearsalRequest(target, scope, restore, wrongRoleGrant))
    yield* refused(
      verifyRehearsalRequest(target, scope, { operation: "capture", binding: restore.binding }, targetGrant)
    )
    yield* refused(verifyRehearsalRequest(target, scope, { ...restore, binding: capture.binding }, targetGrant))
    yield* refused(
      verifyRehearsalRequest(target, scope, { ...restore, schemaSha256: Str.repeat("6", 64) }, targetGrant)
    )
    const differentEnvelope = yield* sealRehearsalSnapshot(source, scope, { rows: [] })
    yield* refused(verifyRehearsalRequest(target, scope, { ...restore, envelope: differentEnvelope }, targetGrant))
  })
)

it.effect(
  "refuses values the transport would otherwise lose or change",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { source, scope } = fixture()
    const circular: Array<unknown> = []
    circular.push(circular)
    const holed: Array<unknown> = []
    holed.length = 1
    const repeated = { x: 1 }
    for (const value of [HashMap.make(["x", 1]), new Uint8Array([1]), holed, circular, [repeated, repeated]]) {
      Result.match(encodeRehearsalSnapshot(value), {
        onSuccess: () => fail("expected the value to be refused"),
        onFailure: (refusal) => expect(refusal.message).toContain("cannot preserve")
      })
      const failure = yield* sealRehearsalSnapshot(source, scope, value).pipe(Effect.flip, Effect.orDie)
      expect(failure.message).toContain("cannot preserve")
    }
  })
)
