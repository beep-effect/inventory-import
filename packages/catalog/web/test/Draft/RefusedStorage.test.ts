/**
 * A browser that refuses its storage (a private window refuses even to hand it over; a full disk or blocked site data
 * refuses every call) costs the catalog's screens only what was to be kept, never the page. The rule that would hurt
 * if wrong: a refusal that reached the screen as a throw would break the import's review and the table assistant for
 * that person. Each reader answers as it does with nothing kept, and each writer keeps nothing, without a word.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as Scope from "effect/Scope"
import * as Atom from "effect/reactivity/Atom"

import { onTestFinished, vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import { emptyConversation } from "@inventory/catalog-web/Assistant/values/Conversation.value"
import { takeUpGoneTabs } from "@inventory/catalog-web/Draft/Draft.runtime"
import { askBeforeLeaving } from "@inventory/catalog-web/Draft/Leaving.atoms"
import { MemberRef } from "@inventory/catalog-web/Draft/values/MemberRef.value"
import { notices } from "@inventory/catalog-web/Notices/Notices.atoms"
import { leaveTakenUp } from "@inventory/catalog-web/Notices/Notices.runtime"

import { readConversation, writeConversation } from "../../src/Assistant/Conversation.browser.ts"
import { importId, registryFor, registryStart } from "../support/catalog.ts"
import { memberOf, memberStart } from "../support/session.ts"

const refused = (): never => throwInTest(new DOMException("The operation is insecure.", "SecurityError"))

/** A storage the browser hands over, every call of which it refuses. */
const refusing = {
  getItem: refused,
  setItem: refused,
  removeItem: refused,
  key: refused,
  clear: refused,
  get length(): number {
    return refused()
  }
}

/** The two refusals: the storage itself (a private window), and each call on it (a full disk, blocked site data). */
const windows = [
  ["the storage itself is refused", { storage: refused }],
  ["each call on the storage is refused", { storage: () => refusing }]
] as const

/** A stand-in for the event the browser sends as the page is about to be left. */
type Leaving = { readonly preventDefault: () => void }

/**
 * Stands in a window whose storage is `storage`, and answers how to leave it: each "beforeunload" listener the page
 * added and has not removed is handed the event, and the count of them is said.
 */
const inWindow = (storage: () => unknown): ((event: Leaving) => number) => {
  const unloads: Array<(event: Leaving) => void> = []
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage")
  onTestFinished(() => {
    if (P.isUndefined(descriptor)) Reflect.deleteProperty(globalThis, "localStorage")
    else Object.defineProperty(globalThis, "localStorage", descriptor)
    vi.unstubAllGlobals()
    expect(Object.getOwnPropertyDescriptor(globalThis, "localStorage")).toEqual(descriptor)
  })
  vi.stubGlobal("window", {
    get localStorage() {
      return storage()
    },
    get sessionStorage() {
      return storage()
    },
    location: { pathname: "/", search: "" },
    addEventListener: (name: string, listener: (event: Leaving) => void) => {
      if (name === "beforeunload") unloads.push(listener)
    },
    removeEventListener: (name: string, listener: (event: Leaving) => void) => {
      if (name !== "beforeunload") return
      O.map(
        A.findFirstIndex(unloads, (added) => added === listener),
        (at) => unloads.splice(at, 1)
      )
    }
  })
  // The conversation reads the global `localStorage`, the same storage under its other name.
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: storage })
  // No locks: the tab's id is its own at once, so what reads the storage under it runs.
  vi.stubGlobal("navigator", {})
  return (event) => {
    for (const listener of unloads) listener(event)
    return unloads.length
  }
}

const dana = memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" })

describe.each(windows)("when %s", (_, { storage }) => {
  it("the table assistant's conversation starts empty, and a write is dropped", () => {
    inWindow(storage)
    expect(readConversation("assistant")).toEqual(emptyConversation)
    expect(() => writeConversation("assistant", emptyConversation)).not.toThrow()
  })

  it.live(
    "no gone tab's rows are taken up, and the question before leaving counts none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const leave = inWindow(storage)
      const registry = yield* registryFor({
        ...registryStart,
        endpoints: {},
        signedIn: dana.pipe((who) => Atom.make(who), O.some)
      })
      const taken: Array<unknown> = []
      takeUpGoneTabs({ registry, id: importId, take: (kept) => taken.push(kept) })
      expect(taken).toEqual([])
      registry.mount(askBeforeLeaving)
      // The page is left with nothing unsent: the question is asked by its listener, and it does not ask.
      const preventDefault = vi.fn()
      expect(leave({ preventDefault })).toBe(1)
      expect(preventDefault).not.toHaveBeenCalled()
    })
  )

  it.live(
    "a notice for another tab is not kept, and this tab's notices are none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      inWindow(storage)
      const registry = yield* registryFor({
        ...registryStart,
        endpoints: {},
        signedIn: dana.pipe((who) => Atom.make(who), O.some)
      })
      const expectedSome1 = dana
      assertTrue(O.isSome(expectedSome1), "expected dana")
      const of = expectedSome1.value
      leaveTakenUp({
        registry,
        of: MemberRef.of(of),
        tab: "other-tab",
        from: { id: importId, fileName: O.none() },
        rows: ["r1"],
        named: false
      })
      expect(registry.get(notices)).toEqual([])
    })
  )
})
