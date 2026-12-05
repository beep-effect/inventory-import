/**
 * An organization's people on D1. Sign-in keeps people in the `user` table and memberships in `member` (shared with
 * Better Auth's organization plugin); this adapter only reads and writes `member`, always inside the organization
 * its audit line names. The rule not to break: an organization never ends up without an admin, and the check and
 * the write are one statement, so two admins demoting each other at the same moment cannot both succeed.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import type { SQL } from "drizzle-orm"
import { and, eq, exists, isNotNull, isNull, ne, or, sql } from "drizzle-orm"
import { QueryBuilder, alias } from "drizzle-orm/sqlite-core"

import { D1, NoRows } from "@beep/d1/D1"
import type { DrizzleReads } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { PeopleStoreShape } from "@inventory/access-domain/People/PeopleStore.port"
import { PeopleStore, SetRoleWrite } from "@inventory/access-domain/People/PeopleStore.port"
import { Account } from "@inventory/access-domain/People/values/Account.value"
import { AddWrite } from "@inventory/access-domain/People/values/AddWrite.value"
import { RemoveWrite } from "@inventory/access-domain/People/values/RemoveWrite.value"
import { RoleWrite } from "@inventory/access-domain/People/values/RoleWrite.value"
import { Activity } from "@inventory/kernel/Activity"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName, Instant } from "@inventory/kernel/Text"

import { activity } from "./Activity.table.ts"
import { member } from "./Member.table.ts"
import { user } from "./User.table.ts"
import { auditLine } from "./internal/auditLine.ts"
import { $I } from "./internal/identity.ts"
import { drizzleReads } from "./internal/reads.ts"
import { readRefused, writeRefused } from "./internal/storage.ts"

class Scope extends S.Opaque<Scope, { readonly brand: unique symbol }>()(
  S.Struct({
    org: OrganizationId.pipe(S.annotateKey({ description: "The tenant where the member is looked up" })),
    id: MemberId.pipe(S.annotateKey({ description: "The member to find in the tenant" }))
  }).pipe($I.annotate("Scope", { description: "One member of one organization, by id" }))
) {}
const Ids = S.Array(
  S.Struct({ id: S.String.pipe(S.annotateKey({ description: "The id reported by the write" })) })
).pipe($I.annotate("Ids", { description: "The ids a write returned" }))

/** Another admin of the organization, in the subquery that looks for one. */
const admin = alias(member, "admin")

/** One member of one organization, as a write's guard names it. */
interface Scoped {
  readonly org: string
  readonly member: string
}

/** True while the organization would still have an admin other than this member. */
const anotherAdmin = ({ org, member: memberId }: Scoped): SQL =>
  exists(
    new QueryBuilder()
      .select({ one: sql`1` })
      .from(admin)
      .where(
        and(eq(admin.organizationId, org), eq(admin.role, "admin"), ne(admin.id, memberId), isNotNull(admin.userId))
      )
  )

/** A current member of the organization: a removal that lands first leaves nothing to change or record. */
const current = ({ org, member: memberId }: Scoped): SQL | undefined =>
  and(eq(member.organizationId, org), eq(member.id, memberId), isNull(member.removedAt))

/** The role may be given unless it takes the last admin's away; the change and its line share it. */
const keepsAnAdmin = (r: Scoped & { readonly role: string }): SQL | undefined =>
  r.role === "admin" ? undefined : or(ne(member.role, "admin"), anotherAdmin(r))

/** A member may be removed while they are not the last admin: the audit line and the removal share it. */
const removable = (r: Scoped): SQL | undefined => and(current(r), or(ne(member.role, "admin"), anotherAdmin(r)))

/**
 * `PeopleStore` over `member` and `user`, read through Drizzle; each write is built with Drizzle and sent as one
 * atomic batch with its audit line.
 *
 * @category layers
 */
export const PeopleStoreD1: Layer.Layer<PeopleStore, never, D1 | D1Client.D1Client> = Layer.effect(
  PeopleStore,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const { batch } = yield* D1

    const people = (db: DrizzleReads) =>
      db
        .select({
          memberId: member.id,
          name: sql<string>`coalesce(${user.name}, ${member.name})`,
          email: user.email,
          role: member.role,
          joinedAt: member.createdAt
        })
        .from(member)
        .leftJoin(user, eq(user.id, member.userId))
    const findAll = SqlSchema.findAll({
      Request: OrganizationId,
      Result: Person,
      execute: (org) =>
        query((db) =>
          people(db)
            .where(and(eq(member.organizationId, org), isNull(member.removedAt)))
            .orderBy(sql`coalesce(${user.name}, ${member.name})`, member.id)
        )
    })
    const findOne = SqlSchema.findOneOption({
      Request: Scope,
      Result: Person,
      execute: ({ org, id }) =>
        query((db) =>
          people(db).where(and(eq(member.organizationId, org), eq(member.id, id), isNull(member.removedAt)))
        )
    })
    // Matched whatever its case, through the index on lower(email) (part 5 of the migration).
    const findUser = SqlSchema.findOneOption({
      Request: AccountEmail,
      Result: Account,
      execute: (email) =>
        query((db) =>
          db
            .select({ userId: user.id, name: user.name })
            .from(user)
            .where(eq(sql`lower(${user.email})`, email))
        )
    })
    const findMembership = SqlSchema.findOneOption({
      Request: S.Struct({
        org: OrganizationId.pipe(S.annotateKey({ description: "The tenant in which to find the membership" })),
        userId: UserId.pipe(S.annotateKey({ description: "The user whose membership is looked up" }))
      }),
      Result: Person,
      execute: ({ org, userId }) =>
        query((db) =>
          people(db).where(and(eq(member.organizationId, org), eq(member.userId, userId), isNull(member.removedAt)))
        )
    })

    const insertMember = yield* Drizzle.statement({
      Request: S.Struct({
        org: OrganizationId.pipe(S.annotateKey({ description: "The tenant the new member joins" })),
        id: MemberId.pipe(S.annotateKey({ description: "The ID assigned to the new membership" })),
        userId: UserId.pipe(S.annotateKey({ description: "The account linked to the new membership" })),
        name: DisplayName.pipe(S.annotateKey({ description: "The name stored on the new membership" })),
        role: Role.pipe(S.annotateKey({ description: "The role granted when the member joins" })),
        at: Instant.pipe(S.annotateKey({ description: "The time the new membership was created" }))
      }),
      Result: Ids,
      build: ({ request: r, db }) =>
        db
          .insert(member)
          .values({ id: r.id, organizationId: r.org, userId: r.userId, name: r.name, role: r.role, createdAt: r.at })
          .onConflictDoNothing({ target: [member.organizationId, member.userId] })
          .returning({ id: member.id })
    })
    const addedLine = yield* auditLine({ tag: "PersonAdded" })

    const roleChange = {
      org: OrganizationId.pipe(S.annotateKey({ description: "The tenant where the role changes" })),
      member: MemberId.pipe(S.annotateKey({ description: "The member whose role changes" })),
      role: Role.pipe(S.annotateKey({ description: "The role granted by this update" }))
    }
    const updateRole = yield* Drizzle.statement({
      Request: S.Struct(roleChange),
      Result: Ids,
      build: ({ request: r, db }) =>
        db
          .update(member)
          .set({ role: r.role })
          .where(and(current(r), keepsAnAdmin(r)))
          .returning({ id: member.id })
    })
    // Sent before the update, so each guard reads the role as stored when the batch lands: the line whose `from` is
    // that role is written, and none when it is already the role asked for. Two requests for the same change record
    // it once, and a change made in between is named by the role it really replaced.
    const roleLines = yield* Drizzle.statement({
      Request: S.Struct({
        ...roleChange,
        lines: S.NonEmptyArray(
          S.Struct({
            from: Role.pipe(S.annotateKey({ description: "The stored role this line is written for" })),
            line: Activity.annotateKey({ description: "The line naming the change from that role" })
          })
        ).pipe(S.annotateKey({ description: "One line for each role the member may hold as the batch lands" }))
      }),
      Result: NoRows,
      build: ({ request: r, db }) => {
        const [first, ...rest] = A.map(r.lines, ({ from, line }) =>
          db
            .select({
              id: sql<string>`${line.id}`.as("id"),
              organizationId: sql<string>`${line.organizationId}`.as("organizationId"),
              actorId: sql<string>`${line.actorId}`.as("actorId"),
              actorName: sql<string>`${line.actorName}`.as("actorName"),
              action: sql<string>`'RoleChanged'`.as("action"),
              detail: sql<string>`''`.as("detail"),
              operator: sql<string | null>`${line.operator}`.as("operator"),
              createdAt: sql<string>`${line.createdAt}`.as("createdAt"),
              fact: sql<string>`json_object('_tag', 'RoleChanged', 'name', ${member.name}, 'from', ${member.role}, 'to', ${r.role})`.as(
                "fact"
              )
            })
            .from(member)
            .where(and(current(r), eq(member.role, from), sql`${from} != ${r.role}`, keepsAnAdmin(r)))
            .$dynamic()
        )
        return db.insert(activity).select(A.reduce(rest, first, (all, next) => all.unionAll(next).$dynamic()))
      }
    })

    // The audit line first, under the same condition as the removal, so it is written only if the removal is.
    const removedLine = yield* auditLine({ tag: "PersonRemoved", guard: removable })
    const unlinkMember = yield* Drizzle.statement({
      Request: S.Struct({
        org: OrganizationId.pipe(S.annotateKey({ description: "The tenant where the membership ends" })),
        member: MemberId.pipe(S.annotateKey({ description: "The member whose account is unlinked" })),
        at: Instant.pipe(S.annotateKey({ description: "The time the membership ended" }))
      }),
      Result: Ids,
      build: ({ request: r, db }) =>
        db.update(member).set({ userId: null, removedAt: r.at }).where(removable(r)).returning({ id: member.id })
    })

    const find: PeopleStoreShape["find"] = Effect.fn("People.one")(function* (scope: {
      readonly organization: OrganizationId
      readonly member: MemberId
    }): Effect.fn.Return<O.Option<Person>, StorageUnavailable> {
      // Made from ids already read, checked again, so nothing is refused here.
      return yield* findOne(Scope.make({ org: scope.organization, id: scope.member })).pipe(readRefused("People.one"))
    })

    const list: PeopleStoreShape["list"] = Effect.fn("People.list")(function* (
      organization: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<Person>, StorageUnavailable> {
      return yield* findAll(organization).pipe(readRefused("People.list"))
    })
    const accountByEmail: PeopleStoreShape["accountByEmail"] = Effect.fn("People.accountByEmail")(function* (
      email: AccountEmail
    ): Effect.fn.Return<O.Option<Account>, StorageUnavailable> {
      return yield* findUser(email).pipe(readRefused("People.accountByEmail"))
    })
    const add: PeopleStoreShape["add"] = Effect.fn("People.add")(function* (write): Effect.fn.Return<
      AddWrite,
      StorageUnavailable
    > {
      const org = write.audit.organizationId
      const [inserted] = yield* batch([
        insertMember({
          org,
          id: write.member,
          userId: write.account.userId,
          name: write.account.name,
          role: write.role,
          at: write.audit.createdAt
        }),
        addedLine({ line: write.audit, member: write.member })
      ]).pipe(writeRefused("People.add"))
      if (A.isReadonlyArrayEmpty(inserted)) {
        const existing = yield* findMembership({ org, userId: write.account.userId }).pipe(
          readRefused("People.membership")
        )
        return AddWrite.cases.AlreadyMember.make({ existing })
      }
      const person = yield* find({ organization: org, member: write.member })
      // Removed again between the write and the read: reported as a member who is no longer there.
      return O.match(person, {
        onNone: (): AddWrite => AddWrite.cases.AlreadyMember.make({ existing: O.none() }),
        onSome: (added): AddWrite => AddWrite.cases.Added.make({ person: added })
      })
    })
    const setRole: PeopleStoreShape["setRole"] = Effect.fn("People.setRole")(function* (write): Effect.fn.Return<
      RoleWrite,
      StorageUnavailable
    > {
      const org = SetRoleWrite.organizationOf(write)
      const change = { org, member: write.member, role: write.role }
      const [, updated] = yield* batch([
        roleLines({ ...change, lines: A.map(write.lines, ({ from, audit }) => ({ from, line: audit })) }),
        updateRole(change)
      ]).pipe(writeRefused("People.setRole"))
      const person = yield* find({ organization: org, member: write.member })
      if (O.isNone(person)) return RoleWrite.cases.Missing.make({})
      return A.isReadonlyArrayEmpty(updated)
        ? RoleWrite.cases.LastAdmin.make({})
        : RoleWrite.cases.Changed.make({ person: person.value })
    })
    const remove: PeopleStoreShape["remove"] = Effect.fn("People.remove")(function* (write): Effect.fn.Return<
      RemoveWrite,
      StorageUnavailable
    > {
      const org = write.audit.organizationId
      const [, unlinked] = yield* batch([
        // The audit line first, under the same condition as the removal, so it is written only if the removal is.
        removedLine({ line: write.audit, member: write.member }),
        // The row stays: the audit trail and the imports this person made point at it. Unlinking the account
        // ends their access at once; the stamp keeps them out of every list.
        unlinkMember({ org, member: write.member, at: write.audit.createdAt })
      ]).pipe(writeRefused("People.remove"))
      if (A.isReadonlyArrayNonEmpty(unlinked)) return RemoveWrite.cases.Removed.make({})
      const still = yield* find({ organization: org, member: write.member })
      return O.isSome(still) ? RemoveWrite.cases.LastAdmin.make({}) : RemoveWrite.cases.Missing.make({})
    })
    return PeopleStore.of({ find, list, accountByEmail, add, setRole, remove })
  })
).pipe(Layer.provide(Drizzle.layer))
