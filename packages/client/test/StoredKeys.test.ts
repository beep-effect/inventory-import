/**
 * The names this package keeps things under in the browser, and the text kept there, written out byte for byte. The
 * rule that would hurt if wrong: a file moved or split with one of these changed orphans what a person's browser
 * already keeps (the tab's id, and with it the decisions kept for that tab), or makes another tab miss its lock.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, vi } from "vitest"

import { browserStorage } from "@beep/browser/Storage"

import { serverAnswered } from "@inventory/client/Connection.browser"
import type { LockAsked } from "@inventory/client/Locks.browser"
import { thisTab } from "@inventory/client/Tab.atoms"
import { lockOf, takingOf } from "@inventory/client/Tab.rules"

import { settle } from "./TestWorld.fixture"

// The names of the locks asked for, in order: every one is granted.
const asked = vi.hoisted(() => ({ names: Array<string>() }))
vi.mock("@inventory/client/Locks.browser", () => ({
  holdLock: (lock: LockAsked) =>
    Effect.sync(() => {
      asked.names.push(lock.name)
      return true
    }),
  waitForLock: (lock: LockAsked) =>
    Effect.sync(() => {
      asked.names.push(lock.name)
    })
}))

/** A storage that keeps what it is given in `kept`, as the browser's does. */
const storageOf = (kept: Record<string, string>): Storage => ({
  getItem: (key: string) => O.match(R.get(kept, key), { onNone: () => null, onSome: (value) => value }),
  setItem: (key: string, value: string) => {
    kept[key] = value
  },
  removeItem: (key: string) => {
    delete kept[key]
  },
  key: (index: number) => O.match(A.get(R.keys(kept), index), { onNone: () => null, onSome: (key) => key }),
  get length() {
    return R.size(kept)
  },
  clear: () => undefined
})

/** A tab whose own storage keeps `tab`, with locks or without. */
const openTab = (opened: { readonly tab: Record<string, string>; readonly locks: boolean }) => {
  vi.stubGlobal("window", { sessionStorage: storageOf(opened.tab) })
  vi.stubGlobal("navigator", opened.locks ? { locks: {} } : {})
}

const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

afterEach(() => {
  vi.unstubAllGlobals()
  asked.names.length = 0
})

describe("the browser's storage", () => {
  it("keeps the key and the text as given: no prefix, no encoding", () => {
    const kept: Record<string, string> = R.empty<string, string>()
    const storage = browserStorage(() => storageOf(kept))
    storage.write("inventory:tab", "6f1c2d3e-0a4b-4c5d-8e6f-7a8b9c0d1e2f")
    storage.write("signed-in", "yes")
    expect(kept).toEqual({ "inventory:tab": "6f1c2d3e-0a4b-4c5d-8e6f-7a8b9c0d1e2f", "signed-in": "yes" })
    expect(storage.read("inventory:tab")).toEqual(O.some("6f1c2d3e-0a4b-4c5d-8e6f-7a8b9c0d1e2f"))
  })
})

describe("the tab's id, kept under inventory:tab in the tab's own storage", () => {
  it("is read back as the text kept there, as it was kept", () => {
    openTab({ tab: { "inventory:tab": "6f1c2d3e-0a4b-4c5d-8e6f-7a8b9c0d1e2f" }, locks: false })
    const registry = AtomRegistry.make()
    expect(registry.get(thisTab)).toEqual(O.some("6f1c2d3e-0a4b-4c5d-8e6f-7a8b9c0d1e2f"))
    registry.dispose()
  })

  it("reads a kept text that is no v4 UUID as no id, and writes a new one over it", () => {
    // The tab has only ever written v4 UUIDs here: any other text is no id it made.
    const tab: Record<string, string> = { "inventory:tab": "tab-1" }
    openTab({ tab, locks: false })
    const registry = AtomRegistry.make()
    const id = registry.get(thisTab)
    expect(tab["inventory:tab"]).toMatch(uuidV4)
    expect(id).toEqual(O.some(tab["inventory:tab"]))
    registry.dispose()
  })

  it("is a new UUID v4 written as plain text when nothing was kept, under that one key", () => {
    const tab: Record<string, string> = R.empty<string, string>()
    openTab({ tab, locks: false })
    const registry = AtomRegistry.make()
    const id = registry.get(thisTab)
    expect(R.keys(tab)).toEqual(["inventory:tab"])
    expect(tab["inventory:tab"]).toMatch(uuidV4)
    expect(id).toEqual(O.some(tab["inventory:tab"]))
    registry.dispose()
  })
})

describe("the tab's locks", () => {
  it("are named inventory-tab: and inventory-taking: with the tab's id", () => {
    expect(lockOf("6f1c")).toBe("inventory-tab:6f1c")
    expect(takingOf("6f1c")).toBe("inventory-taking:6f1c")
  })

  it.live(
    "are asked for under those names by the tab, its own lock first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      openTab({ tab: { "inventory:tab": "6f1c2d3e-0a4b-4c5d-8e6f-7a8b9c0d1e2f" }, locks: true })
      const registry = AtomRegistry.make()
      registry.mount(thisTab)
      yield* settle
      expect(registry.get(thisTab)).toEqual(O.some("6f1c2d3e-0a4b-4c5d-8e6f-7a8b9c0d1e2f"))
      expect(asked.names).toEqual([
        "inventory-tab:6f1c2d3e-0a4b-4c5d-8e6f-7a8b9c0d1e2f",
        "inventory-taking:6f1c2d3e-0a4b-4c5d-8e6f-7a8b9c0d1e2f"
      ])
      registry.dispose()
    })
  )
})

describe("the server answered", () => {
  it("is said on the window as the event inventory:server-answered", () => {
    const window = new EventTarget()
    vi.stubGlobal("window", window)
    const heard = Array<string>()
    window.addEventListener("inventory:server-answered", (event) => heard.push(event.type))
    serverAnswered(200)
    expect(heard).toEqual(["inventory:server-answered"])
  })
})
