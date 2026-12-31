/**
 * Only a verified, unexpired claim for the exact active enrollment can reveal a saved file.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { OfflineAnswer, OfflineClaim } from "@inventory/access-contract/Session/OfflineAccess.payload"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Enrollment } from "@inventory/catalog-local/Draft"
import { MemberKey } from "@inventory/kernel/Member"

import {
  choose,
  current,
  enrollmentRefusal,
  lock,
  mayEdit,
  pausedAfter,
  pausesLate,
  preparedRow,
  refusal,
  selected,
  senderOf
} from "../../../src/web/Offline/Access.rules.ts"
import { cleanupOwner } from "../../../src/web/Offline/Cleanup.browser.ts"
import { verifyProof } from "../../../src/web/Offline/Permission.browser.ts"
import { Handover } from "../../../src/web/Offline/values/Handover.value.ts"
import { OfflineIndex, cutoff } from "../../../src/web/Offline/values/OfflineIndex.value.ts"
import { Prepared } from "../../../src/web/Offline/values/Prepared.value.ts"
import { sharedImport as importId } from "../support/offlineDraft.ts"

const checkedAt = DateTime.makeUnsafe("2026-12-21T12:00:00Z")
const now = DateTime.addDuration(checkedAt, "2 hours")
const origin = "http://127.0.0.1:3124"
const session = O.some("test-one")
const account = Str.repeat("a", 64)
const scope = Str.repeat("b", 64)
const enrollment = Enrollment.make({ scope, grant: SecureRandom.uuidV4Unsafe() })
const proof = OfflineAnswer.make({ payload: "unsigned", publicKey: new Uint8Array(32), signature: new Uint8Array(64) })
const row = Prepared.make({
  enrollment,
  account,
  cleanupOwner: scope,
  session,
  member: MemberKey.make("mem_local/org_test"),
  proof,
  pin: proof.publicKey,
  observed: now,
  file: O.some(SecureRandom.uuidV4Unsafe()),
  revision: O.some(3),
  pending: 2,
  locked: false,
  clearing: false
})
const fields = { origin, account, scope, checkedAt, version: 1 } as const
const grant = (sessionEnds: DateTime.Utc) =>
  OfflineClaim.cases.Granted.make({
    ...fields,
    sessionEnds,
    deadline: cutoff({ sessionEnds, checkedAt }),
    role: "editor"
  })
const claim = checkedAt.pipe(DateTime.addDuration("7 days"), grant)
const input = { row, claim, origin, session, now, write: true }
const reason = (change: Partial<Parameters<typeof refusal>[0]>) =>
  O.map(refusal({ ...input, ...change }), (issue) => issue.reason)

it("stops exactly at the earlier of a day and the authenticated session end", () => {
  for (const hours of [3, 24, 168]) {
    const claim = checkedAt.pipe(DateTime.addDuration(hours * 3600000), grant)
    const deadline = DateTime.addDuration(checkedAt, (hours < 24 ? hours : 24) * 3600000)
    expect(claim.deadline).toEqual(deadline)
    expect(reason({ claim, now: DateTime.subtractDuration(deadline, 1) })).toEqual(O.none())
    expect(reason({ claim, now: deadline })).toEqual(O.some("Expired"))
  }
  expect(
    reason({ claim: OfflineClaim.cases.Granted.make(Struct.assign(claim, { deadline: claim.sessionEnds })) })
  ).toEqual(O.some("Expired"))
})

it("locks on rollback or an ambiguous switch and never grants a viewer a write", () => {
  expect(reason({ now: DateTime.subtractDuration(now, 1) })).toEqual(O.some("Clock"))
  expect(reason({ origin: origin + "1" })).toEqual(O.some("Changed"))
  expect(reason({ session: O.none() })).toEqual(O.some("Changed"))
  expect(reason({ session: O.some("test-two") })).toEqual(O.some("Changed"))
  expect(reason({ row: Prepared.make(Struct.assign(row, { account: scope })) })).toEqual(O.some("Changed"))
  expect(reason({ row: lock(row) })).toEqual(O.some("Locked"))
  expect(reason({ row: Prepared.make(Struct.assign(row, { clearing: true })) })).toEqual(O.some("Cleanup"))
  const viewer = OfflineClaim.cases.Granted.make(Struct.assign(claim, { role: "viewer" as const }))
  expect(reason({ claim: viewer })).toEqual(O.some("Locked"))
  expect(reason({ claim: viewer, write: false })).toEqual(O.none())
  expect(reason({ claim: OfflineClaim.cases.Removed.make(fields), write: false })).toEqual(O.some("Locked"))
})

// Breaks when a file stays told of sharing although the browser was prepared again while sharing was off, or when
// preparing again tells a file of sharing, or loses what the stored row knows of it.
it("keeps what a prepared browser knows of its file, and forgets the promise to share it where sharing is off", () => {
  const offered = OfflineClaim.cases.Granted.make(Struct.assign(claim, { sharing: true }))
  const again = Enrollment.make({ scope, grant: SecureRandom.uuidV4Unsafe() })
  const answer = { enrollment: again, proof, session, member: row.member, cleanupOwner: scope }
  // No value here is the one a new row starts with, so that a field left out shows.
  const handover = O.some(
    Handover.make({ importId, opening: 1, omitted: 1, offered: false, removed: true, resultRead: true })
  )
  const told = Prepared.make(
    Struct.assign(row, {
      fileName: O.some("yard.csv"),
      promiseLost: true,
      gaveWay: row.file,
      sharingTold: true,
      paused: true,
      sharedFile: row.file,
      pressing: true,
      leaving: true,
      handover
    })
  )
  const toldAfter = (input: { readonly claim: OfflineClaim.Granted; readonly stored: O.Option<Prepared> }) =>
    preparedRow({ ...answer, ...input }).sharingTold
  expect(toldAfter({ claim: offered, stored: O.some(told) })).toBe(true)
  expect(toldAfter({ claim, stored: O.some(told) })).toBe(false)
  expect(toldAfter({ claim: offered, stored: O.some(row) })).toBe(false)
  expect(toldAfter({ claim: offered, stored: O.none() })).toBe(false)
  expect(preparedRow({ ...answer, claim: offered, stored: O.some(told) })).toEqual(
    Prepared.make(Struct.assign(told, { enrollment: again, observed: claim.checkedAt }))
  )
})

it("distinguishes a temporary lock from cleanup and unrelated storage notifications", () => {
  const issue = (saved: O.Option<Prepared>) =>
    O.map(enrollmentRefusal({ saved, expected: enrollment }), (error) => error.reason)
  expect(issue(O.some(row))).toEqual(O.none())
  expect(issue(O.none())).toEqual(O.some("Changed"))
  expect(issue(O.some(lock(row)))).toEqual(O.some("Locked"))
  const clearing = Prepared.make(Struct.assign(lock(row), { clearing: true }))
  expect(issue(O.some(clearing))).toEqual(O.some("Cleanup"))
  const replacement = Enrollment.make({ scope: account, grant: enrollment.grant })
  expect(issue(O.some(Prepared.make(Struct.assign(clearing, { enrollment: replacement }))))).toEqual(O.some("Changed"))
  const renewed = Enrollment.make({ scope: enrollment.scope, grant: SecureRandom.uuidV4Unsafe() })
  expect(issue(O.some(Prepared.make(Struct.assign(row, { enrollment: renewed }))))).toEqual(O.some("Renewed"))
})

it("fences an old worker across a scope switch, recheck and pending deletion", () => {
  const index = choose({ index: OfflineIndex.empty, row })
  const other = Enrollment.make({ scope: Str.repeat("c", 64), grant: SecureRandom.uuidV4Unsafe() })
  const switched = choose({ index, row: Prepared.make(Struct.assign(row, { enrollment: other })) })
  expect(switched.entries).toHaveLength(2)
  expect(current({ index: switched, expected: enrollment })).toBe(false)
  const expected = Enrollment.make({ scope, grant: SecureRandom.uuidV4Unsafe() })
  const next = Prepared.make(Struct.assign(row, { enrollment: expected }))
  const back = choose({ index: switched, row: next })
  expect(current({ index: back, expected: enrollment })).toBe(false)
  expect(current({ index: back, expected })).toBe(true)
  const fenced = choose({ index: back, row: lock(next) })
  expect(current({ index: fenced, expected })).toBe(false)
  expect(O.map(selected(fenced), (record) => record.pending)).toEqual(O.some(2))
  expect(fenced.entries).toHaveLength(2)
})

it.effect(
  "rejects an invalid pin or signature before trusting any claimed removal",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const payload = yield* OfflineClaim.encodeJson(OfflineClaim.cases.Removed.make(fields)).pipe(Effect.orDie)
    const answer = OfflineAnswer.make(Struct.assign(proof, { payload }))
    for (const pin of [new Uint8Array(1), proof.publicKey]) {
      const failed = yield* Effect.isFailure(verifyProof({ pin, proof: answer }))
      expect(failed).toBe(true)
    }
    const pair = yield* Effect.promise(() => crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]))
    if (!("publicKey" in pair)) return expect.fail("Expected an Ed25519 key pair")
    const exported = yield* Effect.promise(() => crypto.subtle.exportKey("raw", pair.publicKey))
    if (!(exported instanceof ArrayBuffer)) return expect.fail("Expected a raw public key")
    const pin = new Uint8Array(exported)
    const raw = yield* Effect.promise(() =>
      crypto.subtle.sign("Ed25519", pair.privateKey, new TextEncoder().encode(payload))
    )
    const signature = new Uint8Array(raw)
    const signed = OfflineAnswer.make({ payload, publicKey: pin, signature })
    const verified = yield* verifyProof({ pin, proof: signed }).pipe(Effect.orDie)
    expect(verified).toEqual(OfflineClaim.cases.Removed.make(fields))
    const corrupt = new Uint8Array(signature)
    const bytes = new DataView(corrupt.buffer)
    bytes.setUint8(0, bytes.getUint8(0) ^ 1)
    const tampered = OfflineAnswer.make({ payload, publicKey: pin, signature: corrupt })
    const rejected = yield* Effect.isFailure(verifyProof({ pin, proof: tampered }))
    expect(rejected).toBe(true)
  })
)

it.effect(
  "finds a departing account without a membership list and separates another sign-in",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const email = AccountEmail.decodeOption("editor@example.com")
    const other = AccountEmail.decodeOption("other@example.com")
    const owner = yield* cleanupOwner({ email, account }).pipe(Effect.orDie)
    const repeated = yield* cleanupOwner({ email, account }).pipe(Effect.orDie)
    const another = yield* cleanupOwner({ email: other, account }).pipe(Effect.orDie)
    const differentHandle = yield* cleanupOwner({ email, account: scope }).pipe(Effect.orDie)
    const missing = yield* Effect.isFailure(cleanupOwner({ email: O.none(), account }))
    expect(repeated).toBe(owner)
    expect(another).not.toBe(owner)
    expect(differentHandle).not.toBe(owner)
    expect(missing).toBe(true)
  })
)

it.effect.each(["feed", "sharing"] as const)(
  "offers %s only where the signed grant says so",
  Effect.fnUntraced(function* (offer): Effect.fn.Return<void, S.SchemaError> {
    const signed = yield* OfflineClaim.encodeJson(claim)
    const older = Str.replace(signed, `,"${offer}":false`, "")
    expect(older).not.toContain(offer)
    const offers = Effect.fnUntraced(function* (payload: string): Effect.fn.Return<boolean, S.SchemaError> {
      const read = yield* OfflineClaim.decodeJson(payload)
      return OfflineClaim.guards.Granted(read) && read[offer]
    })
    const missing = yield* offers(older)
    const refused = yield* offers(signed)
    const offered = yield* offers(Str.replace(signed, `"${offer}":false`, `"${offer}":true`))
    expect([missing, refused, offered]).toEqual([false, false, true])
  })
)

const viewer = OfflineClaim.cases.Granted.make(Struct.assign(claim, { role: "viewer" as const }))
const pausedRow = Prepared.make(Struct.assign(row, { paused: true }))

// Breaks when a pause is forgotten once the server says editor again, or holds where nothing can be sent.
it("keeps a paused draft readable and refuses its edits, also under an editor's grant, where sharing is offered", () => {
  const offered = OfflineClaim.cases.Granted.make(Struct.assign(claim, { sharing: true }))
  expect(reason({ row: pausedRow, claim: offered })).toEqual(O.some("Locked"))
  expect(reason({ row: pausedRow, claim: offered, write: false })).toEqual(O.none())
  expect(mayEdit({ row, claim: offered })).toBe(true)
  expect(mayEdit({ row: pausedRow, claim: offered })).toBe(false)
  expect(mayEdit({ row: pausedRow, claim })).toBe(true)
  expect(mayEdit({ row, claim: viewer })).toBe(false)
})

// Breaks when an editor's answer alone ends a pause, or a viewer's own press does.
it("ends a pause only where the person asked and the server says editor", () => {
  const after = (input: Omit<Parameters<typeof pausedAfter>[0], "row">) =>
    A.map([row, pausedRow], (saved) => pausedAfter({ ...input, row: saved }))
  expect(after({ claim, resume: false })).toEqual([false, true])
  expect(after({ claim, resume: true })).toEqual([false, false])
  expect(after({ claim: viewer, resume: false })).toEqual([true, true])
  expect(after({ claim: viewer, resume: true })).toEqual([true, true])
})

// Breaks when a late answer pauses another membership or account, or a draft the person resumed meanwhile.
it("lets a viewer's late answer pause only the membership it was asked for, unless the person resumed", () => {
  const late = (input: Partial<Parameters<typeof pausesLate>[0]>) =>
    pausesLate({ saved: row, row, claim: viewer, ...input })
  const elsewhere = Enrollment.make({ scope: account, grant: enrollment.grant })
  expect(late({})).toBe(true)
  expect(late({ claim })).toBe(false)
  expect(late({ row: pausedRow })).toBe(false)
  expect(late({ row: pausedRow, saved: pausedRow })).toBe(true)
  expect(late({ saved: Prepared.make(Struct.assign(row, { account: scope })) })).toBe(false)
  expect(late({ saved: Prepared.make(Struct.assign(row, { enrollment: elsewhere })) })).toBe(false)
})

// Breaks when a record from before sharing cannot be read, reads as paused, or says that the server has its file.
it.effect(
  "reads an older record as not paused, with a file that only this browser has",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const written = yield* S.encodeEffect(Prepared)(row)
    const older = Struct.omit(written, ["paused", "sharedFile"])
    const read = yield* S.decodeEffect(Prepared)(older)
    expect(read).toEqual(row)
    expect({ paused: read.paused, sharedFile: read.sharedFile }).toEqual({ paused: false, sharedFile: O.none() })
  })
)

// Breaks when any one of the three reasons to send nothing is dropped.
it("names a member to send for only after a recheck, where sharing is offered and the draft may be edited", () => {
  const access = { row, editable: true, sharing: true }
  expect(senderOf({ access, rechecked: true })).toEqual(O.some(row.member))
  expect(senderOf({ access, rechecked: false })).toEqual(O.none())
  expect(senderOf({ access: { ...access, sharing: false }, rechecked: true })).toEqual(O.none())
  expect(senderOf({ access: { ...access, editable: false }, rechecked: true })).toEqual(O.none())
})
