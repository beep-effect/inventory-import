/**
 * Who a signed-in user acts as. Only the identity seam reads it: unlike every other port, it is not scoped to one
 * organization, because it is what finds the organization.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import { Membership } from "@inventory/access-contract/Session/values/Membership.value"
import { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { MemberId } from "@inventory/kernel/Ids"
import { OrganizationId, UserId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import { $AccessDomainId } from "../internal/identity.ts"
import type { AccessMemoryState, MemoryMembership } from "../internal/memory.ts"
import { AccessMemoryRef } from "../internal/memory.ts"

// Spans of this port are named `Members.<method>`, in memory as on D1: the names the traces have always carried.
const $I = $AccessDomainId.create("Session/MemberDirectory")

/**
 * What a valid session says: whose it is, and the organization they last chose.
 *
 * @category schemas
 */
export class SignedInUser extends S.Opaque<SignedInUser, { readonly brand: unique symbol }>()(
  S.Struct({
    userId: UserId.pipe(S.annotateKey({ description: "Who signed in" })),
    email: AccountEmail.pipe(S.annotateKey({ description: "The email they signed in with" })),
    active: S.Option(OrganizationId).pipe(
      S.annotateKey({ description: "The organization they last chose. None until they choose one" })
    )
  }).pipe($I.annoteSchema("SignedInUser", { description: "What a valid session says: whose it is, and where" }))
) {}
/** The encoded value of `SignedInUser`, written out. */
export declare namespace SignedInUser {
  export interface Encoded {
    readonly userId: UserId.Encoded
    readonly email: AccountEmail.Encoded
    readonly active: O.Option<OrganizationId.Encoded>
  }
}

/**
 * What the member directory does: who a signed-in user acts as, and the organizations and people around them.
 *
 * @category ports
 */
export interface MemberDirectoryShape {
  /**
   * The member a signed-in user acts as: in the organization they chose, or, with none chosen, their earliest
   * membership. Removed from the chosen one: none, so the session stays and the access does not.
   */
  readonly actorFor: (user: SignedInUser) => Effect.Effect<O.Option<Member>>
  /** The organizations a user belongs to, earliest membership first. */
  readonly organizationsOf: (user: UserId) => Effect.Effect<ReadonlyArray<OrganizationChoice>>
  /** One organization's people, by name. */
  readonly inOrganization: (organization: OrganizationId) => Effect.Effect<ReadonlyArray<Member>>
  /** Those of these users that have an account here, in the order given, each with their memberships. */
  readonly testAccounts: (users: ReadonlyArray<UserId>) => Effect.Effect<ReadonlyArray<TestAccount>>
  /** One member by id, whatever their organization: the test identity's lookup, where a header names the member. */
  readonly byId: (member: MemberId) => Effect.Effect<O.Option<Member>>
  /**
   * The member as the record holds them now, in the organization named: none once they were removed from it, or
   * when they were never in it. The check a guarded read is to make on every push, through the kernel's
   * `SessionLookup.memberNow`; no read makes it yet.
   */
  readonly stillIn: (member: Pick<Member, "id" | "organizationId">) => Effect.Effect<O.Option<Member>>
}

/**
 * People and their organizations, for the identity seam.
 *
 * @category ports
 */
export class MemberDirectory extends Context.Service<MemberDirectory, MemberDirectoryShape>()($I`MemberDirectory`) {
  /** The directory over the shared in-memory state. */
  static readonly memory: Layer.Layer<MemberDirectory, never, AccessMemoryRef> = Layer.effect(
    MemberDirectory,
    Effect.gen(function* () {
      const ref = yield* AccessMemoryRef
      const current = (state: AccessMemoryState): ReadonlyArray<MemoryMembership> =>
        A.filter(state.memberships, (row) => !row.removed)
      const of = (state: AccessMemoryState, user: UserId): ReadonlyArray<MemoryMembership> =>
        A.filter(current(state), (row) => O.isSome(row.userId) && row.userId.value === user)
      const actorFor: MemberDirectoryShape["actorFor"] = Effect.fn("Members.findByUser")(function* (
        user: SignedInUser
      ): Effect.fn.Return<O.Option<Member>> {
        const state = yield* Ref.get(ref)
        const mine = of(state, user.userId)
        return O.match(user.active, {
          onNone: () => O.map(A.head(mine), (row) => row.member),
          onSome: (organization) =>
            O.map(
              A.findFirst(mine, (row) => row.member.organizationId === organization),
              (row) => row.member
            )
        })
      })
      const organizationsOf: MemberDirectoryShape["organizationsOf"] = Effect.fn("Members.organizationsOf")(function* (
        user: UserId
      ): Effect.fn.Return<ReadonlyArray<OrganizationChoice>> {
        const state = yield* Ref.get(ref)
        return A.map(of(state, user), (row) =>
          OrganizationChoice.make({ id: row.member.organizationId, name: row.member.organizationName })
        )
      })
      const inOrganization: MemberDirectoryShape["inOrganization"] = Effect.fn("Members.inOrganization")(function* (
        organization: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<Member>> {
        const state = yield* Ref.get(ref)
        return A.map(
          A.filter(state.memberships, (row) => row.member.organizationId === organization),
          (row) => row.member
        )
      })
      const testAccounts: MemberDirectoryShape["testAccounts"] = Effect.fn("Members.testAccounts")(function* (
        users: ReadonlyArray<UserId>
      ): Effect.fn.Return<ReadonlyArray<TestAccount>> {
        const state = yield* Ref.get(ref)
        return A.getSomes(
          A.map(users, (user) =>
            O.map(
              A.findFirst(state.accounts, (account) => account.userId === user),
              (account) =>
                TestAccount.make({
                  email: account.email,
                  name: account.name,
                  memberships: A.map(of(state, user), (row) =>
                    Membership.make({ organizationName: row.member.organizationName, role: row.member.role })
                  )
                })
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
            current(state),
            (row) => row.member.id === member.id && row.member.organizationId === member.organizationId
          ),
          (row) => row.member
        )
      })
      return MemberDirectory.of({ actorFor, organizationsOf, inOrganization, testAccounts, byId, stillIn })
    })
  )
}
