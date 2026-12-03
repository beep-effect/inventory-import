/**
 * Two organizations and five people, as the app's seed has them, for the tests over the in-memory twins.
 *
 * @packageDocumentation
 */

import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { AccessSeedInput, MemoryAccount } from "@inventory/access-domain/Access.memory"
import { MembershipLink, MemoryMembership } from "@inventory/access-domain/Access.memory"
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
        onNone: () => MembershipLink.cases.unlinked.make({}),
        onSome: (userId) => MembershipLink.cases.linked.make({ userId: UserId.make(userId) })
      }),
      joinedAt: O.some(joined)
    })
)

const works = ["org_prairie", "Example Works (test)"] as const
const supply = ["org_northline", "Sample Supply Co. (test)"] as const

export const dana = membership("mem_dana", "Dana Whitfield", "admin", works, O.some("usr_dana"))
export const marcus = membership("mem_marcus", "Marcus Oyelaran", "editor", works, O.some("usr_marcus"))
/** Priya has no account: a member an import named, who cannot sign in. */
export const priya = membership("mem_priya", "Priya Raman", "viewer", works, O.none())
export const elena = membership("mem_elena", "Elena Sokolova", "admin", supply, O.some("usr_elena"))
export const danaAtSupply = membership("mem_dana_northline", "Dana Whitfield", "viewer", supply, O.some("usr_dana"))

/** An address as `AccountEmail` decodes it (trimmed, lower case), for a fixture built outside an Effect. */
export const accountEmail = (text: string): AccountEmail => Effect.runSync(S.decodeEffect(AccountEmail)(text))

/**
 * A seeded account: its `row` as the seed gives it, and the account's id and email as code holds them once the seed is
 * read (the email lower-cased, whatever case the row has).
 */
const account = (row: MemoryAccount.Encoded) => ({
  row,
  userId: UserId.make(row.userId),
  name: row.name,
  email: accountEmail(row.email)
})

export const danaAccount = account({ userId: "usr_dana", name: "Dana Whitfield", email: "dana@example-works.test" })
export const marcusAccount = account({
  userId: "usr_marcus",
  name: "Marcus Oyelaran",
  email: "marcus@example-works.test"
})
export const elenaAccount = account({ userId: "usr_elena", name: "Elena Sokolova", email: "elena@sample-supply.test" })
/** Signed up with capitals: the row keeps them, the account read from it holds the address lower-cased. */
export const samAccount = account({ userId: "usr_sam", name: "Sam Okafor", email: "Sam@Example.test" })

export const seed = {
  accounts: [
    danaAccount.row,
    marcusAccount.row,
    elenaAccount.row,
    // Signed up with capitals, and in no organization yet.
    samAccount.row
  ],
  memberships: [dana, marcus, priya, elena, danaAtSupply]
} satisfies AccessSeedInput.Encoded

/** A signed-in fixture with an optional organization selection. */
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
 * Runs an effect as one of the seeded members, as the directory has them now: after a change of role the next
 * request acts with the new one, as a real request does.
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
