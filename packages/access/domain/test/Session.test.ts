/**
 * Who a request acts as, and what the browser is told, over the in-memory directory.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { accessMemory } from "@inventory/access-domain/Access.memory"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { actorOf, membersOfActor, sessionState } from "@inventory/access-domain/Session/Session.handler"
import { UserId } from "@inventory/kernel/Ids"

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
layer(accessMemory(seed))("the session", (it) => {
  it.effect("nobody signed in: sign in to continue, and an answer with nothing but the features", () =>
    Effect.gen(function* () {
      const refused = yield* O.none().pipe(actorOf, Effect.flip)
      expect(refused.reason).toBe("Sign in to continue.")
      const state = yield* sessionState({ user: O.none(), features })
      expect(state).toEqual({ status: "signed-out", features })
    })
  )

  it.effect("with no organization chosen, a person acts in their earliest; chosen, in that one", () =>
    Effect.gen(function* () {
      const choices = [
        { id: "org_prairie", name: "Example Works (test)" },
        { id: "org_northline", name: "Sample Supply Co. (test)" }
      ]
      const defaultUser = signedIn(danaAccount)
      const selectedUser = signedIn({ ...danaAccount, active: danaAtSupply.member.organizationId })
      const defaultActor = yield* actorOf(defaultUser)
      const selectedActor = yield* actorOf(selectedUser)
      expect(defaultActor).toEqual(dana.member)
      expect(selectedActor).toEqual(danaAtSupply.member)

      const first = yield* sessionState({ user: defaultUser, features })
      assertTrue(SessionState.guards.ready(first))
      expect(first.actor).toEqual(dana.member)
      expect(first.email).toBe(danaAccount.email)
      expect(first.organizations).toEqual(choices)

      const chosen = yield* sessionState({ user: selectedUser, features })
      assertTrue(SessionState.guards.ready(chosen))
      expect(chosen.actor).toEqual(danaAtSupply.member)
      expect(chosen.email).toBe(danaAccount.email)
      expect(chosen.organizations).toEqual(choices)
    })
  )

  it.effect("signed up and in no organization: said so, and the answer has an email and no actor", () =>
    Effect.gen(function* () {
      const sam = signedIn(samAccount)
      const refused = yield* sam.pipe(actorOf, Effect.flip)
      expect(refused.reason).toBe("You are signed in but not part of an organization yet.")
      const state = yield* sessionState({ user: sam, features })
      expect(state).toEqual({ status: "no-organization", email: "Sam@Example.test", organizations: [], features })
      // Not a member of the organization the session names: no access there, and it is said without naming it.
      const elsewhere = yield* signedIn({ ...marcusAccount, active: elena.member.organizationId }).pipe(
        actorOf,
        Effect.flip
      )
      expect(elsewhere.reason).toBe("You are no longer a member of that organization.")
    })
  )

  it.effect(
    "offers known test accounts in request order with their memberships in join order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, MemberDirectory> {
      const directory = yield* MemberDirectory
      const accounts = yield* directory.testAccounts([
        elenaAccount.userId,
        UserId.make("usr_unknown"),
        danaAccount.userId
      ])
      expect(accounts).toEqual([
        {
          email: "elena@sample-supply.test",
          name: "Elena Sokolova",
          memberships: [{ organizationName: "Sample Supply Co. (test)", role: "admin" }]
        },
        {
          email: "dana@example-works.test",
          name: "Dana Whitfield",
          memberships: [
            { organizationName: "Example Works (test)", role: "admin" },
            { organizationName: "Sample Supply Co. (test)", role: "viewer" }
          ]
        }
      ])
    })
  )

  it.effect("a member reads the people of their own organization only", () =>
    Effect.gen(function* () {
      const members = yield* membersOfActor().pipe(as(elena))
      expect(A.map(members, (member) => member.name)).toEqual(["Elena Sokolova", "Dana Whitfield"])
    })
  )
})
