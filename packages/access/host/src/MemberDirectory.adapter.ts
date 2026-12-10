/**
 * People and their organizations for the identity seam, read through Better Auth's adapter across organizations
 * because it is what finds the organization.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import type * as S from "effect/Schema"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"

import { Membership } from "@inventory/access-contract/Session/values/Membership.value"
import { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"
import type { MemberDirectoryShape } from "@inventory/access-domain/Session/MemberDirectory.port"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import type { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import type { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import type { DisplayName } from "@inventory/kernel/Text"

import type { StoredMember, StoredOrganization, StoredUser } from "./internal/authRead.ts"
import {
  findMemberRow,
  findMemberRows,
  findMemberRowsByUserIds,
  findOrganizationRow,
  findUserRow,
  memberCreatedOrder,
  organizationsById,
  resolveMemberName,
  usersById
} from "./internal/authRead.ts"
import { readRefused } from "./internal/storage.ts"

const memberNameOrder: Order.Order<Member> = Order.combine(
  Order.mapInput(Order.String, (member) => member.name),
  Order.mapInput(Order.String, (member) => member.id)
)

/**
 * `MemberDirectory` over `member`, `organization` and `user`, read through Better Auth's adapter on the same Database.
 *
 * @category layers
 */
export const MemberDirectoryD1: Layer.Layer<MemberDirectory, never, BetterAuth> = Layer.effect(
  MemberDirectory,
  Effect.gen(function* () {
    const { adapter } = yield* BetterAuth

    const buildMember = Effect.fnUntraced(function* (options: {
      readonly row: StoredMember
      readonly organization: StoredOrganization
      readonly user: O.Option<StoredUser>
    }): Effect.fn.Return<Member> {
      const name = yield* resolveMemberName({ member: options.row, user: options.user })
      return Member.make({
        id: options.row.id,
        name,
        role: options.row.role,
        organizationId: options.row.organizationId,
        organizationName: options.organization.name
      })
    })

    const hydrateOneMember = Effect.fnUntraced(function* (
      found: O.Option<StoredMember>
    ): Effect.fn.Return<O.Option<Member>, BetterAuthError | S.SchemaError> {
      if (O.isNone(found)) return O.none()
      const row = found.value
      const organization = yield* findOrganizationRow({ adapter, id: row.organizationId })
      if (O.isNone(organization)) return O.none()
      let user: O.Option<StoredUser> = O.none()
      if (O.isSome(row.userId)) {
        user = yield* findUserRow({ adapter, where: [{ field: "id", value: row.userId.value }] })
      }
      const member = yield* buildMember({ row, organization: organization.value, user })
      return O.some(member)
    })

    const findActor = Effect.fnUntraced(function* (
      user: SignedInUser
    ): Effect.fn.Return<O.Option<Member>, BetterAuthError | S.SchemaError> {
      if (O.isSome(user.active)) {
        const found = yield* findMemberRow({
          adapter,
          where: [
            { field: "userId", value: user.userId },
            { field: "organizationId", value: user.active.value }
          ]
        })
        return yield* hydrateOneMember(found)
      }
      const rows = yield* findMemberRows({ adapter, where: [{ field: "userId", value: user.userId }] })
      if (!A.isReadonlyArrayNonEmpty(rows)) return O.none()
      const sorted = rows.pipe(A.sort(memberCreatedOrder))
      const orgs = yield* organizationsById({
        adapter,
        organizationIds: sorted.pipe(A.map((row) => row.organizationId))
      })
      const found = sorted.pipe(
        A.filterMap(
          Filter.fromPredicateOption((row) =>
            R.get(orgs, row.organizationId).pipe(O.map((organization) => ({ row, organization })))
          )
        ),
        A.head
      )
      if (O.isNone(found)) return O.none()
      const storedUser = yield* findUserRow({ adapter, where: [{ field: "id", value: user.userId }] })
      const built = yield* buildMember({
        row: found.value.row,
        organization: found.value.organization,
        user: storedUser
      })
      return O.some(built)
    })

    const findInOrganization = Effect.fnUntraced(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<Member>, BetterAuthError | S.SchemaError> {
      const organization = yield* findOrganizationRow({ adapter, id: organizationId })
      if (O.isNone(organization)) return []
      const rows = yield* findMemberRows({
        adapter,
        where: [{ field: "organizationId", value: organizationId }]
      })
      if (!A.isReadonlyArrayNonEmpty(rows)) return []
      const userIds = rows.pipe(
        A.map((row) => row.userId),
        A.getSomes
      )
      const users = yield* usersById({ adapter, userIds })
      const members = yield* rows.pipe(
        Effect.forEach(
          (row) =>
            buildMember({
              row,
              organization: organization.value,
              user: row.userId.pipe(O.flatMap((id) => R.get(users, id)))
            }),
          { concurrency: 1 }
        )
      )
      return members.pipe(A.sort(memberNameOrder))
    })

    const findOrganizations = Effect.fnUntraced(function* (
      userId: UserId
    ): Effect.fn.Return<ReadonlyArray<OrganizationChoice>, BetterAuthError | S.SchemaError> {
      const rows = yield* findMemberRows({ adapter, where: [{ field: "userId", value: userId }] })
      if (!A.isReadonlyArrayNonEmpty(rows)) return []
      const sorted = rows.pipe(A.sort(memberCreatedOrder))
      const orgs = yield* organizationsById({
        adapter,
        organizationIds: sorted.pipe(A.map((row) => row.organizationId))
      })
      return sorted.pipe(
        A.filterMap(
          Filter.fromPredicateOption((row) =>
            R.get(orgs, row.organizationId).pipe(
              O.map((org) => OrganizationChoice.make({ id: org.id, name: org.name, memberId: row.id }))
            )
          )
        )
      )
    })

    const findTestAccounts = Effect.fnUntraced(function* (
      userIds: ReadonlyArray<UserId>
    ): Effect.fn.Return<ReadonlyArray<TestAccount>, BetterAuthError | S.SchemaError> {
      if (!A.isReadonlyArrayNonEmpty(userIds)) return []
      const [users, rows] = yield* Effect.all(
        [usersById({ adapter, userIds }), findMemberRowsByUserIds({ adapter, userIds })],
        { concurrency: 1 }
      )
      if (!A.isReadonlyArrayNonEmpty(rows)) return []
      const sorted = rows.pipe(A.sort(memberCreatedOrder))
      const orgs = yield* organizationsById({
        adapter,
        organizationIds: sorted.pipe(A.map((row) => row.organizationId))
      })
      interface AccountMembership {
        readonly userId: UserId
        readonly organizationName: DisplayName
        readonly role: Role
      }
      const linked = sorted.pipe(
        A.filterMap(
          Filter.fromPredicateOption((row) =>
            row.userId.pipe(
              O.filter((userId) => R.has(users, userId)),
              O.flatMap((userId) =>
                R.get(orgs, row.organizationId).pipe(
                  O.map((org): AccountMembership => ({ userId, organizationName: org.name, role: row.role }))
                )
              )
            )
          )
        )
      )
      const byUserId = linked.pipe(A.groupBy((entry) => entry.userId))
      // In the order asked for, each with its memberships, earliest first.
      return userIds.pipe(
        A.filterMap(
          Filter.fromPredicateOption((userId) =>
            R.get(byUserId, userId).pipe(
              O.flatMap((mine) =>
                R.get(users, userId).pipe(
                  O.map((account) =>
                    TestAccount.make({
                      email: account.email,
                      name: account.name,
                      memberships: mine.pipe(
                        A.map((row) => Membership.make({ organizationName: row.organizationName, role: row.role }))
                      )
                    })
                  )
                )
              )
            )
          )
        )
      )
    })

    const byId: MemberDirectoryShape["byId"] = Effect.fn("Members.findById")(function* (
      id: MemberId
    ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
      return yield* findMemberRow({ adapter, where: [{ field: "id", value: id }] }).pipe(
        Effect.flatMap(hydrateOneMember),
        readRefused("Members.findById")
      )
    })

    const stillIn: MemberDirectoryShape["stillIn"] = Effect.fn("Members.stillIn")(function* (
      member: Pick<Member, "id" | "organizationId">
    ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
      // A removed member keeps their row, with `removedAt` set and no account: they are not in it any more.
      return yield* findMemberRow({
        adapter,
        where: [
          { field: "id", value: member.id },
          { field: "organizationId", value: member.organizationId },
          { field: "removedAt", value: null }
        ]
      }).pipe(Effect.flatMap(hydrateOneMember), readRefused("Members.stillIn"))
    })

    const actorFor: MemberDirectoryShape["actorFor"] = Effect.fn("Members.findByUser")(function* (
      user: SignedInUser
    ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
      return yield* findActor(user).pipe(readRefused("Members.findByUser"))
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
      return yield* findTestAccounts(userIds).pipe(readRefused("Members.testAccounts"))
    })

    return MemberDirectory.of({ byId, stillIn, actorFor, inOrganization, organizationsOf, testAccounts })
  })
)
