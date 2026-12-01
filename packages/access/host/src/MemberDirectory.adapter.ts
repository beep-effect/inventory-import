/**
 * People and their organizations on D1, for the identity seam: the one adapter whose reads are not scoped to an
 * organization, because it is what finds the organization.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SqlClient from "effect/sql/SqlClient"
import * as SqlSchema from "effect/sql/SqlSchema"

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

import { $AccessHostId } from "./internal/identity.ts"
import { readRefused } from "./internal/storage.ts"

const $I = $AccessHostId.create("MemberDirectory")

/** One membership row of a test account, as the database holds it. */
class AccountRow extends S.Opaque<AccountRow, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: UserId.pipe(S.annotateKey({ description: "The signed-in user's id" })),
    email: AccountEmail.pipe(S.annotateKey({ description: "The account's sign-in email" })),
    name: DisplayName.pipe(S.annotateKey({ description: "The account holder's display name" })),
    organizationName: DisplayName.pipe(S.annotateKey({ description: "The organization where the user is a member" })),
    role: Role.pipe(S.annotateKey({ description: "The user's role in this organization" }))
  }).pipe(
    $I.annoteSchema("AccountRow", {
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
  }).pipe($I.annoteSchema("Chosen", { description: "A user and the organization they chose to act in" }))
) {}

/** A member and the organization they are asked about. */
class MemberIn extends S.Opaque<MemberIn, { readonly brand: unique symbol }>()(
  S.Struct({
    id: MemberId.pipe(S.annotateKey({ description: "The member whose access is being checked" })),
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization the read is scoped to" }))
  }).pipe($I.annoteSchema("MemberIn", { description: "The membership a guarded read checks for continued access" }))
) {}

/**
 * `MemberDirectory` over `member`, `organization` and `user`.
 *
 * @category layers
 */
export const MemberDirectoryD1: Layer.Layer<MemberDirectory, never, SqlClient.SqlClient> = Layer.effect(
  MemberDirectory,
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient

    // The user's current name wins; `member.name` is the fallback for a member with no account.
    const select = sql`
      SELECT m.id, COALESCE(u.name, m.name) AS name, m.role, m.organizationId, o.name AS organizationName
      FROM member m JOIN organization o ON o.id = m.organizationId LEFT JOIN "user" u ON u.id = m.userId
    `

    const findOne = SqlSchema.findOneOption({
      Request: MemberId,
      Result: Member,
      execute: (id) => sql`${select} WHERE m.id = ${id}`
    })

    const findMembership = SqlSchema.findOneOption({
      Request: Chosen,
      Result: Member,
      execute: ({ organizationId, userId }) => sql`${select}
        WHERE m.userId = ${userId} AND m.organizationId = coalesce(${organizationId}, m.organizationId)
        ORDER BY m.createdAt, m.id LIMIT 1`
    })

    // A removed member keeps their row, with `removedAt` set and no account: they are not in it any more.
    const findStillIn = SqlSchema.findOneOption({
      Request: MemberIn,
      Result: Member,
      execute: ({ id, organizationId }) =>
        sql`${select} WHERE m.id = ${id} AND m.organizationId = ${organizationId} AND m.removedAt IS NULL`
    })

    const findInOrganization = SqlSchema.findAll({
      Request: OrganizationId,
      Result: Member,
      execute: (organizationId) => sql`${select} WHERE m.organizationId = ${organizationId} ORDER BY name`
    })

    const findOrganizations = SqlSchema.findAll({
      Request: UserId,
      Result: OrganizationChoice,
      execute: (userId) => sql`
        SELECT o.id, o.name FROM member m JOIN organization o ON o.id = m.organizationId
        WHERE m.userId = ${userId} ORDER BY m.createdAt, m.id`
    })

    const findAccounts = SqlSchema.findAll({
      Request: S.Array(UserId),
      Result: AccountRow,
      execute: (userIds) => sql`
        SELECT u.id AS userId, u.email, u.name, o.name AS organizationName, m.role
        FROM "user" u JOIN member m ON m.userId = u.id JOIN organization o ON o.id = m.organizationId
        WHERE u.id IN ${sql.in(userIds)}
        ORDER BY m.createdAt, m.id`
    })

    const byId: MemberDirectoryShape["byId"] = Effect.fn("Members.findById")(function* (
      id: MemberId
    ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
      return yield* findOne(id).pipe(readRefused("Members.findById"))
    })
    const stillIn: MemberDirectoryShape["stillIn"] = Effect.fn("Members.stillIn")(function* (
      member: Pick<Member, "id" | "organizationId">
    ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
      // Checked when the query encodes it, as before.
      return yield* findStillIn(
        MemberIn.make({ id: member.id, organizationId: member.organizationId }, { disableChecks: true })
      ).pipe(readRefused("Members.stillIn"))
    })
    const actorFor: MemberDirectoryShape["actorFor"] = Effect.fn("Members.findByUser")(function* (
      user: SignedInUser
    ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
      return yield* findMembership(
        Chosen.make({ userId: user.userId, organizationId: user.active }, { disableChecks: true })
      ).pipe(readRefused("Members.findByUser"))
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
      return A.getSomes(
        A.map(userIds, (userId) =>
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
)
