/**
 * {@link MemberRowStoreD1} on the application's D1 migrations and seeded memberships: each write of
 * `MemberRows` handed twice is made once, even after a later write changed the row; a founding writes the
 * organization and its first admin with no line, and adopts a seeded one; a join of a member whose row is
 * stored never linked or under the same account adopts the row with no new line; a change of role names the
 * member as they are called now and the roles the event names; a removal keeps the row unlinked and dated; and
 * a change for a member with no row, an add whose stored row is linked to another account or was removed, or a
 * batch D1 refuses, stops the write with nothing written.
 * {@link OrganizationMirrorBetterAuth} creates the auth organization once without writing a membership.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"

import { MemberRowStore } from "@inventory/access-domain/People/MemberRowStore.port"
import { OrganizationMirror } from "@inventory/access-domain/People/OrganizationMirror.port"
import { MemberRowWrite } from "@inventory/access-domain/People/values/MemberRowWrite.value"
import { MemberRowStoreD1 } from "@inventory/access-host/MemberRowStoreD1"
import { OrganizationMirrorBetterAuth } from "@inventory/access-host/OrganizationMirrorBetterAuth"
import { WritePlace } from "@inventory/kernel/EventPlace"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import type { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { database, signInLayer, testConfig } from "./support/seededD1.ts"

const store = MemberRowStoreD1.pipe(
  Layer.provide(OrganizationMirror.none),
  Layer.provideMerge(signInLayer),
  Layer.provideMerge(database),
  Layer.provide(testConfig)
)

const prairie = OrganizationId.make("org_prairie")
const dana = MemberId.make("mem_dana")
const marcus = MemberId.make("mem_marcus")
const at = DateTime.makeUnsafe("2026-12-16T09:00:00.000Z")
const place = (seq: number) => WritePlace.make({ stream: "Organization/org_prairie", seq })

const roleChanged = ({ seq, from, to }: { readonly seq: number; readonly from: Role; readonly to: Role }) =>
  MemberRowWrite.cases.RoleChanged.make({
    place: place(seq),
    at,
    organizationId: prairie,
    memberId: marcus,
    from,
    to,
    by: dana
  })
const removed = MemberRowWrite.cases.Removed.make({
  place: place(11),
  at,
  organizationId: prairie,
  memberId: marcus,
  role: "editor",
  by: dana
})
const joinedAs = ({
  seq,
  memberId,
  account,
  role
}: {
  readonly seq: number
  readonly memberId: string
  readonly account: string
  readonly role: Role
}) =>
  MemberRowWrite.cases.Joined.make({
    place: place(seq),
    at,
    organizationId: prairie,
    memberId: MemberId.make(memberId),
    account: UserId.make(account),
    role,
    by: dana
  })

/** Nadia's account, which no organization holds yet. */
const addNadia = Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  yield* sql`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
    VALUES ('usr_new', 'Nadia New', 'nadia@example-works.test', 1, '2026-12-16T00:00:00.000Z', '2026-12-16T00:00:00.000Z')`.pipe(
    Effect.orDie
  )
})

/** How many lines of one action an organization has, as the one row D1 answers with. */
const linesOf = Effect.fnUntraced(function* ({
  organizationId,
  action
}: {
  readonly organizationId: string
  readonly action: string
}): Effect.fn.Return<ReadonlyArray<{ readonly n: number }>, never, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: S.Struct({ organizationId: S.String, action: S.String }),
    Result: S.Struct({ n: S.Int }),
    execute: (request) =>
      sql`SELECT count(*) AS n FROM activity WHERE organizationId = ${request.organizationId} AND action = ${request.action}`
  })({ organizationId, action }).pipe(Effect.orDie)
})

/** How many lines and markers an organization has: what a refused write must leave as it was. */
const writtenIn = Effect.fnUntraced(function* (
  organizationId: string
): Effect.fn.Return<ReadonlyArray<{ readonly lines: number; readonly marks: number }>, never, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: S.String,
    Result: S.Struct({ lines: S.Int, marks: S.Int }),
    execute: (id) => sql`SELECT (SELECT count(*) FROM activity WHERE organizationId = ${id}) AS lines,
      (SELECT count(*) FROM accessProjectionMarker WHERE organizationId = ${id}) AS marks`
  })(organizationId).pipe(Effect.orDie)
})

/** A member's row as stored: its account, its name, its role and when it was removed. */
const memberRow = Effect.fnUntraced(function* ({
  organizationId,
  memberId
}: {
  readonly organizationId: string
  readonly memberId: string
}): Effect.fn.Return<
  ReadonlyArray<{
    readonly userId: string | null
    readonly name: string
    readonly role: string
    readonly removedAt: string | null
  }>,
  never,
  SqlClient.SqlClient
> {
  const sql = yield* SqlClient.SqlClient
  return yield* SqlSchema.findAll({
    Request: S.Struct({ organizationId: S.String, memberId: S.String }),
    Result: S.Struct({
      userId: S.NullOr(S.String),
      name: S.String,
      role: S.String,
      removedAt: S.NullOr(S.String)
    }),
    execute: (request) => sql`SELECT userId, name, role, removedAt FROM member
      WHERE organizationId = ${request.organizationId} AND id = ${request.memberId}`
  })({ organizationId, memberId }).pipe(Effect.orDie)
})

layer(store, { buildPerTest: true })("MemberRows on D1", (it) => {
  it.effect(
    "a change of role handed again after a later change leaves the later role and one line each",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      const first = roleChanged({ seq: 10, from: "editor", to: "viewer" })
      yield* rows.write(first)
      yield* rows.write(roleChanged({ seq: 11, from: "viewer", to: "editor" }))
      yield* rows.write(first)
      const row = yield* memberRow({ organizationId: prairie, memberId: marcus })
      expect(row).toEqual([{ userId: "usr_marcus", name: "Marcus Oyelaran", role: "editor", removedAt: null }])
      const lines = yield* linesOf({ organizationId: prairie, action: "RoleChanged" })
      expect(lines).toEqual([{ n: 2 }])
    })
  )

  it.effect(
    "a change of role names the member by their account's name now and the roles the event names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      const sql = yield* SqlClient.SqlClient
      yield* sql`UPDATE "user" SET name = 'Marcus Baker' WHERE id = 'usr_marcus'`.pipe(Effect.orDie)
      yield* rows.write(roleChanged({ seq: 10, from: "editor", to: "viewer" }))
      const lines = yield* SqlSchema.findAll({
        Request: S.String,
        Result: S.Struct({ actorName: S.String, name: S.String, from: S.String, to: S.String }),
        execute: (id) => sql`SELECT actorName, json_extract(fact, '$.name') AS name,
          json_extract(fact, '$.from') AS "from", json_extract(fact, '$.to') AS "to"
          FROM activity WHERE organizationId = ${id} AND action = 'RoleChanged'`
      })(prairie).pipe(Effect.orDie)
      expect(lines).toEqual([{ actorName: "Dana Whitfield", name: "Marcus Baker", from: "editor", to: "viewer" }])
      const row = yield* memberRow({ organizationId: prairie, memberId: marcus })
      expect(row).toEqual([{ userId: "usr_marcus", name: "Marcus Oyelaran", role: "viewer", removedAt: null }])
    })
  )

  it.effect(
    "a removal handed twice keeps the row, unlinked and dated, and writes one line naming the row's name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      yield* rows.write(removed)
      yield* rows.write(removed)
      const row = yield* memberRow({ organizationId: prairie, memberId: marcus })
      expect(row).toEqual([
        { userId: null, name: "Marcus Oyelaran", role: "editor", removedAt: "2026-12-16T09:00:00.000Z" }
      ])
      const sql = yield* SqlClient.SqlClient
      const lines = yield* SqlSchema.findAll({
        Request: S.String,
        Result: S.Struct({ name: S.String }),
        execute: (id) => sql`SELECT json_extract(fact, '$.name') AS name FROM activity
          WHERE organizationId = ${id} AND action = 'PersonRemoved'`
      })(prairie).pipe(Effect.orDie)
      expect(lines).toEqual([{ name: "Marcus Oyelaran" }])
    })
  )

  it.effect(
    "a join handed again after the member's removal leaves the row removed and one line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      yield* addNadia()
      const joined = joinedAs({ seq: 12, memberId: "mem_new", account: "usr_new", role: "editor" })
      yield* rows.write(joined)
      yield* rows.write(
        MemberRowWrite.cases.Removed.make({
          place: place(13),
          at,
          organizationId: prairie,
          memberId: MemberId.make("mem_new"),
          role: "editor",
          by: dana
        })
      )
      yield* rows.write(joined)
      const row = yield* memberRow({ organizationId: prairie, memberId: "mem_new" })
      expect(row).toEqual([{ userId: null, name: "Nadia New", role: "editor", removedAt: "2026-12-16T09:00:00.000Z" }])
      const lines = yield* linesOf({ organizationId: prairie, action: "PersonAdded" })
      expect(lines).toEqual([{ n: 1 }])
    })
  )

  it.effect(
    "a join of a member whose row is stored under the same account adopts the row, keeps its name and writes no line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      yield* rows.write(joinedAs({ seq: 12, memberId: "mem_priya", account: "usr_priya", role: "editor" }))
      const row = yield* memberRow({ organizationId: prairie, memberId: "mem_priya" })
      expect(row).toEqual([{ userId: "usr_priya", name: "Priya Raman", role: "editor", removedAt: null }])
      const lines = yield* linesOf({ organizationId: prairie, action: "PersonAdded" })
      expect(lines).toEqual([{ n: 0 }])
    })
  )

  it.effect(
    "a join of a member whose stored row was never linked adopts the row, keeps its name and writes no line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      const sql = yield* SqlClient.SqlClient
      yield* addNadia()
      yield* sql`UPDATE member SET userId = NULL WHERE organizationId = ${prairie} AND id = 'mem_priya'`.pipe(
        Effect.orDie
      )
      yield* rows.write(joinedAs({ seq: 12, memberId: "mem_priya", account: "usr_new", role: "editor" }))
      const row = yield* memberRow({ organizationId: prairie, memberId: "mem_priya" })
      expect(row).toEqual([{ userId: "usr_new", name: "Priya Raman", role: "editor", removedAt: null }])
      const written = yield* writtenIn(prairie)
      expect(written).toEqual([{ lines: 0, marks: 1 }])
    })
  )

  it.effect(
    "a join of a member whose stored row was removed stops the write and writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      const sql = yield* SqlClient.SqlClient
      yield* addNadia()
      yield* sql`UPDATE member SET userId = NULL, removedAt = '2026-12-01T00:00:00.000Z'
        WHERE organizationId = ${prairie} AND id = 'mem_priya'`.pipe(Effect.orDie)
      const before = yield* memberRow({ organizationId: prairie, memberId: "mem_priya" })
      const exit = yield* Effect.exit(
        rows.write(joinedAs({ seq: 12, memberId: "mem_priya", account: "usr_new", role: "editor" }))
      )
      assertTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause))
      const row = yield* memberRow({ organizationId: prairie, memberId: "mem_priya" })
      expect(row).toEqual(before)
      const written = yield* writtenIn(prairie)
      expect(written).toEqual([{ lines: 0, marks: 0 }])
    })
  )

  it.effect(
    "a join of a member whose stored row is linked to another account stops the write and writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      yield* addNadia()
      const before = yield* memberRow({ organizationId: prairie, memberId: "mem_priya" })
      const exit = yield* Effect.exit(
        rows.write(joinedAs({ seq: 12, memberId: "mem_priya", account: "usr_new", role: "editor" }))
      )
      assertTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause))
      const row = yield* memberRow({ organizationId: prairie, memberId: "mem_priya" })
      expect(row).toEqual(before)
      const written = yield* writtenIn(prairie)
      expect(written).toEqual([{ lines: 0, marks: 0 }])
    })
  )

  it.effect(
    "a founding whose founder's stored row is linked to another account stops the write and writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      const before = yield* memberRow({ organizationId: prairie, memberId: dana })
      const exit = yield* Effect.exit(
        rows.write(
          MemberRowWrite.cases.Founded.make({
            place: place(1),
            at,
            organizationId: prairie,
            name: "Prairie Supply",
            founder: dana,
            account: UserId.make("usr_marcus")
          })
        )
      )
      assertTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause))
      const row = yield* memberRow({ organizationId: prairie, memberId: dana })
      expect(row).toEqual(before)
      const written = yield* writtenIn(prairie)
      expect(written).toEqual([{ lines: 0, marks: 0 }])
    })
  )

  it.effect(
    "a join of a new member handed twice writes the row with the account's name and one line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      yield* addNadia()
      const joined = joinedAs({ seq: 13, memberId: "mem_new", account: "usr_new", role: "editor" })
      yield* rows.write(joined)
      yield* rows.write(joined)
      const row = yield* memberRow({ organizationId: prairie, memberId: "mem_new" })
      expect(row).toEqual([{ userId: "usr_new", name: "Nadia New", role: "editor", removedAt: null }])
      const sql = yield* SqlClient.SqlClient
      const lines = yield* SqlSchema.findAll({
        Request: S.String,
        Result: S.Struct({ actorName: S.String, name: S.String, role: S.String }),
        execute: (id) => sql`SELECT actorName, json_extract(fact, '$.name') AS name,
          json_extract(fact, '$.role') AS role FROM activity WHERE organizationId = ${id} AND action = 'PersonAdded'`
      })(prairie).pipe(Effect.orDie)
      expect(lines).toEqual([{ actorName: "Dana Whitfield", name: "Nadia New", role: "editor" }])
    })
  )

  it.effect(
    "a founding writes the organization and its first admin, and no line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      const meadow = OrganizationId.make("org_meadow")
      yield* rows.write(
        MemberRowWrite.cases.Founded.make({
          place: WritePlace.make({ stream: "Organization/org_meadow", seq: 1 }),
          at,
          organizationId: meadow,
          name: "Meadow Goods",
          founder: MemberId.make("mem_meadow_marcus"),
          account: UserId.make("usr_marcus")
        })
      )
      const row = yield* memberRow({ organizationId: meadow, memberId: "mem_meadow_marcus" })
      expect(row).toEqual([{ userId: "usr_marcus", name: "Marcus Oyelaran", role: "admin", removedAt: null }])
      const sql = yield* SqlClient.SqlClient
      const organizations = yield* SqlSchema.findAll({
        Request: S.String,
        Result: S.Struct({ name: S.String, slug: S.String }),
        execute: (id) => sql`SELECT name, slug FROM organization WHERE id = ${id}`
      })(meadow).pipe(Effect.orDie)
      expect(organizations).toEqual([{ name: "Meadow Goods", slug: "org_meadow" }])
      const lines = yield* SqlSchema.findAll({
        Request: S.String,
        Result: S.Struct({ n: S.Int }),
        execute: (id) => sql`SELECT count(*) AS n FROM activity WHERE organizationId = ${id}`
      })(meadow).pipe(Effect.orDie)
      expect(lines).toEqual([{ n: 0 }])
    })
  )

  it.effect(
    "a founding of a seeded organization keeps its name and adopts its seeded first admin",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      yield* rows.write(
        MemberRowWrite.cases.Founded.make({
          place: place(1),
          at,
          organizationId: prairie,
          name: "Prairie Supply",
          founder: dana,
          account: UserId.make("usr_dana")
        })
      )
      const sql = yield* SqlClient.SqlClient
      const organizations = yield* SqlSchema.findAll({
        Request: S.String,
        Result: S.Struct({ name: S.String }),
        execute: (id) => sql`SELECT name FROM organization WHERE id = ${id}`
      })(prairie).pipe(Effect.orDie)
      expect(organizations).toEqual([{ name: "Example Works (test)" }])
      const row = yield* memberRow({ organizationId: prairie, memberId: dana })
      expect(row).toEqual([{ userId: "usr_dana", name: "Dana Whitfield", role: "admin", removedAt: null }])
      const written = yield* writtenIn(prairie)
      expect(written).toEqual([{ lines: 0, marks: 1 }])
    })
  )

  it.effect(
    "a change of role for a member with no row stops the write and writes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      const exit = yield* Effect.exit(
        rows.write(
          MemberRowWrite.cases.RoleChanged.make({
            place: place(14),
            at,
            organizationId: prairie,
            memberId: MemberId.make("mem_gone"),
            from: "editor",
            to: "viewer",
            by: dana
          })
        )
      )
      assertTrue(Exit.isFailure(exit) && Cause.hasDies(exit.cause))
      const written = yield* writtenIn(prairie)
      expect(written).toEqual([{ lines: 0, marks: 0 }])
    })
  )

  it.effect(
    "a join under a member id another organization holds is refused whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      yield* addNadia()
      const exit = yield* Effect.exit(
        rows.write(joinedAs({ seq: 15, memberId: "mem_dana_northline", account: "usr_new", role: "viewer" }))
      )
      assertTrue(Exit.isFailure(exit) && Cause.hasFails(exit.cause))
      const written = yield* writtenIn(prairie)
      expect(written).toEqual([{ lines: 0, marks: 0 }])
    })
  )

  it.effect(
    "a join of an account another row of the organization holds is refused whole",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, MemberRowStore | SqlClient.SqlClient> {
      const rows = yield* MemberRowStore
      const exit = yield* Effect.exit(
        rows.write(joinedAs({ seq: 16, memberId: "mem_marcus_again", account: "usr_marcus", role: "viewer" }))
      )
      assertTrue(Exit.isFailure(exit) && Cause.hasFails(exit.cause))
      const written = yield* writtenIn(prairie)
      expect(written).toEqual([{ lines: 0, marks: 0 }])
    })
  )
})

layer(OrganizationMirrorBetterAuth.pipe(Layer.provideMerge(BetterAuthTest.signedOut)))(
  "the organization mirror on Better Auth's adapter",
  (it) => {
    it.effect(
      "creates the auth organization once and writes no membership",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        BetterAuthError | StorageUnavailable,
        BetterAuth | OrganizationMirror
      > {
        const mirror = yield* OrganizationMirror
        const { adapter } = yield* BetterAuth
        const founding = MemberRowWrite.cases.Founded.make({
          organizationId: OrganizationId.make("org_mirrored"),
          place: WritePlace.make({ stream: "Organization/org_mirrored", seq: 1 }),
          at,
          name: "Mirrored Goods",
          founder: dana,
          account: UserId.make("usr_dana")
        })
        yield* mirror.founded(founding)
        yield* mirror.founded(founding)
        const organizations = yield* adapter.findMany({
          model: "organization",
          where: [{ field: "id", value: founding.organizationId }]
        })
        expect(organizations).toEqual([
          expect.objectContaining({
            id: "org_mirrored",
            name: "Mirrored Goods",
            slug: "org_mirrored",
            createdAt: DateTime.toDateUtc(at)
          })
        ])
        const members = yield* adapter.count({
          model: "member",
          where: [{ field: "organizationId", value: founding.organizationId }]
        })
        expect(members).toBe(0)
      })
    )
  }
)
