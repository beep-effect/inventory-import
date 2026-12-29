/**
 * {@link PeopleStore} reads an organization's members and the accounts they sign in with. It writes nothing: the
 * access model records every change of a member, and its projection writes the rows read here.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import { Person } from "@inventory/access-contract/People/values/Person.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { OrganizationId, UserId } from "@inventory/kernel/Ids"
import { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { AccessMemoryState } from "../AccessState.memory.ts"
import { AccessMemoryRef, MemoryAccount, MemoryMembership } from "../AccessState.memory.ts"
import { $I } from "../internal/identity.ts"
import { Account } from "./values/Account.value.ts"

// By name, then member id: the order D1's list reads in (`ORDER BY name, m.id`), so tests on the twin see the app's.
const byName = Order.combine(
  Order.mapInput(Order.String, (person: Person) => person.name),
  Order.mapInput(Order.String, (person: Person) => person.memberId)
)

/**
 * A stored membership under an account in one organization
 *
 * @see {@link AccountMembership.Encoded} for the stored row it is read from.
 *
 * @category models
 */
export class AccountMembership extends S.Opaque<AccountMembership, { readonly brand: unique symbol }>()(
  S.Struct({
    memberId: MemberId.pipe(S.annotateKey({ description: "The id of the account's stored member row" })),
    role: Role.pipe(S.annotateKey({ description: "The role held on the stored member row" })),
    removed: S.Boolean.pipe(S.annotateKey({ description: "Whether the stored member row has a removal stamp" }))
  }).pipe($I.annotate("AccountMembership", { description: "A stored membership under an account in one organization" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace AccountMembership {
  /**
   * The stored membership read by the add handler.
   *
   * @see {@link AccountMembership} for the membership it decodes to.
   *
   * @category models
   */
  export interface Encoded {
    readonly memberId: MemberId.Encoded
    readonly role: Role.Encoded
    readonly removed: boolean
  }
}

/**
 * What {@link PeopleStore} does: read an organization's people, one of them, and the account a person signs in with.
 *
 * @category services
 */
export interface PeopleStoreShape {
  /** Everyone in the organization, by name. */
  readonly list: (organization: OrganizationId) => Effect.Effect<ReadonlyArray<Person>, StorageUnavailable>
  /** One member of the organization, by id; none when they are not in it. */
  readonly find: (scope: {
    readonly organization: OrganizationId
    readonly member: MemberId
  }) => Effect.Effect<O.Option<Person>, StorageUnavailable>
  /**
   * The account a current member of the organization signs in with; none when they are not in it, or when no account
   * is linked to them. What a removal sent to the access model names, so the account it held is released.
   */
  readonly accountOf: (scope: {
    readonly organization: OrganizationId
    readonly member: MemberId
  }) => Effect.Effect<O.Option<UserId>, StorageUnavailable>
  /** The linked row, even if removed, or a never-linked reservation for this account and organization. */
  readonly membershipOfAccount: (scope: {
    readonly organization: OrganizationId
    readonly userId: UserId
  }) => Effect.Effect<O.Option<AccountMembership>, StorageUnavailable>
  /** The account that signed up with this email, matched whatever its case (the email given is lower-cased). */
  readonly accountByEmail: (email: AccountEmail) => Effect.Effect<O.Option<Account>, StorageUnavailable>
}

/**
 * The members of an organization.
 *
 * @see {@link PeopleStoreShape} for the reads available to membership handlers
 * @category services
 */
export class PeopleStore extends Context.Service<PeopleStore, PeopleStoreShape>()($I.id("PeopleStore")) {
  /** The people share state through {@link AccessMemoryRef}. */
  static readonly memory: Layer.Layer<PeopleStore, never, AccessMemoryRef> = Layer.effect(
    PeopleStore,
    Effect.gen(function* () {
      const ref = yield* AccessMemoryRef

      const personOf: {
        (row: MemoryMembership): (state: AccessMemoryState) => Person
        (state: AccessMemoryState, row: MemoryMembership): Person
      } = dual(2, (state: AccessMemoryState, row: MemoryMembership): Person => {
        const account = O.flatMap(MemoryMembership.userOf(row), (userId) =>
          A.findFirst(state.accounts, (a) => a.userId === userId)
        )
        return MemoryMembership.toPerson(row, account)
      })
      const inOrganization: {
        (organization: OrganizationId): (state: AccessMemoryState) => ReadonlyArray<MemoryMembership>
        (state: AccessMemoryState, organization: OrganizationId): ReadonlyArray<MemoryMembership>
      } = dual(2, (state: AccessMemoryState, organization: OrganizationId): ReadonlyArray<MemoryMembership> =>
        A.filter(state.memberships, (row) => MemoryMembership.isCurrentIn(row, organization))
      )
      const found: {
        (organization: OrganizationId, member: MemberId): (state: AccessMemoryState) => O.Option<MemoryMembership>
        (state: AccessMemoryState, organization: OrganizationId, member: MemberId): O.Option<MemoryMembership>
      } = dual(
        3,
        (state: AccessMemoryState, organization: OrganizationId, member: MemberId): O.Option<MemoryMembership> =>
          A.findFirst(
            state.memberships,
            (row) => MemoryMembership.isCurrentIn(row, organization) && row.member.id === member
          )
      )

      const list: PeopleStoreShape["list"] = Effect.fn("People.list")(function* (
        organization: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<Person>> {
        const state = yield* Ref.get(ref)
        return A.sort(
          A.map(inOrganization(state, organization), (row) => personOf(state, row)),
          byName
        )
      })
      const find: PeopleStoreShape["find"] = Effect.fn("People.one")(function* (scope): Effect.fn.Return<
        O.Option<Person>
      > {
        const state = yield* Ref.get(ref)
        return O.map(found(state, scope.organization, scope.member), (row) => personOf(state, row))
      })
      const accountOf: PeopleStoreShape["accountOf"] = Effect.fn("People.accountOf")(
        function* (scope): Effect.fn.Return<O.Option<UserId>> {
          const state = yield* Ref.get(ref)
          return O.flatMap(found(state, scope.organization, scope.member), MemoryMembership.userOf)
        }
      )
      const membershipOfAccount: PeopleStoreShape["membershipOfAccount"] = Effect.fn("People.membershipOfAccount")(
        function* (scope): Effect.fn.Return<O.Option<AccountMembership>> {
          const state = yield* Ref.get(ref)
          const row = A.findFirst(
            state.memberships,
            (row) => row.member.organizationId === scope.organization && MemoryMembership.isLinkedTo(row, scope.userId)
          )
          // A retired row in the twin has already dropped its account link.
          return O.map(row, (row) =>
            AccountMembership.make({ memberId: row.member.id, role: row.member.role, removed: false })
          )
        }
      )
      const accountByEmail: PeopleStoreShape["accountByEmail"] = Effect.fn("People.accountByEmail")(function* (
        email: AccountEmail
      ): Effect.fn.Return<O.Option<Account>> {
        const state = yield* Ref.get(ref)
        return O.map(
          A.findFirst(state.accounts, (account) => Eq.equals(account.emailKey, email)),
          MemoryAccount.toAccount
        )
      })
      return PeopleStore.of({
        list,
        find,
        accountOf,
        membershipOfAccount,
        accountByEmail
      })
    })
  )
}
