/**
 * A live read of an import the model refuses asks who is signed in, once per refusal, and stays ended: somebody else or
 * nobody leaves the page, the same member goes on with nothing more pushed, and a read refused again asks again. A
 * read that failed any other way asks nothing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"

import { vi } from "vitest"

import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { notThere } from "@inventory/catalog-domain/Import/ImportReader.rules"
import { askedWhenRefused, readerRefused } from "@inventory/catalog-web/Import/ReaderRefused.runtime"
import { followItemsLeaving } from "@inventory/catalog-web/Items/ItemsArrival.atoms"
import { memberKey } from "@inventory/client/Member.atoms"
import { settle } from "@inventory/client/TestWorld"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import type { Member } from "@inventory/kernel/Member"

import {
  importNo,
  itemsModelStart,
  itemsModelWith,
  registryOnTestClock,
  registryStart,
  viewAt
} from "../support/catalog.ts"
import { memberOf, memberStart, sessionStandIn } from "../support/session.ts"

vi.hoisted(() => {
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), {
      location: { pathname: "/items", search: "" },
      history: { replaceState: () => undefined }
    })
  })
})

/** Dana, a member of Prairie: who every page here is opened for. */
const dana = memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" })

/** A member's acts and history refused: the reader is not a member of the import's organization. */
const notAMember = NotPermitted.make({ required: "viewer" })

/** The read's connection lost: not a refusal. */
const lostConnection = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({
    message: "Live read ImportStatus.watch lost its connection",
    cause: undefined
  })
})

/** The session refusing a call: asked about by the model's own atoms, not by this rule. */
const nobody = NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })

describe("whether a live read's failure is the model refusing its reader", () => {
  it("the view's and the streams' refusals are; a lost connection and a session refusal are not", () => {
    expect([
      readerRefused(notThere),
      readerRefused(notAMember),
      readerRefused(lostConnection),
      readerRefused(nobody)
    ]).toEqual([true, true, false, false])
  })
})

/** Dana's page on the test's clock, with no model behind it: the session is counted and answered by the test. */
const page = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly session: ReturnType<typeof sessionStandIn>
    /** A live read on this page that ends in `error`: what it failed with, if it failed. */
    readonly endedIn: (error: unknown) => Effect.Effect<O.Option<unknown>>
  },
  never,
  Scope.Scope
> {
  const session = sessionStandIn(dana)
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: {},
    signedIn: O.some(session.signedIn),
    asked: O.some(session.asked)
  })
  registry.mount(memberKey)
  yield* settle
  return {
    session,
    endedIn: (error) =>
      Stream.fail(error).pipe(
        askedWhenRefused,
        Stream.runDrain,
        Effect.match({ onFailure: (failure) => O.some(failure), onSuccess: () => O.none() }),
        Effect.provideService(AtomRegistry.AtomRegistry, registry)
      )
  }
})

describe("a live read of an import that ends in a failure", () => {
  it.effect(
    "refused by the view: who is signed in is asked once, and the refusal stays the read's failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* page()
      const failure = yield* t.endedIn(notThere)
      yield* settle
      expect([failure, t.session.times()]).toEqual([O.some(notThere), 1])
    })
  )

  it.effect(
    "refused by the acts' stream: who is signed in is asked once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* page()
      const failure = yield* t.endedIn(notAMember)
      yield* settle
      expect([failure, t.session.times()]).toEqual([O.some(notAMember), 1])
    })
  )

  it.effect(
    "two reads refused while the session is being asked: asked once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* page()
      yield* t.endedIn(notThere)
      yield* settle
      yield* t.endedIn(notAMember)
      yield* settle
      expect(t.session.times()).toBe(1)
    })
  )

  it.effect(
    "a lost connection, or a session refusal: this rule asks nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* page()
      const lost = yield* t.endedIn(lostConnection)
      const unsigned = yield* t.endedIn(nobody)
      yield* settle
      expect([lost, unsigned, t.session.times(), t.session.left.times]).toEqual([
        O.some(lostConnection),
        O.some(nobody),
        0,
        0
      ])
    })
  )

  it.effect(
    "refused where no page reads it: nothing is asked and the refusal is the failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const failure = yield* Stream.fail(notThere).pipe(
        askedWhenRefused,
        Stream.runDrain,
        Effect.match({ onFailure: (refused) => O.some(refused), onSuccess: () => O.none() })
      )
      expect(failure).toEqual(O.some(notThere))
    })
  )
})

/**
 * Dana sees the pending take-back before removal. The model then refuses the watch and any later attempt to open it.
 */
const removedWhileFollowing = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly session: ReturnType<typeof sessionStandIn>
    readonly registry: AtomRegistry.AtomRegistry
    readonly opened: MutableRef.MutableRef<number>
    readonly follow: () => void
    readonly remove: Effect.Effect<void>
  },
  never,
  Scope.Scope
> {
  const session = sessionStandIn(dana)
  const opened = MutableRef.make(0)
  const removed = yield* Deferred.make<void>()
  const state = ImportState.Open.make({
    organizationId: "org_prairie",
    rows: 3,
    columns: "sku=A",
    changes: 3,
    tookBackAt: 3
  })
  const model = yield* itemsModelWith({
    ...itemsModelStart,
    status: () => {
      MutableRef.update(opened, Num.increment)
      if (MutableRef.get(opened) > 1) return Stream.fail(notThere)
      return Stream.succeed({ state, cursor: 1, position: null }).pipe(
        Stream.concat(Stream.fromEffect(Deferred.await(removed).pipe(Effect.andThen(Effect.fail(notThere)))))
      )
    }
  })
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: {},
    signedIn: O.some(session.signedIn),
    asked: O.some(session.asked),
    model: O.some(model),
    watchedOn: O.some(model)
  })
  registry.mount(memberKey)
  yield* settle
  const view = viewAt({ id: importNo(91), revision: 12, status: "TakenBack" })
  return {
    session,
    registry,
    opened,
    remove: Deferred.succeed(removed, undefined).pipe(Effect.asVoid),
    follow: () => followItemsLeaving({ registry, view })
  }
})

describe("a removed person's page that follows an import's status", () => {
  it.effect.each([
    { who: "nobody", next: O.none<Member>() },
    { who: "another person", next: memberOf({ ...memberStart, account: "mem_marcus", id: "mem_marcus" }) },
    {
      who: "Dana in an organization chosen in another tab",
      next: memberOf({ account: "mem_dana", id: "mem_dana_northline", organization: "org_northline" })
    }
  ])(
    "asks once on refusal and leaves without reopening the watch when the session names $who",
    Effect.fnUntraced(function* ({ next }): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* removedWhileFollowing()
      const first = t.registry.get(memberKey)
      t.follow()
      yield* settle
      expect([t.session.times(), t.session.left.times]).toEqual([0, 0])
      yield* t.remove
      yield* settle
      const opened = MutableRef.get(t.opened)
      expect(opened).toBeGreaterThan(0)
      expect([t.session.times(), t.session.left.times]).toEqual([1, 0])
      yield* t.session.answer(next)
      yield* settle
      expect([t.session.times(), t.session.left.times]).toEqual([1, 1])
      expect(t.registry.get(memberKey)).toEqual(first)
      expect(MutableRef.get(t.opened)).toBe(opened)
    })
  )

  it.effect(
    "answered as the same member: the page stays, the watch is not opened again, and a watch refused again asks again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* removedWhileFollowing()
      t.follow()
      yield* settle
      expect(t.session.times()).toBe(0)
      yield* t.remove
      yield* settle
      const openedFirst = MutableRef.get(t.opened)
      yield* t.session.answer(dana)
      yield* settle
      // The session still names the member: nothing reopens the refused watch, and nobody is asked again by itself.
      expect([MutableRef.get(t.opened), t.session.times(), t.session.left.times]).toEqual([openedFirst, 1, 0])
      t.follow()
      yield* settle
      expect(MutableRef.get(t.opened)).toBeGreaterThan(openedFirst)
      expect([t.session.times(), t.session.left.times]).toEqual([2, 0])
      yield* t.session.answer(O.none())
      yield* settle
      expect(t.session.left.times).toBe(1)
    })
  )
})
