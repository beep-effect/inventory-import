/**
 * What a page loaded again just after a press on Import finds out of that press, and when it says so. The page asks
 * what became of the press by the id its tab kept; it says the press lost only once the request can no longer be on
 * its way, and it never sends a press.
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
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { PressStanding } from "@inventory/catalog-contract/Import/values/PressStanding.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { MemberRef } from "@inventory/catalog-web/Draft/values/MemberRef.value"
import { importViewOf } from "@inventory/catalog-web/Import/ImportView.atoms"
import { followPressOf, keepPress, pressBeforeOf } from "@inventory/catalog-web/Import/PressBefore.atoms"
import { pressKey } from "@inventory/catalog-web/Import/PressBefore.rules"
import type { PressFound } from "@inventory/catalog-web/Import/values/PressFound.value"
import { settle } from "@inventory/client/TestWorld"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { importNo, registryOnTestClock, registryStart, viewAt } from "../support/catalog.ts"
import { memberOf, memberStart, sessionStandIn } from "../support/session.ts"
import { installTabStorage } from "../support/tabStorage.ts"

const id = importNo(97)
const commandId = ConfirmId.make("3f0c9a52-6a0e-4b7e-9a51-0d1f6b1f7c11")
const actor = MemberRef.make({ organizationId: OrganizationId.make("org_prairie"), id: MemberId.make("mem_dana") })
const key = pressKey({ actor, id })
const unread = Effect.fail(StorageUnavailable.make({ during: "Read" }))

type Server = {
  readonly press: MutableRef.MutableRef<Effect.Effect<PressStanding, StorageUnavailable>>
  readonly view: Deferred.Deferred<ImportView>
  readonly later: MutableRef.MutableRef<O.Option<ImportView>>
  readonly asked: MutableRef.MutableRef<number>
}

type Page = Server & {
  readonly registry: AtomRegistry.AtomRegistry
  readonly kept: () => string | null
  readonly found: () => O.Option<PressFound>
}

/** A page loaded with the press its tab kept from before; the import's first read does not answer until it is told to. */
const loadedAgain = Effect.fnUntraced(function* (): Effect.fn.Return<Page, never, Scope.Scope> {
  const { storage } = yield* installTabStorage()
  storage.setItem(key, commandId)
  const session = sessionStandIn(memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" }))
  const press = MutableRef.make<Effect.Effect<PressStanding, StorageUnavailable>>(Effect.succeed("NotReceived"))
  const view = yield* Deferred.make<ImportView>()
  const later = MutableRef.make(O.none<ImportView>())
  const asked = MutableRef.make(0)
  const registry = yield* registryOnTestClock({
    ...registryStart,
    endpoints: {
      imports: {
        get: () =>
          Effect.suspend(() =>
            later.pipe(MutableRef.get, O.match({ onNone: () => Deferred.await(view), onSome: Effect.succeed }))
          ),
        press: ({ params }: { readonly params: { readonly commandId: ConfirmId } }) =>
          Effect.suspend(() => {
            if (params.commandId === commandId) MutableRef.update(asked, Num.increment)
            return MutableRef.get(press)
          })
      }
    },
    signedIn: O.some(session.signedIn),
    asked: O.some(session.asked)
  })
  registry.mount(followPressOf(id))
  registry.mount(pressBeforeOf(id))
  yield* settle
  return {
    registry,
    press,
    view,
    later,
    asked,
    kept: () => storage.getItem(key),
    found: () => registry.get(pressBeforeOf(id))
  }
})

/** The import's first read answers. */
const read = (of: { readonly page: Page; readonly answer: ImportView }) =>
  Deferred.succeed(of.page.view, of.answer).pipe(Effect.andThen(settle))
const open = viewAt({ id, change: 1, result: O.none() })
const imported = viewAt({ id, change: 2, status: "Imported", result: O.none() })

describe("a press made before the page was loaded again", () => {
  it.effect(
    "is said lost only once its request can no longer arrive",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain()
      yield* read({ page: t, answer: open })
      expect(t.found()).toEqual(O.some("Checking"))
      yield* TestClock.adjust("33 seconds")
      expect(t.found()).toEqual(O.some("Checking"))
      yield* TestClock.adjust("4 seconds")
      expect(t.found()).toEqual(O.some("Lost"))
    })
  )

  it.effect(
    "is not said lost on an answer from before that, where the later ones do not come",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain()
      MutableRef.set(t.press, unread)
      yield* TestClock.adjust("2 minutes")
      expect(t.found()).toEqual(O.some("Checking"))
    })
  )

  it.effect(
    "is said to have arrived while the import's first read waits, and nothing more once it is read imported",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain()
      MutableRef.set(t.press, Effect.succeed("Sent"))
      yield* TestClock.adjust("2 seconds")
      expect([t.found(), t.kept()]).toEqual([O.some("Arrived"), commandId])
      yield* read({ page: t, answer: imported })
      expect([t.found(), t.kept()]).toEqual([O.none(), null])
      const asked = MutableRef.get(t.asked)
      yield* TestClock.adjust("2 minutes")
      expect(MutableRef.get(t.asked)).toBe(asked)
    })
  )

  it.effect(
    "is claimed neither way when it arrived and the import is still open long after",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain()
      MutableRef.set(t.press, Effect.succeed("Sent"))
      yield* read({ page: t, answer: open })
      yield* TestClock.adjust("37 seconds")
      expect(t.found()).toEqual(O.some("Unknown"))
    })
  )

  it.effect(
    "reads the import again by itself when the press is found recorded over an import read before it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain()
      yield* read({ page: t, answer: open })
      MutableRef.set(t.later, O.some(imported))
      MutableRef.set(t.press, Effect.succeed("Recorded"))
      yield* TestClock.adjust("2 seconds")
      const status = O.map(importViewOf(id).peek(t.registry), (view) => view.status)
      expect([status, t.found()]).toEqual([O.some("Imported"), O.none()])
    })
  )

  it.effect(
    "is said nothing more of once the person presses again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* loadedAgain()
      yield* TestClock.adjust("37 seconds")
      const again = ConfirmId.make("8d1f0b1e-6c2a-4f0e-8b39-5f2f9c0b7a22")
      keepPress({ registry: t.registry, id, commandId: again })
      yield* settle
      expect([t.found(), t.kept()]).toEqual([O.none(), again])
    })
  )
})
