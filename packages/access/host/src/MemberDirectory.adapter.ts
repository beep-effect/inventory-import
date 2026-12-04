/**
 * People and their organizations on D1, for the identity seam: the one adapter whose reads are not scoped to an
 * organization, because it is what finds the organization.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, eq, inArray, isNull, sql } from "drizzle-orm"

import type { DrizzleReads } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { Membership } from "@inventory/access-contract/Session/values/Membership.value"
import { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { MemberDirectoryShape } from "@inventory/access-domain/Session/MemberDirectory.port"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import type { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { member } from "./Member.table.ts"
import { organization } from "./Organization.table.ts"
import { user } from "./User.table.ts"
import { $I } from "./internal/identity.ts"
import { drizzleReads } from "./internal/reads.ts"
import { readRefused } from "./internal/storage.ts"

/** One membership row of a test account, as the database holds it. */
class AccountRow extends S.Opaque<AccountRow, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: UserId.pipe(S.annotateKey({ description: "The signed-in user's id" })),
    email: AccountEmail.pipe(S.annotateKey({ description: "The account's sign-in email" })),
    name: DisplayName.pipe(S.annotateKey({ description: "The account holder's display name" })),
    organizationName: DisplayName.pipe(S.annotateKey({ description: "The organization where the user is a member" })),
    role: Role.pipe(S.annotateKey({ description: "The user's role in this organization" }))
  }).pipe(
    $I.annotate("AccountRow", {
      description: "A test account's membership, read from user, member and organization"
    })
  )
) {}

/** A user and, when they chose one, the organization they act in. */
class Chosen extends S.Opaque<Chosen, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: UserId.pipe(S.annotateKey({ description: "The user whose membership is looked up" })),
    organizationId: OrganizationId.pipe(
      S.annotateKey({ description: "The active organization, or null for the earliest membership" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("Chosen", { description: "A user and the organization they chose to act in" }))
) {}

/** A member and the organization they are asked about. */
class MemberIn extends S.Opaque<MemberIn, { readonly brand: unique symbol }>()(
  S.Struct({
    id: MemberId.pipe(S.annotateKey({ description: "The member whose access is being checked" })),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the read is scoped to" }))
  }).pipe($I.annotate("MemberIn", { description: "The membership a guarded read checks for continued access" }))
) {}

/**
 * `MemberDirectory` over `member`, `organization` and `user`, read through Drizzle.
 *
 * @category layers
 */
export const MemberDirectoryD1: Layer.Layer<MemberDirectory, never, D1Client.D1Client> = Layer.effect(
  MemberDirectory,
  Effect.gen(function* () {
    const query = yield* drizzleReads

    // The user's current name wins; `member.name` is the fallback for a member with no account.
    const name = sql<string>`coalesce(${user.name}, ${member.name})`
    const members = (db: DrizzleReads) =>
      db
        .select({
          id: member.id,
          name,
          role: member.role,
          organizationId: member.organizationId,
          organizationName: organization.name
        })
        .from(member)
        .innerJoin(organization, eq(organization.id, member.organizationId))
        .leftJoin(user, eq(user.id, member.userId))

    const findOne = SqlSchema.findOneOption({
      Request: MemberId,
      Result: Member,
      execute: (id) => query((db) => members(db).where(eq(member.id, id)))
    })

    const findMembership = SqlSchema.findOneOption({
      Request: Chosen,
      Result: Member,
      execute: ({ organizationId, userId }) =>
        query((db) =>
          members(db)
            .where(
              and(
                eq(member.userId, userId),
                eq(member.organizationId, sql`coalesce(${organizationId}, ${member.organizationId})`)
              )
            )
            .orderBy(member.createdAt, member.id)
            .limit(1)
        )
    })

    // A removed member keeps their row, with `removedAt` set and no account: they are not in it any more.
    const findStillIn = SqlSchema.findOneOption({
      Request: MemberIn,
      Result: Member,
      execute: ({ id, organizationId }) =>
        query((db) =>
          members(db).where(and(eq(member.id, id), eq(member.organizationId, organizationId), isNull(member.removedAt)))
        )
    })

    const findInOrganization = SqlSchema.findAll({
      Request: OrganizationId,
      Result: Member,
      execute: (organizationId) =>
        query((db) => members(db).where(eq(member.organizationId, organizationId)).orderBy(name))
    })

    const findOrganizations = SqlSchema.findAll({
      Request: UserId,
      Result: OrganizationChoice,
      execute: (userId) =>
        query((db) =>
          db
            .select({ id: organization.id, name: organization.name, memberId: member.id })
            .from(member)
            .innerJoin(organization, eq(organization.id, member.organizationId))
            .where(eq(member.userId, userId))
            .orderBy(member.createdAt, member.id)
        )
    })

    const findAccounts = SqlSchema.findAll({
      Request: S.Array(UserId),
      Result: AccountRow,
      execute: (userIds) =>
        query((db) =>
          db
            .select({
              userId: user.id,
              email: user.email,
              name: user.name,
              organizationName: organization.name,
              role: member.role
            })
            .from(user)
            .innerJoin(member, eq(member.userId, user.id))
            .innerJoin(organization, eq(organization.id, member.organizationId))
            .where(inArray(user.id, userIds))
            .orderBy(member.createdAt, member.id)
        )
    })

    const byId: MemberDirectoryShape["byId"] = Effect.fn("Members.findById")(function* (
      id: MemberId
    ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
      return yield* findOne(id).pipe(readRefused("Members.findById"))
    })
    const stillIn: MemberDirectoryShape["stillIn"] = Effect.fn("Members.stillIn")(function* (
      member: Pick<Member, "id" | "organizationId">
    ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
      // Made from a member's own ids, checked again, so nothing is refused here.
      return yield* findStillIn(MemberIn.make({ id: member.id, organizationId: member.organizationId })).pipe(
        readRefused("Members.stillIn")
      )
    })
    const actorFor: MemberDirectoryShape["actorFor"] = Effect.fn("Members.findByUser")(function* (
      user: SignedInUser
    ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
      return yield* findMembership(Chosen.make({ userId: user.userId, organizationId: user.active })).pipe(
        readRefused("Members.findByUser")
      )
    })
    const inOrganization: MemberDirectoryShape["inOrganization"] = Effect.fn("Members.inOrganization")(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<Member>, StorageUnavailable> {
      return yield* findInOrganization(organizationId).pipe(readRefused("Members.inOrganization"))
    })
    const organizationsOf: MemberDirectoryShape["organizationsOf"] = Effect.fn("Members.organizationsOf")(function* (
      userId: UserId
    ): Effect.fn.Return<ReadonlyArray<OrganizationChoice>, StorageUnavailable> {
      return yield* findOrganizations(userId).pipe(readRefused("Members.organizationsOf"))
    })
    const testAccounts: MemberDirectoryShape["testAccounts"] = Effect.fn("Members.testAccounts")(function* (
      userIds: ReadonlyArray<UserId>
    ): Effect.fn.Return<ReadonlyArray<TestAccount>, StorageUnavailable> {
      if (!A.isReadonlyArrayNonEmpty(userIds)) return []
      const rows = yield* findAccounts(userIds).pipe(readRefused("Members.testAccounts"))
      const byUserId = A.groupBy(rows, (row) => row.userId)
      // In the order asked for, each with its memberships, earliest first.
      return A.filterMap(
        userIds,
        Filter.fromPredicateOption((userId) =>
          O.map(R.get(byUserId, userId), (mine) => {
            const first = A.headNonEmpty(mine)
            return TestAccount.make({
              email: first.email,
              name: first.name,
              memberships: A.map(mine, (row) =>
                Membership.make({ organizationName: row.organizationName, role: row.role })
              )
            })
          })
        )
      )
    })
    return MemberDirectory.of({ byId, stillIn, actorFor, inOrganization, organizationsOf, testAccounts })
  })
).pipe(Layer.provide(Drizzle.layer))
