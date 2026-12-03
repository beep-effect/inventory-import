/**
 * The tests' page of who is signed in leaves the page where the app would: the person's own switch is their own account
 * in the organization they chose, and the choice is over with the next answer, whatever it is. Anything else that is
 * not the member the page has leaves it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { memberKey } from "@inventory/client/Member.atoms"
import { settle } from "@inventory/client/TestWorld"
import { MemberKey } from "@inventory/kernel/Member"

import { registryOnTestClock, registryStart } from "../support/catalog.ts"
import { memberOf, memberStart, sessionStandIn } from "../support/session.ts"

interface SignedInPage {
  readonly session: ReturnType<typeof sessionStandIn>
  readonly registry: AtomRegistry.AtomRegistry
  readonly ask: () => void
  readonly who: () => O.Option<MemberKey>
}

/** Dana's page, in Prairie, on the test's clock, and how to ask who is signed in again. */
const page = Effect.fnUntraced(function* (): Effect.fn.Return<SignedInPage, never, Scope.Scope> {
  const session = sessionStandIn(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: {},
    signedIn: O.some(session.signedIn),
    asked: O.some(session.asked)
  })
  registry.mount(memberKey)
  yield* settle
  const ask = () => registry.refresh(session.signedIn)
  return { session, registry, ask, who: () => registry.get(memberKey) }
})

const danaInNorthline = memberOf({
  ...memberStart,
  id: "mem_dana_northline",
  organization: "org_northline",
  account: "mem_dana"
})
const marcusInNorthline = memberOf({
  ...memberStart,
  id: "mem_marcus_northline",
  organization: "org_northline",
  account: "mem_marcus"
})

describe("the person's own switch, as the tests' page has it", () => {
  it.effect(
    "is her own account in the organization she chose: the page goes on, as her member there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* page()
      t.session.choose("org_northline")
      t.ask()
      yield* settle
      yield* t.session.answer(danaInNorthline)
      yield* settle
      expect([t.session.left.times, t.who()]).toEqual([0, O.some(MemberKey.make("mem_dana_northline/org_northline"))])
    })
  )

  it.effect(
    "answered for another account in that organization: the page is left",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* page()
      t.session.choose("org_northline")
      t.ask()
      yield* settle
      yield* t.session.answer(marcusInNorthline)
      yield* settle
      expect([t.session.left.times, t.who()]).toEqual([1, O.some(MemberKey.make("mem_dana/org_prairie"))])
    })
  )

  it.effect(
    "is over with the answer it got: somebody else there later leaves the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* page()
      t.session.choose("org_northline")
      t.ask()
      yield* settle
      yield* t.session.answer(danaInNorthline)
      yield* settle
      expect([t.session.left.times, t.who()]).toEqual([0, O.some(MemberKey.make("mem_dana_northline/org_northline"))])
      t.ask()
      yield* settle
      yield* t.session.answer(marcusInNorthline)
      yield* settle
      expect(t.session.left.times).toBe(1)
    })
  )

  it.effect(
    "is over with any answer: one for the member she had ends it, and the next in Northline is not hers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* page()
      t.session.choose("org_northline")
      t.ask()
      yield* settle
      yield* t.session.answer(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
      yield* settle
      expect([t.session.left.times, t.who()]).toEqual([0, O.some(MemberKey.make("mem_dana/org_prairie"))])
      t.ask()
      yield* settle
      yield* t.session.answer(danaInNorthline)
      yield* settle
      expect(t.session.left.times).toBe(1)
    })
  )
})
