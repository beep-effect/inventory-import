/**
 * Writes what one event of an organization says of its people in one atomic D1 batch: the organization's row and its
 * first admin's member row on the founding, a member's row and its "Added a person" line on a join, the row's role and
 * its "Changed a role" line, the row's unlinking and its "Removed a person" line. Every statement is conditional on the
 * event's marker in {@link accessProjectionMarker}, which the batch inserts last, so an event handed twice writes once.
 * On a PostgreSQL auth stage the founding ensures the organization row there before applying the D1 batch. The marker
 * is read first, so an event already written reads and writes nothing more. The rows and names a batch needs are read
 * before it: a member's name is copied into their row when they join and never refreshed, and a line names the people
 * as they are called when it is written. A founding is also reported to {@link OrganizationMirror}.
 *
 * **Details**
 *
 * decision: 2026-12-15-member-rows-writes-the-member-its-line-and-the-anchor
 *
 * decision: 2026-12-16-member-rows-reads-the-organizations-events
 *
 * decision: 2026-12-16-a-change-for-a-member-whose-row-is-gone-stops-that-organizations-rows
 *
 * decision: 2026-12-16-a-stored-member-row-is-adopted-with-no-new-line
 *
 * decision: 2026-12-16-an-add-adopts-a-stored-row-only-when-unlinked-or-the-same-account
 *
 * decision: 2026-12-16-founding-writes-no-activity-line
 *
 * decision: 2026-12-16-a-members-name-is-copied-at-join
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { SQL } from "drizzle-orm"
import { and, eq, isNull, sql } from "drizzle-orm"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import type { Pending } from "@beep/d1/D1"
import { D1, NoRows } from "@beep/d1/D1"
import { D1Instant } from "@beep/d1/D1Instant"
import type { DrizzleBuilders } from "@beep/d1/Drizzle"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"
import { markerKey, markerOf, unmarked } from "@beep/d1/ProjectionMarker"

import type { MemberRowStoreShape } from "@inventory/access-domain/People/MemberRowStore.port"
import { MemberRowStore, adoptable } from "@inventory/access-domain/People/MemberRowStore.port"
import { OrganizationMirror } from "@inventory/access-domain/People/OrganizationMirror.port"
import { MemberRowWrite, lineIdOf } from "@inventory/access-domain/People/values/MemberRowWrite.value"
import { MemberRowsMark } from "@inventory/access-domain/People/values/MemberRowsMark.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { ActivityId, MemberId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import type { DisplayName } from "@inventory/kernel/Text"

import { accessProjectionMarker } from "./AccessProjectionMarker.table.ts"
import { activity } from "./Activity.table.ts"
import { member } from "./Member.table.ts"
import { organization } from "./Organization.table.ts"
import type { StoredMember } from "./internal/authRead.ts"
import { AuthModels, findAuthRow, resolveMemberName } from "./internal/authRead.ts"
import { memberRowsProjection as projection } from "./internal/markerChecks.ts"
import { readRefused, writeRefused } from "./internal/storage.ts"

/** The row of `memberId` in the organization of `at`. */
const rowOf = ({ at, memberId }: { readonly at: MemberRowsMark.Encoded; readonly memberId: string }): SQL | undefined =>
  and(eq(member.organizationId, at.organizationId), eq(member.id, memberId))

/** Not written yet: no marker of `MemberRows` for the event. Every statement but the marker's is under it. */
const fresh = ({ db, at }: { readonly db: DrizzleBuilders; readonly at: MemberRowsMark.Encoded }): SQL =>
  unmarked({ db, table: accessProjectionMarker, projection, at })

/** The id of the line a write adds, or a defect: a line is never written without one. */
const lineOf = (write: MemberRowWrite): Effect.Effect<ActivityId> =>
  O.match(lineIdOf(write), {
    onNone: () => Effect.die(Invariant.make({ message: "MemberRowStore.write: no digest to make a line's id" })),
    onSome: Effect.succeed
  })

/**
 * {@link MemberRowStore} over the D1 binding, the people's names read through Better Auth's adapter.
 *
 * **Details**
 *
 * The event's marker is read first: an event already written ends there. Otherwise one batch per event, its statements
 * in order and its marker last:
 *
 * - A founding inserts the organization's row (an organization already stored is left as it is, its name included),
 *   adopts the first admin's row if one is stored under the founder's id, else inserts it with the account's name, and
 *   writes no line.
 * - A join of a member with no row stored under that id inserts the row with the account's name and writes its "Added
 *   a person" line; a row already stored is adopted (its account, its role, and not removed, taken from the event) and
 *   gets no line.
 * - A row is adopted, by a founding or a join, only when it links no account or the account the event adds, and was
 *   never removed: a removed member's id is never used again.
 * - A change of role writes its "Changed a role" line, naming the member as they are called now and the roles the
 *   event names, and sets the row's role.
 * - A removal writes its "Removed a person" line, naming the row's own name, then unlinks the row's account and dates
 *   its removal; a row already unlinked keeps its first date. The row is never deleted.
 *
 * **Gotchas**
 *
 * A member with no row, for a change of role or a removal, an admin who acted with no row, a stored row that was
 * removed or is linked to another account than the one a founding or a join adds, and an account that cannot be read
 * for a founding or a join die before any statement runs. A batch D1 refuses (a member id another organization holds,
 * an account another row of the organization holds, a row stored between the read and the batch) writes nothing and
 * fails. Either way the event is handed again, and the organization's rows stop there until the cause is repaired:
 * nothing is skipped.
 *
 * {@link adoptable} selects the row on the read, not in the batch. A row another writer links to an account, or
 * restores, between that read and the batch is adopted all the same, and its account overwritten: Better Auth's member
 * routes and the directory's handoff (`relinkRemoved`) still write member rows until the hosted slices close them.
 *
 * @category layers
 */
export const MemberRowStoreD1: Layer.Layer<
  MemberRowStore,
  never,
  BetterAuth | D1 | D1Client.D1Client | OrganizationMirror
> = Layer.effect(
  MemberRowStore,
  Effect.gen(function* () {
    const { adapter } = yield* BetterAuth
    const { batch } = yield* D1
    const mirror = yield* OrganizationMirror
    const query = yield* drizzleReads

    // The organization's row; one already there keeps what it holds.
    const anchor = yield* Drizzle.statement({
      Request: S.Struct({ at: MemberRowsMark, name: S.String, createdAt: D1Instant }),
      Result: NoRows,
      build: ({ request: { at, name, createdAt }, db }) =>
        db
          .insert(organization)
          .select(
            db
              .select({
                id: sql<string>`${at.organizationId}`.as("id"),
                name: sql<string>`${name}`.as("name"),
                slug: sql<string>`${at.organizationId}`.as("slug"),
                createdAt: sql<string>`${createdAt}`.as("createdAt")
              })
              .from(sql`(SELECT 1)`)
              .where(fresh({ db, at }))
          )
          .onConflictDoNothing({ target: organization.id })
    })
    // A row already stored under the member's id is adopted: linked to the account, at the role, not removed.
    const adopt = yield* Drizzle.statement({
      Request: S.Struct({ at: MemberRowsMark, memberId: MemberId, account: UserId, role: Role }),
      Result: NoRows,
      build: ({ request: { at, memberId, account, role }, db }) =>
        db
          .update(member)
          .set({ userId: account, role, removedAt: null })
          .where(and(rowOf({ at, memberId }), fresh({ db, at })))
    })
    // A member's row, when none was stored under the id as the write was read. A member id another organization
    // holds, or a row stored since the read, is refused by the key, and the batch with it.
    const insertMember = yield* Drizzle.statement({
      Request: S.Struct({
        at: MemberRowsMark,
        memberId: MemberId,
        account: UserId,
        name: S.String,
        role: Role,
        createdAt: D1Instant
      }),
      Result: NoRows,
      build: ({ request: { at, memberId, account, name, role, createdAt }, db }) =>
        db.insert(member).select(
          db
            .select({
              id: sql<string>`${memberId}`.as("id"),
              organizationId: sql<string>`${at.organizationId}`.as("organizationId"),
              userId: sql<string>`${account}`.as("userId"),
              name: sql<string>`${name}`.as("name"),
              role: sql<string>`${role}`.as("role"),
              createdAt: sql<string>`${createdAt}`.as("createdAt")
            })
            .from(sql`(SELECT 1)`)
            .where(fresh({ db, at }))
        )
    })
    // A people line, its fact encoded from what the write read; its action is the fact's own tag.
    const line = yield* Drizzle.statement({
      Request: S.Struct({
        at: MemberRowsMark,
        id: ActivityId,
        actorId: MemberId,
        actorName: S.String,
        fact: ActivityFact.FromJson,
        createdAt: D1Instant
      }),
      Result: NoRows,
      build: ({ request: { at, id, actorId, actorName, fact, createdAt }, db }) =>
        db
          .insert(activity)
          .select(
            db
              .select({
                id: sql<string>`${id}`.as("id"),
                organizationId: sql<string>`${at.organizationId}`.as("organizationId"),
                actorId: sql<string>`${actorId}`.as("actorId"),
                actorName: sql<string>`${actorName}`.as("actorName"),
                action: sql<string>`json_extract(${fact}, '$._tag')`.as("action"),
                detail: sql<string>`''`.as("detail"),
                createdAt: sql<string>`${createdAt}`.as("createdAt"),
                fact: sql<string>`${fact}`.as("fact")
              })
              .from(sql`(SELECT 1)`)
              .where(fresh({ db, at }))
          )
          .onConflictDoNothing({ target: [activity.organizationId, activity.id] })
    })
    const setRole = yield* Drizzle.statement({
      Request: S.Struct({ at: MemberRowsMark, memberId: MemberId, to: Role }),
      Result: NoRows,
      build: ({ request: { at, memberId, to }, db }) =>
        db
          .update(member)
          .set({ role: to })
          .where(and(rowOf({ at, memberId }), fresh({ db, at })))
    })
    // The row is kept, unlinked and dated: activity and imports refer to its id. A row already unlinked keeps its date.
    const unlink = yield* Drizzle.statement({
      Request: S.Struct({ at: MemberRowsMark, memberId: MemberId, removedAt: D1Instant }),
      Result: NoRows,
      build: ({ request: { at, memberId, removedAt }, db }) =>
        db
          .update(member)
          .set({ userId: null, removedAt })
          .where(and(rowOf({ at, memberId }), isNull(member.removedAt), fresh({ db, at })))
    })
    const mark = yield* Drizzle.statement({
      Request: MemberRowsMark,
      Result: NoRows,
      build: ({ request: at, db }) =>
        db
          .insert(accessProjectionMarker)
          .values({ organizationId: at.organizationId, projection, stream: at.place.stream, seq: at.place.seq })
          .onConflictDoNothing({ target: markerKey(accessProjectionMarker) })
    })

    // Whether the event's marker is stored: an event already written reads nothing more.
    const written = (at: MemberRowsMark) =>
      query((db) =>
        db
          .select({ one: sql<number>`1`.as("one") })
          .from(accessProjectionMarker)
          .where(markerOf({ table: accessProjectionMarker, projection, at }))
      ).pipe(Effect.map(A.isReadonlyArrayNonEmpty))
    // The stored row of a member in an organization, read as Better Auth's adapter reads it.
    const storedMember = ({ at, memberId }: { readonly at: MemberRowsMark; readonly memberId: MemberId }) =>
      findAuthRow({
        adapter,
        spec: AuthModels.member,
        where: [
          { field: "organizationId", value: at.organizationId },
          { field: "id", value: memberId }
        ]
      })
    const accountOf = (userId: UserId) =>
      findAuthRow({ adapter, spec: AuthModels.user, where: [{ field: "id", value: userId }] })
    // A row the write relies on, or a defect: the write is handed again until the row is repaired.
    const needed = Effect.fnUntraced(function* ({
      at,
      memberId,
      why
    }: {
      readonly at: MemberRowsMark
      readonly memberId: MemberId
      readonly why: string
    }): Effect.fn.Return<StoredMember, BetterAuthError | S.SchemaError> {
      const found = yield* storedMember({ at, memberId })
      if (O.isNone(found)) return yield* Effect.die(Invariant.make({ message: `MemberRowStore.write: ${why}` }))
      return found.value
    })
    // A member's name now: their account's name while linked, else the name stored on their row.
    const nameNow = Effect.fnUntraced(function* (
      row: StoredMember
    ): Effect.fn.Return<DisplayName, BetterAuthError | S.SchemaError> {
      const user = O.isSome(row.userId) ? yield* accountOf(row.userId.value) : O.none()
      return yield* resolveMemberName({ member: row, user })
    })
    // An account's name, which the row of a founder or a member who joins is written with.
    const accountName = Effect.fnUntraced(function* (
      userId: UserId
    ): Effect.fn.Return<DisplayName, BetterAuthError | S.SchemaError> {
      const found = yield* accountOf(userId)
      if (O.isNone(found)) {
        return yield* Effect.die(Invariant.make({ message: "MemberRowStore.write: the account joined is not stored" }))
      }
      return found.value.name
    })
    // The row of a member who joins or founds: the stored one adopted when it links no account or the same one and was
    // never removed, else a new one with the account's name. A stored row linked to another account, or removed, stops
    // the write: it is never relinked, and a removed member's id is never used again.
    const joinedRow = Effect.fnUntraced(function* (joined: {
      readonly at: MemberRowsMark
      readonly memberId: MemberId
      readonly account: UserId
      readonly role: Role
      readonly createdAt: DateTime.Utc
    }): Effect.fn.Return<
      { readonly statement: Pending<NoRows>; readonly adopted: boolean },
      BetterAuthError | S.SchemaError
    > {
      const stored = yield* storedMember(joined)
      if (O.isSome(stored)) {
        yield* adoptable({
          linked: stored.value.userId,
          removed: O.isSome(stored.value.removedAt),
          account: joined.account
        })
        return { statement: adopt(joined), adopted: true }
      }
      const name = yield* accountName(joined.account)
      return { statement: insertMember({ ...joined, name }), adopted: false }
    })

    const statementsOf = Effect.fnUntraced(function* (
      write: MemberRowWrite
    ): Effect.fn.Return<ReadonlyArray<Pending<NoRows>>, BetterAuthError | S.SchemaError> {
      const at = MemberRowsMark.make({ organizationId: write.organizationId, place: write.place })
      if (MemberRowWrite.guards.Founded(write)) {
        const founder = yield* joinedRow({
          at,
          memberId: write.founder,
          account: write.account,
          role: "admin",
          createdAt: write.at
        })
        return [anchor({ at, name: write.name, createdAt: write.at }), founder.statement, mark(at)]
      }
      // Every other write names the admin who acted, whose row must be there, as the twin asks too.
      const by = write.by
      const actor = yield* needed({ at, memberId: by, why: "the admin who acted has no row" })
      const actorName = yield* nameNow(actor)
      const id = yield* lineOf(write)
      const lineFor = (fact: ActivityFact) => line({ at, id, actorId: by, actorName, fact, createdAt: write.at })
      if (MemberRowWrite.guards.Joined(write)) {
        const joined = yield* joinedRow({
          at,
          memberId: write.memberId,
          account: write.account,
          role: write.role,
          createdAt: write.at
        })
        if (joined.adopted) return [joined.statement, mark(at)]
        const name = yield* accountName(write.account)
        return [joined.statement, lineFor(ActivityFact.cases.PersonAdded.make({ name, role: write.role })), mark(at)]
      }
      if (MemberRowWrite.guards.RoleChanged(write)) {
        const subject = yield* needed({
          at,
          memberId: write.memberId,
          why: "a change of role for a member with no row"
        })
        const name = yield* nameNow(subject)
        return [
          lineFor(ActivityFact.cases.RoleChanged.make({ name, from: write.from, to: write.to })),
          setRole({ at, memberId: write.memberId, to: write.to }),
          mark(at)
        ]
      }
      const subject = yield* needed({ at, memberId: write.memberId, why: "a removal of a member with no row" })
      // The name copied at join: a removed person's row links no account.
      const name = yield* resolveMemberName({ member: subject, user: O.none() })
      return [
        lineFor(ActivityFact.cases.PersonRemoved.make({ name, role: write.role })),
        unlink({ at, memberId: write.memberId, removedAt: write.at }),
        mark(at)
      ]
    })

    const write: MemberRowStoreShape["write"] = Effect.fn("MemberRowStore.write")(function* (
      self: MemberRowWrite
    ): Effect.fn.Return<void, StorageUnavailable> {
      const at = MemberRowsMark.make({ organizationId: self.organizationId, place: self.place })
      const done = yield* written(at).pipe(readRefused("MemberRowStore.write"))
      if (done) return
      const statements = yield* statementsOf(self).pipe(readRefused("MemberRowStore.write"))
      if (MemberRowWrite.guards.Founded(self)) yield* mirror.founded(self)
      yield* batch(statements).pipe(writeRefused("MemberRowStore.write"))
    })

    return MemberRowStore.of({ write })
  })
).pipe(Layer.provide(Drizzle.layer))
