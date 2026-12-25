/**
 * How {@link actorOf} identifies the caller and how {@link sessionState} presents the result to the browser.
 * The tests also cover the organization members returned by {@link membersOfActor} and the {@link MemberDirectory}
 * lookups for member IDs and test accounts.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type { NoSuchElementError } from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Struct from "effect/Struct"

import { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import { Membership } from "@inventory/access-contract/Session/values/Membership.value"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"
import { TestAccountsOffer } from "@inventory/access-contract/Session/values/TestAccountsOffer.value"
import { AccessMemoryRef, MemoryMembership } from "@inventory/access-domain/AccessState.memory"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { actorOf, membersOfActor, sessionState } from "@inventory/access-domain/Session/Session.handler"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { MemberId, UserId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import {
  as,
  dana,
  danaAccount,
  danaAtSupply,
  elena,
  elenaAccount,
  marcusAccount,
  samAccount,
  seed,
  signedIn
} from "./support.ts"

const features = SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false })
const testAccounts = TestAccountsOffer.make({
  password: "fixture-password",
  accounts: [
    TestAccount.make({
      email: elenaAccount.email,
      name: elenaAccount.name,
      memberships: [Membership.make({ organizationName: elena.member.organizationName, role: elena.member.role })]
    })
  ]
})
const withOffer = SignInFeatures.make({
  testAccounts: O.some(testAccounts),
  pwnedPasswordCheck: true,
  signUp: "Invited"
})

const firstMembership = MemoryMembership.make(
  Struct.assign(danaAtSupply, {
    joinedAt: O.some(DateTime.makeUnsafe("2025-12-01T00:00:00.000Z"))
  })
)
// Listed after the later membership, so only the join times can put it first, as D1 does.
const orderedSeed = { ...seed, memberships: [dana, firstMembership, elena] }

layer(MemberDirectory.memory.pipe(Layer.provide(AccessMemoryRef.seeded(seed))))("the session", (it) => {
  it.effect(
    "nobody signed in: sign in to continue, and an answer with nothing but the features",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Member | StorageUnavailable, MemberDirectory> {
      const refused = yield* O.none().pipe(actorOf, Effect.flip)
      expect(refused).toEqual(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }))
      const state = yield* sessionState({ impersonatorName: O.none(), user: O.none(), features: withOffer })
      expect(state).toEqual({ status: "SignedOut", features: withOffer })
    })
  )

  it.effect(
    "signed up and in no organization: said so, and the answer has an email and no actor",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Member | StorageUnavailable, MemberDirectory> {
      const sam = O.some(signedIn(samAccount))
      const refused = yield* sam.pipe(actorOf, Effect.flip)
      expect(refused).toEqual(NotSignedIn.make({ detail: AccessReason.cases.NoOrganization.make({}) }))
      const state = yield* sessionState({ impersonatorName: O.none(), user: sam, features })
      expect(state.status === "NoOrganization" && Eq.equals(state.email, samAccount.email)).toBe(true)
      expect(state).toEqual({
        status: "NoOrganization",
        email: samAccount.email,
        impersonatorName: O.none(),
        organizations: [],
        features
      })
      // Not a member of the organization the session names: no access there, and it is said without naming it.
      const elsewhere = yield* O.some(signedIn({ ...marcusAccount, active: elena.member.organizationId })).pipe(
        actorOf,
        Effect.flip
      )
      expect(elsewhere).toEqual(NotSignedIn.make({ detail: AccessReason.cases.MembershipEnded.make({}) }))
    })
  )

  it.effect(
    "looks up a known member by ID and returns none for an unknown ID",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberDirectory> {
      const directory = yield* MemberDirectory
      const known = yield* directory.byId(elena.member.id)
      const unknown = yield* directory.byId(MemberId.make("mem_unknown"))
      assertSome(known, elena.member)
      assertNone(unknown)
    })
  )

  it.effect(
    "a member reads the people of their own organization only, by name as D1 lists them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, NoSuchElementError | StorageUnavailable, MemberDirectory> {
      const members = yield* membersOfActor().pipe(as(elena))
      expect(A.map(members, (member) => member.name)).toEqual(["Dana Whitfield", "Elena Sokolova"])
    })
  )
})

layer(MemberDirectory.memory.pipe(Layer.provide(AccessMemoryRef.seeded(orderedSeed))))(
  "memberships with different join times",
  (it) => {
    it.effect(
      "defaults to the earliest membership, honors an explicit choice and preserves the account offer",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Effect.Error<ReturnType<typeof actorOf>>,
        MemberDirectory
      > {
        const choices = [
          { id: "org_northline", memberId: O.some(firstMembership.member.id), name: "Sample Supply Co. (test)" },
          { id: "org_prairie", memberId: O.some(dana.member.id), name: "Example Works (test)" }
        ]
        const defaultUser = O.some(signedIn(danaAccount))
        const selectedUser = O.some(signedIn({ ...danaAccount, active: dana.member.organizationId }))
        const defaultActor = yield* actorOf(defaultUser)
        const selectedActor = yield* actorOf(selectedUser)
        expect(defaultActor).toEqual(firstMembership.member)
        expect(selectedActor).toEqual(dana.member)

        const first = yield* sessionState({ impersonatorName: O.none(), user: defaultUser, features: withOffer })
        assertTrue(SessionState.guards.Ready(first))
        expect(first.actor).toEqual(firstMembership.member)
        expect(Eq.equals(first.email, danaAccount.email)).toBe(true)
        expect(first.organizations).toEqual(choices)
        expect(first.features).toEqual(withOffer)

        const chosen = yield* sessionState({ impersonatorName: O.none(), user: selectedUser, features })
        assertTrue(SessionState.guards.Ready(chosen))
        expect(chosen.actor).toEqual(dana.member)
        expect(Eq.equals(chosen.email, danaAccount.email)).toBe(true)
        expect(chosen.organizations).toEqual(choices)
      })
    )

    it.effect(
      "offers known test accounts that are in an organization, in request order, with their memberships in join order",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, MemberDirectory> {
        const directory = yield* MemberDirectory
        const accounts = yield* directory.testAccounts([
          elenaAccount.userId,
          UserId.make("usr_unknown"),
          // Signed up, and in no organization: D1 offers no such account, so the twin does not either.
          samAccount.userId,
          danaAccount.userId
        ])
        expect(A.map(accounts, (account) => Struct.assign(account, { email: Redacted.value(account.email) }))).toEqual([
          {
            email: "elena@sample-supply.test",
            name: "Elena Sokolova",
            memberships: [{ organizationName: "Sample Supply Co. (test)", role: "admin" }]
          },
          {
            email: "dana@example-works.test",
            name: "Dana Whitfield",
            memberships: [
              { organizationName: "Sample Supply Co. (test)", role: "viewer" },
              { organizationName: "Example Works (test)", role: "admin" }
            ]
          }
        ])
      })
    )
  }
)
