/**
 * Who a signed-in user acts as. Only the identity seam reads it: unlike every other port, it is not scoped to one
 * organization, because it is what finds the organization.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"

import { Membership } from "@inventory/access-contract/Session/values/Membership.value"
import { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"
import type { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { AccessMemoryState } from "../AccessState.memory.ts"
import { AccessMemoryRef, MemoryMembership } from "../AccessState.memory.ts"
import { $I } from "../internal/identity.ts"
import type { SignedInUser } from "./values/SignedInUser.value.ts"

/**
 * What the member directory does: who a signed-in user acts as, and the organizations and people around them.
 *
 * @see {@link MemberDirectory} for the service that supplies these lookups
 * @category services
 */
export interface MemberDirectoryShape {
  /**
   * The member a {@link SignedInUser} acts as: in the organization they chose, or, with none chosen, their earliest
   * membership. Removed from the chosen one: none, so the session stays and the access does not.
   */
  readonly actorFor: (user: SignedInUser) => Effect.Effect<O.Option<Member>, StorageUnavailable>
  /** The organizations a user belongs to, earliest membership first. */
  readonly organizationsOf: (user: UserId) => Effect.Effect<ReadonlyArray<OrganizationChoice>, StorageUnavailable>
  /** One organization's people, by name. */
  readonly inOrganization: (organization: OrganizationId) => Effect.Effect<ReadonlyArray<Member>, StorageUnavailable>
  /**
   * Those of these users that have an account here and at least one current membership, in the order given, each with
   * their memberships. An account in no organization is not offered: it has nowhere to sign in to.
   */
  readonly testAccounts: (users: ReadonlyArray<UserId>) => Effect.Effect<ReadonlyArray<TestAccount>, StorageUnavailable>
  /** One member by id, whatever their organization: the test identity's lookup, where a header names the member. */
  readonly byId: (member: MemberId) => Effect.Effect<O.Option<Member>, StorageUnavailable>
  /**
   * The member as the record holds them now, in the organization named: none once they were removed from it, or
   * when they were never in it. The check a guarded read is to make on every push, through the kernel's
   * `SessionLookup.memberNow`; no read makes it yet.
   */
  readonly stillIn: (
    member: Pick<Member, "id" | "organizationId">
  ) => Effect.Effect<O.Option<Member>, StorageUnavailable>
}

// Earliest membership first, then member id: the order D1 reads a person's memberships in (`ORDER BY m.createdAt,
// m.id`), whatever order the seed lists them. A row with no join time sorts first, as SQLite sorts a NULL.
const joinOrder = Order.combine(
  Order.mapInput(O.makeOrder(DateTime.Order), (row: MemoryMembership) => row.joinedAt),
  Order.mapInput(Order.String, (row: MemoryMembership) => row.member.id)
)

/**
 * People and their organizations, for the identity seam.
 *
 * @see {@link MemberDirectoryShape} for the lookups this directory provides
 * @category services
 */
export class MemberDirectory extends Context.Service<MemberDirectory, MemberDirectoryShape>()(
  $I.id("MemberDirectory")
) {
  /** The directory backed by the tables in {@link AccessMemoryRef}. */
  static readonly memory: Layer.Layer<MemberDirectory, never, AccessMemoryRef> = Layer.effect(
    MemberDirectory,
    Effect.gen(function* () {
      const ref = yield* AccessMemoryRef
      const linkedCurrent: {
        (user: UserId): (row: MemoryMembership) => boolean
        (row: MemoryMembership, user: UserId): boolean
      } = dual(
        2,
        // A removed membership is linked to no account, so a link alone says the membership is current.
        (row: MemoryMembership, user: UserId): boolean => MemoryMembership.isLinkedTo(row, user)
      )
      const of: {
        (user: UserId): (state: AccessMemoryState) => ReadonlyArray<MemoryMembership>
        (state: AccessMemoryState, user: UserId): ReadonlyArray<MemoryMembership>
      } = dual(2, (state: AccessMemoryState, user: UserId): ReadonlyArray<MemoryMembership> =>
        A.sort(
          A.filter(state.memberships, (row) => linkedCurrent(row, user)),
          joinOrder
        )
      )
      const actorFor: MemberDirectoryShape["actorFor"] = Effect.fn("Members.findByUser")(function* (
        user: SignedInUser
      ): Effect.fn.Return<O.Option<Member>> {
        const state = yield* Ref.get(ref)
        const membership = A.findFirst(
          of(state, user.userId),
          (row) => O.isNone(user.active) || row.member.organizationId === user.active.value
        )
        return O.map(membership, (row) => row.member)
      })
      const organizationsOf: MemberDirectoryShape["organizationsOf"] = Effect.fn("Members.organizationsOf")(function* (
        user: UserId
      ): Effect.fn.Return<ReadonlyArray<OrganizationChoice>> {
        const state = yield* Ref.get(ref)
        return A.map(of(state, user), (row) =>
          OrganizationChoice.make({
            id: row.member.organizationId,
            memberId: O.some(row.member.id),
            name: row.member.organizationName
          })
        )
      })
      const inOrganization: MemberDirectoryShape["inOrganization"] = Effect.fn("Members.inOrganization")(function* (
        organization: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<Member>> {
        const state = yield* Ref.get(ref)
        // By name, as D1 reads them (`ORDER BY name`, the account's name where one is linked); a tie keeps seed order.
        const nameOf = (row: MemoryMembership): string =>
          MemoryMembership.userOf(row).pipe(
            O.flatMap((userId) => A.findFirst(state.accounts, (account) => account.userId === userId)),
            O.match({ onNone: () => row.member.name, onSome: (account) => account.name })
          )
        return A.map(
          A.sort(
            A.filter(state.memberships, (row) => row.member.organizationId === organization),
            Order.mapInput(Order.String, nameOf)
          ),
          (row) => row.member
        )
      })
      const testAccounts: MemberDirectoryShape["testAccounts"] = Effect.fn("Members.testAccounts")(function* (
        users: ReadonlyArray<UserId>
      ): Effect.fn.Return<ReadonlyArray<TestAccount>> {
        const state = yield* Ref.get(ref)
        // As D1, which joins accounts to their memberships: an account with no current membership is left out.
        return A.filterMap(
          users,
          Filter.fromPredicateOption((user) =>
            O.flatMap(
              A.findFirst(state.accounts, (account) => account.userId === user),
              (account) =>
                O.map(O.liftPredicate(of(state, user), A.isReadonlyArrayNonEmpty), (rows) =>
                  TestAccount.make({
                    email: account.email,
                    name: account.name,
                    memberships: A.map(rows, (row) =>
                      Membership.make({ organizationName: row.member.organizationName, role: row.member.role })
                    )
                  })
                )
            )
          )
        )
      })
      const byId: MemberDirectoryShape["byId"] = Effect.fn("Members.findById")(function* (
        member: MemberId
      ): Effect.fn.Return<O.Option<Member>> {
        const state = yield* Ref.get(ref)
        return O.map(
          A.findFirst(state.memberships, (row) => row.member.id === member),
          (row) => row.member
        )
      })
      const stillIn: MemberDirectoryShape["stillIn"] = Effect.fn("Members.stillIn")(function* (
        member: Pick<Member, "id" | "organizationId">
      ): Effect.fn.Return<O.Option<Member>> {
        const state = yield* Ref.get(ref)
        return O.map(
          A.findFirst(
            state.memberships,
            (row) => MemoryMembership.isCurrentIn(row, member.organizationId) && row.member.id === member.id
          ),
          (row) => row.member
        )
      })
      return MemberDirectory.of({ actorFor, organizationsOf, inOrganization, testAccounts, byId, stillIn })
    })
  )
}
