/**
 * The two organizations and five people in {@link seed}, for the tests over the in-memory twins.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { AccessSeedInput } from "@inventory/access-domain/AccessState.memory"
import { MembershipLink, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { CurrentActor } from "@inventory/kernel/Actor"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

const joined = DateTime.makeUnsafe("2026-01-01T00:00:00.000Z")

const membership: {
  (
    name: string,
    role: Role,
    organization: readonly [string, string],
    user: O.Option<string>
  ): (id: string) => MemoryMembership
  (
    id: string,
    name: string,
    role: Role,
    organization: readonly [string, string],
    user: O.Option<string>
  ): MemoryMembership
} = dual(
  5,
  (
    id: string,
    name: string,
    role: Role,
    organization: readonly [string, string],
    user: O.Option<string>
  ): MemoryMembership =>
    MemoryMembership.make({
      member: Member.make({
        id: MemberId.make(id),
        name,
        role,
        organizationId: OrganizationId.make(organization[0]),
        organizationName: organization[1]
      }),
      link: O.match(user, {
        onNone: () => MembershipLink.cases.Unlinked.make({}),
        onSome: (userId) => MembershipLink.cases.Linked.make({ userId: UserId.make(userId) })
      }),
      joinedAt: O.some(joined)
    })
)

const works = ["org_prairie", "Example Works (test)"] as const
const supply = ["org_northline", "Sample Supply Co. (test)"] as const

export const dana = membership("mem_dana", "Dana Whitfield", "admin", works, O.some("usr_dana"))
export const marcus = membership("mem_marcus", "Marcus Oyelaran", "editor", works, O.some("usr_marcus"))
/** An import named Priya without an account. Her {@link MembershipLink} is Unlinked, so she cannot sign in. */
export const priya = membership("mem_priya", "Priya Raman", "viewer", works, O.none())
export const elena = membership("mem_elena", "Elena Sokolova", "admin", supply, O.some("usr_elena"))
export const danaAtSupply = membership("mem_dana_northline", "Dana Whitfield", "viewer", supply, O.some("usr_dana"))

type Account = NonNullable<AccessSeedInput.Encoded["accounts"]>[number]

const account = (input: Account) => ({
  ...input,
  userId: UserId.make(input.userId),
  email: Result.getOrThrow(AccountEmail.decodeResult(input.email))
})

export const danaAccount = account({ userId: "usr_dana", name: "Dana Whitfield", email: "dana@example-works.test" })
export const marcusAccount = account({
  userId: "usr_marcus",
  name: "Marcus Oyelaran",
  email: "marcus@example-works.test"
})
export const elenaAccount = account({ userId: "usr_elena", name: "Elena Sokolova", email: "elena@sample-supply.test" })
export const samAccount = account({ userId: "usr_sam", name: "Sam Okafor", email: "Sam@Example.test" })

export const seed = {
  accounts: A.map(
    [
      danaAccount,
      marcusAccount,
      elenaAccount,
      // Signed up with capitals, and in no organization yet.
      samAccount
    ],
    (account) => ({ ...account, email: Redacted.value(account.email) })
  ),
  memberships: [dana, marcus, priya, elena, danaAtSupply]
} satisfies AccessSeedInput.Encoded

/**
 * The memory layers the site's people handlers run on for an organization the access model does not hold, to be
 * given one `AccessMemoryRef`: a person added through {@link PeopleStore} then signs in through
 * {@link MemberDirectory}, and their line reads back from {@link AuditTrailStore}.
 */
export const siteStores = Layer.mergeAll(MemberDirectory.memory, PeopleStore.memory, AuditTrailStore.memory)

/** A {@link SignedInUser} fixture with an optional organization selection. */
export const signedIn = ({
  userId,
  email,
  active
}: {
  readonly userId: UserId
  readonly email: AccountEmail
  readonly active?: OrganizationId
}): SignedInUser => SignedInUser.make({ userId, email, active: O.fromUndefinedOr(active) })

/**
 * Runs an effect as one of the seeded members, as {@link MemberDirectory} returns them now: after a change of role
 * the next request acts with the new one, as a real request does.
 */
export const as =
  (who: MemoryMembership) =>
  <A, E, R>(
    effect: Effect.Effect<A, E, R>
  ): Effect.Effect<A, E | Cause.NoSuchElementError | StorageUnavailable, Exclude<R, CurrentActor> | MemberDirectory> =>
    Effect.flatMap(MemberDirectory, (directory) =>
      Effect.provideServiceEffect(
        effect,
        CurrentActor,
        directory.stillIn(who.member).pipe(Effect.flatMap(Effect.fromOption))
      )
    )
