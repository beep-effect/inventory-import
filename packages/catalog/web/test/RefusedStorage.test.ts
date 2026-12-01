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
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as Scope from "effect/Scope"
import * as Atom from "effect/reactivity/Atom"

import { onTestFinished, vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import { emptyConversation, readConversation, writeConversation } from "@inventory/catalog-web/Conversation"

import { askBeforeLeaving, takeUpGoneTabs } from "../src/Draft.atoms.ts"
import { MemberRef } from "../src/Draft.state.ts"
import { notices } from "../src/Notices/Notices.atoms.ts"
import { leaveTakenUp } from "../src/Notices/Notices.runtime.ts"
import { importId, registryFor, registryStart } from "./support/catalog.ts"
import { memberOf, memberStart } from "./support/session.ts"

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

const inWindow = (storage: () => unknown) => {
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
    addEventListener: () => undefined,
    removeEventListener: () => undefined
  })
  // The conversation reads the global `localStorage`, the same storage under its other name.
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: storage })
  // No locks: the tab's id is its own at once, so what reads the storage under it runs.
  vi.stubGlobal("navigator", {})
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
      inWindow(storage)
      const registry = yield* registryFor({
        ...registryStart,
        endpoints: {},
        signedIn: dana.pipe((who) => Atom.make(who), O.some)
      })
      const taken: Array<unknown> = []
      takeUpGoneTabs({ registry, id: importId, take: (kept) => taken.push(kept) })
      expect(taken).toEqual([])
      expect(() => registry.get(askBeforeLeaving)).not.toThrow()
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
