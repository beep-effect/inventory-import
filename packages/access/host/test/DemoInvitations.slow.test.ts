/**
 * Demo proofs issued and spent through {@link demoInvitations} and durable grants read by {@link demoClaims} on the
 * migrated application's {@link D1Binding}.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import * as TestClock from "effect/testing/TestClock"

import { D1Binding } from "@beep/d1/D1"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { Drizzle } from "@beep/d1/Drizzle"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { DemoDeliveryShape } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoEntryRefused } from "@inventory/access-domain/Session/DemoInvitations.port"
import { DemoGrant } from "@inventory/access-domain/Session/values/DemoGrant.value"
import { accessDeparture } from "@inventory/access-host/AccessDeparture"
import { demoClaims, demoInvitations } from "@inventory/access-host/DemoInvitations.adapter"
import { OrganizationRecordsD1, departureRun } from "@inventory/access-host/OrganizationRecordsD1"
import { RequestId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { DepartureRequest, OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import { StorageUnavailable } from "@inventory/kernel/Storage"

const database = D1Test.layer(
  D1TestOptions.make({ migrations: new URL("../../../../apps/inventory/migrations/", import.meta.url) })
)
const origin = "https://demo.example.test"
const otherOrigin = "https://other.example.test"
const issuerId = UserId.make("usr_demo_issuer")
const nextIssuerId = UserId.make("usr_demo_replacement_issuer")
const mailbox = (local: string) => Result.getOrThrow(AccountEmail.decodeResult(`${local}@example.test`))

const setup = Effect.gen(function* () {
  const db = yield* D1Binding
  const outbox: Array<Parameters<DemoDeliveryShape["deliver"]>[0]> = []
  const delivery: DemoDeliveryShape = {
    deliver: (mail) =>
      Effect.sync(() => {
        outbox.push(mail)
      })
  }
  const ledger = demoInvitations({ database: db, origin, delivery })
  const other = demoInvitations({ database: db, origin: otherOrigin, delivery })
  const latest = Effect.sync(() => A.last(outbox)).pipe(Effect.flatMap(Effect.fromOption), Effect.orDie)
  const issue = (email: AccountEmail) => ledger.issue({ email, issuerId }).pipe(Effect.andThen(latest))
  const addOrdinary = (email: AccountEmail) =>
    Effect.promise(() =>
      db
        .prepare(
          'INSERT INTO user (id, name, email, emailVerified, "createdAt", "updatedAt") VALUES (?, ?, ?, 1, ?, ?)'
        )
        .bind(
          SecureRandom.uuidV4Unsafe(),
          "Existing account",
          Redacted.value(email),
          "2026-01-01T00:00:00.000Z",
          "2026-01-01T00:00:00.000Z"
        )
        .run()
    )
  return { db, outbox, latest, ledger, other, issue, addOrdinary }
})

layer(database, { timeout: "120 seconds" })("demo invitation ledger", (it) => {
  it.effect(
    "expires a first proof at seven days, with an unclaimed mailbox still replaceable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, D1Binding> {
      const { issue, ledger } = yield* setup
      const email = mailbox("expired")
      const first = yield* issue(email)
      yield* TestClock.adjust(Duration.days(7))
      const expired = yield* Effect.flip(ledger.redeem(first.ticket))
      expect(expired).toEqual(DemoEntryRefused.make({}))
      const replacement = yield* issue(email)
      const opened = yield* ledger.redeem(replacement.ticket)
      expect(opened.firstUse).toBe(true)
    })
  )

  it.effect(
    "replaces a pending proof and records the operator who issued the winning proof",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, D1Binding> {
      const { issue, latest, ledger } = yield* setup
      const email = mailbox("replacement")
      const first = yield* issue(email)
      yield* ledger.issue({ email, issuerId: nextIssuerId })
      const replacement = yield* latest
      const oldLink = yield* Effect.flip(ledger.redeem(first.ticket))
      expect(oldLink).toEqual(DemoEntryRefused.make({}))
      const { grant } = yield* ledger.redeem(replacement.ticket)
      expect(grant.issuerId).toBe(nextIssuerId)
      const afterClaim = yield* Effect.flip(ledger.revoke(email))
      expect(afterClaim).toEqual(DemoEntryRefused.make({}))
      const reissue = yield* Effect.flip(ledger.issue({ email, issuerId }))
      expect(reissue).toEqual(DemoEntryRefused.make({}))
    })
  )

  it.effect(
    "revokes an unclaimed link without leaving a complete grant",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, D1Binding> {
      const { db, issue, ledger } = yield* setup
      const email = mailbox("revoked")
      const { ticket } = yield* issue(email)
      const id = yield* Effect.promise(() =>
        db
          .prepare("SELECT invitationId FROM demoInvitation WHERE origin = ? AND email = ?")
          .bind(origin, Redacted.value(email))
          .first<string>("invitationId")
      ).pipe(
        Effect.map(O.fromNullOr),
        Effect.flatMap(Effect.fromOption),
        Effect.map((value) => RequestId.make(value)),
        Effect.orDie
      )
      const before = yield* demoClaims(db).grant(id)
      assertNone(before)
      yield* ledger.revoke(email)
      const revoked = yield* Effect.flip(ledger.redeem(ticket))
      expect(revoked).toEqual(DemoEntryRefused.make({}))
      const after = yield* demoClaims(db).grant(id)
      assertNone(after)
    })
  )

  it.effect(
    "lets one racing redemption create exactly a verified user and a durable grant",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, D1Binding> {
      const { db, issue, ledger } = yield* setup
      const email = mailbox("race")
      const { ticket } = yield* issue(email)
      const digest = yield* Effect.promise(() =>
        db
          .prepare("SELECT digest FROM demoInvitation WHERE origin = ? AND email = ?")
          .bind(origin, Redacted.value(email))
          .first<string>("digest")
      )
      expect(typeof digest === "string" && /^[0-9a-f]{64}$/.test(digest) && digest !== Redacted.value(ticket)).toBe(
        true
      )
      const results = yield* Effect.all([Effect.result(ledger.redeem(ticket)), Effect.result(ledger.redeem(ticket))], {
        concurrency: "unbounded"
      })
      const accepted = yield* Effect.fromOption(A.head(A.getSuccesses(results))).pipe(Effect.orDie)
      expect(accepted.firstUse).toBe(true)
      expect(A.getFailures(results)).toEqual([DemoEntryRefused.make({})])
      const secondAttempt = yield* Effect.flip(ledger.redeem(ticket))
      expect(secondAttempt).toEqual(DemoEntryRefused.make({}))
      const recorded = yield* demoClaims(db).grant(accepted.grant.invitationId)
      assertSome(recorded, accepted.grant)
      const rows = yield* Effect.promise(() =>
        db
          .prepare(
            'SELECT name, emailVerified, (SELECT count(*) FROM account WHERE "userId" = user.id) AS accounts, ' +
              '(SELECT count(*) FROM member WHERE "userId" = user.id) AS memberships, ' +
              '(SELECT count(*) FROM session WHERE "userId" = user.id) AS sessions FROM user WHERE email = ?'
          )
          .bind(Redacted.value(email))
          .all()
      )
      expect(rows.results).toEqual([
        { name: "Demo reviewer", emailVerified: 1, accounts: 0, memberships: 0, sessions: 0 }
      ])
    })
  )

  it.effect(
    "rolls the new account back if the batch cannot record the first claim",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, D1Binding> {
      const { db, issue, ledger } = yield* setup
      const email = mailbox("rollback")
      const { ticket } = yield* issue(email)
      yield* Effect.promise(() =>
        db
          .prepare(
            "CREATE TRIGGER reject_demo_claim BEFORE UPDATE OF userId ON demoInvitation " +
              "WHEN NEW.email = 'rollback@example.test' BEGIN SELECT RAISE(ABORT, 'fixture'); END"
          )
          .run()
      )
      const rolledBack = yield* Effect.flip(ledger.redeem(ticket))
      expect(rolledBack).toBeInstanceOf(StorageUnavailable)
      const rows = yield* Effect.promise(() =>
        db.prepare("SELECT id FROM user WHERE email = ?").bind(Redacted.value(email)).all()
      )
      expect(rows.results).toEqual([])
      yield* Effect.promise(() => db.prepare("DROP TRIGGER reject_demo_claim").run())
      const recovered = yield* ledger.redeem(ticket)
      expect(recovered.firstUse).toBe(true)
    })
  )

  it.effect(
    "refuses an ordinary account at issue and an account created after issue",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, D1Binding> {
      const { addOrdinary, issue, ledger, outbox } = yield* setup
      const existing = mailbox("existing")
      const later = mailbox("registered-later")
      yield* addOrdinary(existing)
      const occupied = yield* Effect.flip(ledger.issue({ email: existing, issuerId }))
      expect(occupied).toEqual(DemoEntryRefused.make({}))
      const first = yield* issue(later)
      yield* addOrdinary(later)
      const lateConflict = yield* Effect.flip(ledger.redeem(first.ticket))
      expect(lateConflict).toEqual(DemoEntryRefused.make({}))
      yield* ledger.request(existing)
      yield* ledger.request(later)
      yield* ledger.request(mailbox("unknown"))
      expect(outbox).toHaveLength(1)
    })
  )

  it.effect(
    "isolates proofs and mail requests by origin on a shared database",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, D1Binding> {
      const { issue, ledger, other, outbox } = yield* setup
      const email = mailbox("isolated")
      const { ticket } = yield* issue(email)
      const wrongOrigin = yield* Effect.flip(other.redeem(ticket))
      expect(wrongOrigin).toEqual(DemoEntryRefused.make({}))
      yield* ledger.redeem(ticket)
      yield* other.request(email)
      expect(outbox).toHaveLength(1)
    })
  )

  it.effect(
    "recovers the same grant with a fresh proof and throttles concurrent mail requests",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, D1Binding> {
      const { issue, ledger, outbox, latest } = yield* setup
      const email = mailbox("returning")
      const first = yield* issue(email)
      const { grant } = yield* ledger.redeem(first.ticket)
      yield* Effect.all([ledger.request(email), ledger.request(email)], { concurrency: "unbounded" })
      expect(outbox).toHaveLength(2)
      const second = yield* latest
      expect(second.to).toEqual(email)
      expect(second.firstUse).toBe(false)
      const secondOpen = yield* ledger.redeem(second.ticket)
      expect(secondOpen).toEqual({ grant, firstUse: false })
      const spent = yield* Effect.flip(ledger.redeem(second.ticket))
      expect(spent).toEqual(DemoEntryRefused.make({}))
      yield* ledger.request(email)
      expect(outbox).toHaveLength(2)
      yield* TestClock.adjust(Duration.minutes(1))
      yield* ledger.request(email)
      const expired = yield* latest
      yield* TestClock.adjust(Duration.minutes(10))
      const timedOut = yield* Effect.flip(ledger.redeem(expired.ticket))
      expect(timedOut).toEqual(DemoEntryRefused.make({}))
      yield* ledger.request(email)
      const recovered = yield* latest
      const recoveredOpen = yield* ledger.redeem(recovered.ticket)
      expect(recoveredOpen).toEqual({ grant, firstUse: false })
    })
  )

  it.effect(
    "refuses returning links for a blocked user or a mailbox that changed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, D1Binding> {
      const { db, issue, ledger, outbox, latest } = yield* setup
      const email = mailbox("ineligible")
      const { ticket } = yield* issue(email)
      const { grant } = yield* ledger.redeem(ticket)
      yield* ledger.request(email)
      const blocked = yield* latest
      yield* Effect.promise(() => db.prepare("UPDATE user SET banned = 1 WHERE id = ?").bind(grant.userId).run())
      const barred = yield* Effect.flip(ledger.redeem(blocked.ticket))
      expect(barred).toEqual(DemoEntryRefused.make({}))
      yield* TestClock.adjust(Duration.minutes(1))
      yield* ledger.request(email)
      expect(outbox).toHaveLength(2)
      yield* Effect.promise(() => db.prepare("UPDATE user SET banned = 0 WHERE id = ?").bind(grant.userId).run())
      yield* ledger.request(email)
      const changed = yield* latest
      const changedEmail = mailbox("changed")
      yield* Effect.promise(() =>
        db.prepare("UPDATE user SET email = ? WHERE id = ?").bind(Redacted.value(changedEmail), grant.userId).run()
      )
      const changedOwner = yield* Effect.flip(ledger.redeem(changed.ticket))
      expect(changedOwner).toEqual(DemoEntryRefused.make({}))
      yield* TestClock.adjust(Duration.minutes(1))
      yield* ledger.request(email)
      yield* ledger.request(changedEmail)
      expect(outbox).toHaveLength(3)
    })
  )
})

const departure = Layer.merge(OrganizationRecordsD1, Drizzle.layer).pipe(Layer.provideMerge(database))
const retire = Effect.fnUntraced(function* (
  grant: DemoGrant
): Effect.fn.Return<void, StorageUnavailable, Layer.Success<typeof departure>> {
  const sql = yield* SqlClient.SqlClient
  const records = yield* OrganizationRecords
  const { organizationId } = DemoGrant.workspace(grant)
  const request = DepartureRequest.make({ organizationId, slug: organizationId })
  yield* sql`INSERT INTO organization (id, name, slug, createdAt) VALUES (${organizationId}, 'Demo', ${organizationId}, '2026-01-01T00:00:00.000Z')`.pipe(
    Effect.orDie
  )
  const closed = yield* records.close(request)
  expect(closed).toBe(true)
  const sweep = yield* accessDeparture
  const claim = yield* departureRun
  const swept = yield* claim({ request, execute: ({ holder }) => sweep({ request, holder, children: [] }) })
  assertSome(swept, 0)
})

const reuseMailbox = Effect.gen(function* () {
  const email = mailbox(SecureRandom.uuidV4Unsafe())
  const { issue, ledger, latest } = yield* setup
  const sql = yield* SqlClient.SqlClient
  const first = yield* issue(email)
  const owner = yield* ledger.redeem(first.ticket)
  yield* retire(owner.grant)
  yield* ledger.request(email)
  const proof = yield* latest
  yield* sql`UPDATE user SET email=${`moved-${Redacted.value(email)}`} WHERE id=${owner.grant.userId}`
  const next = yield* issue(email)
  const current = yield* ledger.redeem(next.ticket)
  return { email, ledger, latest, owner, current, proof }
})

layer(departure, { timeout: "120 seconds" })("retired invitation", (it) => {
  it.effect(
    "removes the departed workspace's invitation and leaves another reviewer's row as it was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Layer.Success<typeof departure>> {
      const { ledger, issue } = yield* setup
      const sql = yield* SqlClient.SqlClient
      const stayingProof = yield* issue(mailbox("staying-reviewer"))
      const staying = yield* ledger.redeem(stayingProof.ticket)
      const leavingProof = yield* issue(mailbox("leaving-reviewer"))
      const leaving = yield* ledger.redeem(leavingProof.ticket)
      const kept = staying.grant.invitationId
      const invitations = sql`SELECT * FROM demoInvitation WHERE invitationId IN (${kept},${leaving.grant.invitationId})`
      const before = yield* invitations
      expect(before).toHaveLength(2)
      yield* retire(leaving.grant)
      const after = yield* invitations
      expect(after).toHaveLength(1)
      expect(after).toEqual(A.filter(before, ({ invitationId }) => invitationId === kept))
    })
  )

  it.effect(
    "replaces a departed reviewer's stale proof when another account holds the mailbox",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Layer.Success<typeof departure>> {
      const { email, ledger, latest, current, proof } = yield* reuseMailbox
      yield* retire(current.grant)
      const rejected = yield* ledger.redeemAccount(proof.ticket)
      assertNone(rejected)
      yield* ledger.request(email)
      const fresh = yield* latest
      const account = yield* ledger.redeemAccount(fresh.ticket)
      assertSome(account, current.grant.userId)
    })
  )

  it.effect(
    "leaves the current owner's proof alone when the departing account has moved",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Layer.Success<typeof departure>> {
      const sql = yield* SqlClient.SqlClient
      const { email, ledger, owner, current: moved, proof } = yield* reuseMailbox
      yield* sql`UPDATE user SET email='elsewhere@example.test' WHERE id=${moved.grant.userId}`
      yield* sql`UPDATE user SET email=${Redacted.value(email)} WHERE id=${owner.grant.userId}`
      yield* retire(moved.grant)
      const admitted = yield* ledger.redeemAccount(proof.ticket)
      assertSome(admitted, owner.grant.userId)
    })
  )

  it.effect(
    "keeps an interrupted workspace admission until its session write can no longer race removal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Layer.Success<typeof departure>> {
      const { ledger, issue } = yield* setup
      const sql = yield* SqlClient.SqlClient
      const records = yield* OrganizationRecords
      const issued = yield* issue(mailbox("timed-out"))
      const { grant } = yield* ledger.redeem(issued.ticket)
      const { organizationId } = DemoGrant.workspace(grant)
      const request = DepartureRequest.make({ organizationId, slug: organizationId })
      yield* sql`INSERT INTO organization (id, name, slug, createdAt) VALUES (${organizationId}, 'Waiting', ${organizationId}, '2026-01-01T00:00:00.000Z')`
      const started = yield* Deferred.make<void>()
      const session = yield* ledger
        .withWorkspace({
          grant,
          run: Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never))
        })
        .pipe(Effect.flip, Effect.forkChild)
      yield* Deferred.await(started)
      yield* TestClock.adjust(Duration.minutes(5))
      const failure = yield* Fiber.join(session)
      assertTrue(StorageUnavailable.is(failure))
      const tickets = yield* sql`SELECT ticket FROM organizationWriter WHERE organizationId=${organizationId}`
      expect(tickets).toHaveLength(1)
      const closed = yield* records.close(request)
      expect(closed).toBe(false)
    })
  )
  it.effect(
    "rejects an old link during and after departure and admits only a new account-only proof after cooldown",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Layer.Success<typeof departure>> {
      const { db, ledger, other, issue, latest, outbox } = yield* setup
      const sql = yield* SqlClient.SqlClient
      const records = yield* OrganizationRecords
      const sweep = yield* accessDeparture
      const email = mailbox("departing")
      const issued = yield* issue(email)
      const { grant } = yield* ledger.redeem(issued.ticket)
      const { organizationId } = DemoGrant.workspace(grant)
      const request = DepartureRequest.make({ organizationId, slug: organizationId })
      yield* sql`INSERT INTO organization (id, name, slug, createdAt) VALUES (${organizationId}, 'Demo', ${organizationId}, '2026-01-01T00:00:00.000Z')`.pipe(
        Effect.orDie
      )
      yield* ledger.request(email)
      const pending = yield* latest
      const racing = yield* ledger.withWorkspace({ grant, run: records.close(request) })
      expect(racing).toBe(false)
      const closed = yield* records.close(request)
      expect(closed).toBe(true)
      const during = yield* Effect.flip(ledger.redeem(pending.ticket))
      expect(during).toEqual(DemoEntryRefused.make({}))
      const denied = yield* Effect.flip(
        ledger.withWorkspace({ grant, run: Effect.die(Invariant.make({ message: "reopened a closed workspace" })) })
      )
      expect(denied).toEqual(DemoEntryRefused.make({}))
      const claim = yield* departureRun
      const swept = yield* claim({ request, execute: ({ holder }) => sweep({ request, holder, children: [] }) })
      assertSome(swept, 0)
      const gone = yield* demoClaims(db).grant(grant.invitationId)
      assertNone(gone)
      const after = yield* Effect.flip(ledger.redeem(pending.ticket))
      expect(after).toEqual(DemoEntryRefused.make({}))
      const stale = yield* ledger.redeemAccount(pending.ticket)
      assertNone(stale)
      const reissue = yield* Effect.flip(issue(email))
      expect(reissue).toEqual(DemoEntryRefused.make({}))
      yield* ledger.request(email)
      expect(outbox).toHaveLength(2)
      yield* TestClock.adjust(Duration.minutes(1))
      yield* ledger.request(email)
      expect(outbox).toHaveLength(3)
      const fresh = yield* latest
      const wrongSite = yield* other.redeemAccount(fresh.ticket)
      assertNone(wrongSite)
      const noWorkspace = yield* Effect.flip(ledger.redeem(fresh.ticket))
      expect(noWorkspace).toEqual(DemoEntryRefused.make({}))
      const racingProofs = yield* Effect.all([ledger.redeemAccount(fresh.ticket), ledger.redeemAccount(fresh.ticket)], {
        concurrency: "unbounded"
      })
      expect(A.getSomes(racingProofs)).toEqual([grant.userId])
      expect(A.filter(racingProofs, O.isNone)).toHaveLength(1)
      const replay = yield* ledger.redeemAccount(fresh.ticket)
      assertNone(replay)
    })
  )
})
