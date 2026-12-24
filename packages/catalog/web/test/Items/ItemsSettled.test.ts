/**
 * When an open Items page asks for its rows again without the person doing anything: once for each import or take-back
 * of the organization that finished, whoever made it, as the count the model pushes says (`ItemsSettled`). The test
 * pushes the counts; which acts move the count, and that it moves only after the last item row is written, is proved
 * on the model itself (`packages/catalog/domain/test/ItemsSettled.api.test.ts`).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { ItemsSettledState } from "@inventory/catalog-domain/Import/ItemsSettled.view"
import { putConfirmed } from "@inventory/catalog-web/Import/Imports.runtime"
import { itemsPage } from "@inventory/catalog-web/Items/Items.atoms"
import { itemsSettledFollowed } from "@inventory/catalog-web/Items/ItemsSettled.atoms"
import { settle } from "@inventory/client/TestWorld"

import {
  importNo,
  itemsModelStart,
  itemsModelWith,
  registryOnTestClock,
  registryStart,
  viewAt
} from "../support/catalog.ts"
import { memberOf, memberStart } from "../support/session.ts"

vi.hoisted(() => {
  Object.assign(globalThis, {
    window: Object.assign(new EventTarget(), {
      location: { pathname: "/items", search: "" },
      history: { replaceState: () => undefined }
    })
  })
})

/** The connection the count is followed on, lost for good: the page opens the watch again by itself. */
const lostConnection = RpcClientError.RpcClientError.make({
  reason: RpcClientError.RpcClientDefect.make({
    message: "Live read ItemsSettled.watch lost its connection",
    cause: undefined
  })
})

/** Why a watch of the count ends. */
type Ending = NotPermitted | RpcClientError.RpcClientError

/**
 * Dana's Items page open in Prairie, on the test's clock. The model answers its rows and counts each time it is asked
 * (`reads`); the test pushes the count of finished imports, and ends the watch when it says so. `watched` holds the
 * organization of each watch the page opened.
 */
const itemsOnScreen = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly registry: AtomRegistry.AtomRegistry
    readonly reads: () => number
    readonly watched: () => ReadonlyArray<string>
    /** Tells the page that `settled` imports and take-backs have finished. */
    readonly told: (settled: number) => Effect.Effect<void>
    readonly ends: (why: Ending) => Effect.Effect<void>
    /** Leaves the Items page; `returns` opens it again. */
    readonly leaves: () => void
    readonly returns: () => void
  },
  never,
  Scope.Scope
> {
  const reads = MutableRef.make(0)
  const watched = MutableRef.make<ReadonlyArray<string>>([])
  // Each step is one thing the watch does: a count it is told, or the failure it ends in.
  const steps = yield* Queue.unbounded<Effect.Effect<number, Ending>>()
  const model = yield* itemsModelWith({
    ...itemsModelStart,
    page: () =>
      Effect.sync(() => {
        MutableRef.update(reads, Num.increment)
        return ItemPage.make({ data: [], pageCount: 0, total: 0 })
      }),
    settled: (organization) => {
      MutableRef.update(watched, (before) => [...before, organization])
      return Stream.fromQueue(steps).pipe(
        Stream.mapEffect((step) => step),
        Stream.map((settled) => ({ state: ItemsSettledState.make({ settled }), cursor: settled, position: null }))
      )
    }
  })
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: {},
    signedIn: O.some(Atom.make(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))),
    model: O.some(model),
    watchedOn: O.some(model)
  })
  registry.mount(itemsPage)
  const follow = () => registry.mount(itemsSettledFollowed)
  const following = MutableRef.make(follow())
  yield* settle
  return {
    registry,
    reads: () => MutableRef.get(reads),
    watched: () => MutableRef.get(watched),
    told: Effect.fnUntraced(function* (settled: number): Effect.fn.Return<void> {
      yield* Queue.offer(steps, Effect.succeed(settled))
      yield* settle
    }),
    ends: Effect.fnUntraced(function* (why: Ending): Effect.fn.Return<void> {
      yield* Queue.offer(steps, Effect.fail(why))
      yield* settle
    }),
    leaves: () => MutableRef.get(following)(),
    returns: () => {
      MutableRef.set(following, follow())
    }
  }
})

describe("an open Items page while its organization's imports finish", () => {
  it.effect(
    "follows the count of its own member's organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      expect(A.dedupe(t.watched())).toEqual(["org_prairie"])
    })
  )

  it.effect(
    "asks nothing more at the first count it is told: its rows are being read already",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      yield* t.told(4)
      expect(t.reads()).toBe(1)
    })
  )

  it.effect(
    "asks once for an import made elsewhere, and once more for its take-back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      yield* t.told(0)
      yield* t.told(1)
      expect(t.reads()).toBe(2)
      yield* t.told(2)
      expect(t.reads()).toBe(3)
    })
  )

  it.effect(
    "asks nothing when it is told the count it has",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      yield* t.told(1)
      yield* t.told(1)
      expect(t.reads()).toBe(1)
    })
  )
})

describe("an Items page that was not told every count", () => {
  it.effect(
    "asks once when it connects again after three imports it missed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      yield* t.told(1)
      yield* t.ends(lostConnection)
      const opened = t.watched().length
      expect(t.reads()).toBe(1)
      yield* TestClock.adjust("30 seconds")
      yield* settle
      expect(t.watched().length).toBeGreaterThan(opened)
      yield* t.told(4)
      expect(t.reads()).toBe(2)
    })
  )

  it.effect(
    "asks nothing when it connects again and nothing finished meanwhile",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      yield* t.told(1)
      yield* t.ends(lostConnection)
      const opened = t.watched().length
      yield* TestClock.adjust("30 seconds")
      yield* settle
      expect(t.watched().length).toBeGreaterThan(opened)
      yield* t.told(1)
      expect(t.reads()).toBe(1)
    })
  )

  it.effect(
    "asks once on return for an import that finished while the person was on another page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      yield* t.told(1)
      t.leaves()
      yield* settle
      yield* t.told(2)
      expect(t.reads()).toBe(1)
      t.returns()
      yield* settle
      expect(t.reads()).toBe(2)
    })
  )

  it.effect(
    "refused the count, asks nothing and does not open the watch again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      yield* t.ends(NotPermitted.make({ required: "viewer" }))
      const opened = t.watched().length
      expect(opened).toBeGreaterThan(0)
      yield* TestClock.adjust("30 seconds")
      yield* settle
      expect([t.reads(), t.watched().length]).toEqual([1, opened])
    })
  )
})

describe("the Items page after a confirm made in this tab", () => {
  it.effect(
    "is asked at the confirm, and once more when the count says its items are written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      yield* t.told(6)
      putConfirmed({ registry: t.registry, view: viewAt({ id: importNo(81), revision: 11, status: "Imported" }) })
      yield* settle
      expect(t.reads()).toBe(2)
      yield* t.told(7)
      expect(t.reads()).toBe(3)
    })
  )

  it.effect(
    "is asked once more at the first count it is told, which may hold that import already",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      putConfirmed({ registry: t.registry, view: viewAt({ id: importNo(82), revision: 11, status: "Imported" }) })
      yield* settle
      expect(t.reads()).toBe(2)
      yield* t.told(1)
      expect(t.reads()).toBe(3)
    })
  )

  it.effect(
    "of an import staged before the model, is asked at the confirm only",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* itemsOnScreen()
      putConfirmed({
        registry: t.registry,
        view: viewAt({ id: importNo(83), revision: 11, status: "Imported", legacyReview: true })
      })
      yield* settle
      yield* t.told(1)
      expect(t.reads()).toBe(2)
    })
  )
})
