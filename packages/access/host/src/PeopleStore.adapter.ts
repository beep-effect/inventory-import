/**
 * An organization's people on D1. Sign-in keeps people in the `user` table and memberships in `member` (shared with
 * Better Auth's organization plugin); this adapter only reads and writes `member`, always inside the organization
 * its audit line names. The rule not to break: an organization never ends up without an admin, and the check and
 * the write are one statement, so two admins demoting each other at the same moment cannot both succeed.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"
import type * as Statement from "effect/sql/Statement"

import { D1, NoRows } from "@beep/d1/D1"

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

import { auditLine } from "./internal/auditLine.ts"
import { $AccessHostId } from "./internal/identity.ts"
import { readRefused, writeRefused } from "./internal/storage.ts"

const $I = $AccessHostId.create("PeopleStore")

class Scope extends S.Opaque<Scope, { readonly brand: unique symbol }>()(
  S.Struct({
    org: OrganizationId.pipe(S.annotateKey({ description: "The tenant where the member is looked up" })),
    id: MemberId.pipe(S.annotateKey({ description: "The member to find in the tenant" }))
  }).pipe($I.annoteSchema("Scope", { description: "One member of one organization, by id" }))
) {}
const Ids = S.Array(
  S.Struct({ id: S.String.pipe(S.annotateKey({ description: "The id reported by the write" })) })
).pipe($I.annoteSchema("Ids", { description: "The ids a write returned" }))

/**
 * `PeopleStore` over `member` and `user`, each write one atomic batch with its audit line.
 *
 * @category layers
 */
export const PeopleStoreD1: Layer.Layer<PeopleStore, never, SqlClient.SqlClient | D1> = Layer.effect(
  PeopleStore,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient
    const { batch } = yield* D1

    const select = sql`SELECT m.id AS memberId, COALESCE(u.name, m.name) AS name, u.email AS email, m.role AS role,
        m.createdAt AS joinedAt
      FROM member m LEFT JOIN user u ON u.id = m.userId`
    const findAll = SqlSchema.findAll({
      Request: OrganizationId,
      Result: Person,
      execute: (org) => sql`${select} WHERE m.organizationId = ${org} AND m.removedAt IS NULL ORDER BY name, m.id`
    })
    const findOne = SqlSchema.findOneOption({
      Request: Scope,
      Result: Person,
      execute: ({ org, id }) => sql`${select} WHERE m.organizationId = ${org} AND m.id = ${id} AND m.removedAt IS NULL`
    })
    // Matched whatever its case, through the index on lower(email) (part 5 of the migration). The one place the
    // server opens an email: encoding the request hands the SQL its text, already lower case, as the parameter.
    const findUser = SqlSchema.findOneOption({
      Request: AccountEmail,
      Result: Account,
      execute: (email) => sql`SELECT id AS userId, name FROM user WHERE lower(email) = ${email}`
    })
    const findMembership = SqlSchema.findOneOption({
      Request: S.Struct({
        org: OrganizationId.pipe(S.annotateKey({ description: "The tenant in which to find the membership" })),
        userId: UserId.pipe(S.annotateKey({ description: "The user whose membership is looked up" }))
      }),
      Result: Person,
      execute: ({ org, userId }) =>
        sql`${select} WHERE m.organizationId = ${org} AND m.userId = ${userId} AND m.removedAt IS NULL`
    })

    // True while the organization would still have an admin other than this member.
    const anotherAdmin: {
      (memberId: string): (org: string) => Statement.Fragment
      (org: string, memberId: string): Statement.Fragment
    } = dual(
      2,
      (org: string, memberId: string): Statement.Fragment =>
        sql`EXISTS (SELECT 1 FROM member WHERE organizationId = ${org} AND role = 'admin' AND id != ${memberId}
        AND userId IS NOT NULL)`
    )

    const insertMember = D1.statement({
      Request: S.Struct({
        org: OrganizationId.pipe(S.annotateKey({ description: "The tenant the new member joins" })),
        id: MemberId.pipe(S.annotateKey({ description: "The ID assigned to the new membership" })),
        userId: UserId.pipe(S.annotateKey({ description: "The account linked to the new membership" })),
        name: DisplayName.pipe(S.annotateKey({ description: "The name stored on the new membership" })),
        role: Role.pipe(S.annotateKey({ description: "The role granted when the member joins" })),
        at: Instant.pipe(S.annotateKey({ description: "The time the new membership was created" }))
      }),
      Result: Ids,
      execute: (r) => sql`INSERT INTO member (id, organizationId, userId, name, role, createdAt)
        VALUES (${r.id}, ${r.org}, ${r.userId}, ${r.name}, ${r.role}, ${r.at})
        ON CONFLICT (organizationId, userId) DO NOTHING RETURNING id`
    })
    const addedLine = auditLine({
      sql,
      guard: (r) => sql`EXISTS (SELECT 1 FROM member WHERE organizationId = ${r.org} AND id = ${r.member})`
    })

    // A current member of the organization: a removal that lands first leaves nothing to change or record.
    const current = (r: { readonly org: string; readonly member: string }) =>
      sql`organizationId = ${r.org} AND id = ${r.member} AND removedAt IS NULL`
    // The role may be given unless it takes the last admin's away; the change and its line share it.
    const keepsAnAdmin = (r: { readonly org: string; readonly member: string; readonly role: Role }) =>
      sql`(role != 'admin' OR ${r.role === "admin" ? sql`1 = 1` : anotherAdmin(r.org, r.member)})`

    const roleChange = {
      org: OrganizationId.pipe(S.annotateKey({ description: "The tenant where the role changes" })),
      member: MemberId.pipe(S.annotateKey({ description: "The member whose role changes" })),
      role: Role.pipe(S.annotateKey({ description: "The role granted by this update" }))
    }
    const updateRole = D1.statement({
      Request: S.Struct(roleChange),
      Result: Ids,
      execute: (r) => sql`UPDATE member SET role = ${r.role} WHERE ${current(r)} AND ${keepsAnAdmin(r)} RETURNING id`
    })
    // Sent before the update, so each guard reads the role as stored when the batch lands: the line whose `from` is
    // that role is written, and none when it is already the role asked for. Two requests for the same change record
    // it once, and a change made in between is named by the role it really replaced.
    const roleLines = D1.statement({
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
      execute: (r) => sql`INSERT INTO activity (id, organizationId, actorId, actorName, action, detail, createdAt)
        ${sql.join(
          " UNION ALL ",
          false
        )(
          A.map(
            r.lines,
            ({ from, line }) => sql`SELECT ${line.id}, ${line.organizationId}, ${line.actorId}, ${line.actorName},
              ${line.action}, ${line.detail}, ${line.createdAt}
            WHERE ${from} != ${r.role}
              AND EXISTS (SELECT 1 FROM member WHERE ${current(r)} AND role = ${from} AND ${keepsAnAdmin(r)})`
          )
        )}`
    })

    // A member may be removed while they are not the last admin: the audit line and the removal share it.
    const removable = (r: { readonly org: string; readonly member: string }) =>
      sql`organizationId = ${r.org} AND id = ${r.member} AND removedAt IS NULL
        AND (role != 'admin' OR ${anotherAdmin(r.org, r.member)})`
    const removedLine = auditLine({
      sql,
      guard: (r) => sql`EXISTS (SELECT 1 FROM member WHERE ${removable(r)})`
    })
    const unlinkMember = D1.statement({
      Request: S.Struct({
        org: OrganizationId.pipe(S.annotateKey({ description: "The tenant where the membership ends" })),
        member: MemberId.pipe(S.annotateKey({ description: "The member whose account is unlinked" })),
        at: Instant.pipe(S.annotateKey({ description: "The time the membership ended" }))
      }),
      Result: Ids,
      execute: (r) => sql`UPDATE member SET userId = NULL, removedAt = ${r.at}
        WHERE ${removable(r)}
        RETURNING id`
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
        return AddWrite.cases.alreadyMember.make({ existing })
      }
      const person = yield* find({ organization: org, member: write.member })
      // Removed again between the write and the read: reported as a member who is no longer there.
      return O.match(person, {
        onNone: (): AddWrite => AddWrite.cases.alreadyMember.make({ existing: O.none() }),
        onSome: (added): AddWrite => AddWrite.cases.added.make({ person: added })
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
      if (O.isNone(person)) return RoleWrite.cases.missing.make({})
      return A.isReadonlyArrayEmpty(updated)
        ? RoleWrite.cases.lastAdmin.make({})
        : RoleWrite.cases.changed.make({ person: person.value })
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
      if (A.isReadonlyArrayNonEmpty(unlinked)) return RemoveWrite.cases.removed.make({})
      const still = yield* find({ organization: org, member: write.member })
      return O.isSome(still) ? RemoveWrite.cases.lastAdmin.make({}) : RemoveWrite.cases.missing.make({})
    })
    return PeopleStore.of({ find, list, accountByEmail, add, setRole, remove })
  })
)
