/** Exercises the one-object permit and authenticated snapshot transport with synthetic values. */

import { expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Result from "effect/Result"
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
    binding: { accountId: "1".repeat(32), workerName: "example-source-worker", objectId: "2".repeat(64) }
  } satisfies RehearsalAuthorization
  return { source, target, scope, capture }
}

it("preserves SQLite blobs and structured KV values across different authorization keys", async () => {
  const { source, target, scope } = fixture()
  const snapshot = {
    rows: [[new Uint8Array([0, 1, 200, 255]).buffer, "circle ⭕", 3.125, null]],
    kv: [
      ["data", { label: "a private synthetic label", when: new Date(1_750_000_000_000), count: 9007199254740993n }],
      ["special", [undefined, -0, NaN, Infinity, -Infinity]],
      ["literal", { ["__proto__"]: { stored: true }, tag: ["buffer", "an ordinary array"] }]
    ]
  }
  const sealed = await sealRehearsalSnapshot(source, scope, snapshot)
  const reopened = await openRehearsalSnapshot(target, scope, sealed)
  expect(sealed).not.toContain("a private synthetic label")
  expect(reopened).toStrictEqual(snapshot)
  expect(encodeRehearsalSnapshot(reopened)).toEqual(encodeRehearsalSnapshot(snapshot))
  expect(await sealRehearsalSnapshot(source, scope, snapshot)).not.toBe(sealed)
})

it("refuses unexpected run, model, object, expiry, ciphertext or key before opening", async () => {
  const { source, target, scope } = fixture()
  const envelope = await sealRehearsalSnapshot(source, scope, { rows: [1, 2, 3] })
  await expect(openRehearsalSnapshot(target, { ...scope, runId: "alternate" }, envelope)).rejects.toThrow()
  await expect(openRehearsalSnapshot(target, { ...scope, model: "Usage" }, envelope)).rejects.toThrow()
  await expect(openRehearsalSnapshot(target, { ...scope, logicalName: "alternate" }, envelope)).rejects.toThrow()
  await expect(openRehearsalSnapshot({ ...target, expiresAt: target.expiresAt + 1 }, scope, envelope)).rejects.toThrow()
  await expect(openRehearsalSnapshot({ ...target, expiresAt: 0 }, scope, envelope)).rejects.toThrow()
  await expect(openRehearsalSnapshot({ ...target, secret: "" }, scope, envelope)).rejects.toThrow()
  await expect(
    openRehearsalSnapshot({ ...target, secret: source.authorizationSecret }, scope, envelope)
  ).rejects.toThrow()
  const tampered = (envelope.startsWith("A") ? "B" : "A") + envelope.slice(1)
  await expect(openRehearsalSnapshot(target, scope, tampered)).rejects.toThrow()
})

it("authorizes only the signed operation, binding, logical identity and restore inputs", async () => {
  const { source, target, scope, capture } = fixture()
  const sourceGrant = await signRehearsalRequest(source, scope, capture)
  await expect(verifyRehearsalRequest(source, scope, capture, sourceGrant)).resolves.toBeUndefined()
  await expect(verifyRehearsalRequest(target, scope, capture, sourceGrant)).rejects.toThrow()
  await expect(verifyRehearsalRequest(source, { ...scope, model: "Usage" }, capture, sourceGrant)).rejects.toThrow()
  await expect(
    verifyRehearsalRequest(source, { ...scope, logicalName: "different-object" }, capture, sourceGrant)
  ).rejects.toThrow()
  await expect(verifyRehearsalRequest({ ...source, expiresAt: 0 }, scope, capture, sourceGrant)).rejects.toThrow()

  const envelope = await sealRehearsalSnapshot(source, scope, { rows: [] })
  const restore = {
    operation: "restore",
    binding: { accountId: "3".repeat(32), workerName: "example-target-worker", objectId: "4".repeat(64) },
    schemaSha256: "5".repeat(64),
    envelope
  } satisfies RehearsalAuthorization
  const signingConfiguration = {
    runId: target.runId,
    expiresAt: target.expiresAt,
    authorizationSecret: target.authorizationSecret
  }
  const targetGrant = await signRehearsalRequest(signingConfiguration, scope, restore)
  await expect(verifyRehearsalRequest(target, scope, restore, targetGrant)).resolves.toBeUndefined()
  await expect(verifyRehearsalRequest(target, scope, restore, sourceGrant)).rejects.toThrow()
  const wrongRoleGrant = await signRehearsalRequest(source, scope, restore)
  await expect(verifyRehearsalRequest(target, scope, restore, wrongRoleGrant)).rejects.toThrow()
  await expect(
    verifyRehearsalRequest(target, scope, { operation: "capture", binding: restore.binding }, targetGrant)
  ).rejects.toThrow()
  await expect(
    verifyRehearsalRequest(target, scope, { ...restore, binding: capture.binding }, targetGrant)
  ).rejects.toThrow()
  await expect(
    verifyRehearsalRequest(target, scope, { ...restore, schemaSha256: "6".repeat(64) }, targetGrant)
  ).rejects.toThrow()
  const differentEnvelope = await sealRehearsalSnapshot(source, scope, { rows: [] })
  await expect(
    verifyRehearsalRequest(target, scope, { ...restore, envelope: differentEnvelope }, targetGrant)
  ).rejects.toThrow()
})

it("refuses values the transport would otherwise lose or change", async () => {
  const { source, scope } = fixture()
  const circular: Array<unknown> = []
  circular.push(circular)
  const repeated = { x: 1 }
  for (const value of [new Map([["x", 1]]), new Uint8Array([1]), new Array(1), circular, [repeated, repeated]]) {
    expect(Result.isFailure(encodeRehearsalSnapshot(value))).toBe(true)
    await expect(sealRehearsalSnapshot(source, scope, value)).rejects.toThrow("cannot preserve")
  }
})
