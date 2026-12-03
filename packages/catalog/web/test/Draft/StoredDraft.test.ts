/**
 * Where one import's draft keeps what the person did in this browser, pinned byte for byte: the key of a tab's waiting
 * rows, the key an older page kept them under for every tab, the key of the take-backs a member dismissed, the key of
 * the review's saved progress, and the name of the lock a tab claims before it takes up another tab's rows. A key that
 * changes leaves what was kept under the old one behind, and the person's rows are lost without a word.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { beforeEach, vi } from "vitest"

import { decisionFromFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { dismissalsKey } from "@inventory/catalog-web/Draft/Dismissals.rules"
import { takeBackDismissalsOf } from "@inventory/catalog-web/Draft/Draft.atoms"
import { claimDraft, keepWaiting, keptWaiting, takeUpGoneTabs } from "@inventory/catalog-web/Draft/Draft.runtime"
import { MemberRef } from "@inventory/catalog-web/Draft/values/MemberRef.value"
import { Side } from "@inventory/catalog-web/Draft/values/Side.value"
import { Waiting } from "@inventory/catalog-web/Draft/values/Waiting.value"
import { reviewUntickedOf } from "@inventory/catalog-web/Review/ReviewDraft.atoms"
import { thisTab } from "@inventory/client/Tab.atoms"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { StorageTwin } from "@inventory/ui/StorageTwin"

import { importId, registryFor, registryStart } from "../support/catalog.ts"
import { memberOf, memberStart } from "../support/session.ts"

// The browser: the storage every tab shares, this tab's own (its id is "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f"), and its locks, which a test turns
// on. The locks give every lock asked for but a take-up's claim, which they refuse: what is claimed is only named.
// No real wait: the fibers are given turns until what the test waits for has happened, and no more than a
// thousand, so a wait that never ends fails on the line below it and not on the test's time.
const until = (done: () => boolean): Effect.Effect<void> => Effect.repeat(Effect.yieldNow, { until: done, times: 1000 })

const browser = vi.hoisted(() => {
  const kept: Record<string, string> = {}
  const tab: Record<string, string> = { "inventory:tab": "0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f" }
  const asked: Array<string> = []
  const navigator: Record<string, unknown> = {}
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: navigator })
  Object.assign(globalThis, {
    window: {
      location: { pathname: "/", search: "" },
      localStorage: {
        getItem: (key: string) => StorageTwin.getItem(kept, key),
        setItem: (key: string, value: string) => {
          kept[key] = value
        },
        removeItem: (key: string) => {
          delete kept[key]
        },
        key: (index: number) => {
          let at = 0
          for (const key in kept) {
            if (at === index) return key
            at += 1
          }
          return null
        },
        get length() {
          let count = 0
          for (const _key in kept) count += 1
          return count
        }
      },
      sessionStorage: {
        getItem: (key: string) => StorageTwin.getItem(tab, key),
        setItem: (key: string, value: string) => {
          tab[key] = value
        }
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined
    }
  })
  return { kept, asked, navigator }
})

// The browser's locks, made once the imports are in: `dual` is not there yet while `browser` is hoisted. The app's
// Web Locks edge (`holdLock`) always asks with all three values, so the data-first form is what runs.
const locks = {
  request: dual<
    (_options: unknown, callback: (lock: { readonly name: string } | null) => unknown) => (name: string) => unknown,
    (name: string, _options: unknown, callback: (lock: { readonly name: string } | null) => unknown) => unknown
  >(3, (name: string, _options: unknown, callback: (lock: { readonly name: string } | null) => unknown) => {
    browser.asked.push(name)
    return callback(Str.startsWith("inventory-kept:")(name) ? null : { name })
  })
}

const out = decisionFromFlags({ out: true })
const dana = memberOf({ ...memberStart, account: "mem_dana", id: "mem_dana" })

/** A page of the app for Dana, on a browser that kept nothing yet. */
const page = Effect.fnUntraced(function* (): Effect.fn.Return<AtomRegistry.AtomRegistry, never, Scope.Scope> {
  return yield* registryFor({ ...registryStart, endpoints: {}, signedIn: dana.pipe((who) => Atom.make(who), O.some) })
})

const waiting = Waiting.make({
  rows: {
    "row-1": Side.make({ decision: O.some(out), madeOn: 4, here: true, overtaken: false, refused: O.none() })
  },
  lines: {},
  confirms: O.some(0),
  leftOver: O.none()
})
const waitingText =
  `{"waits":{"row-1":{"decision":{"out":true},"madeOn":4,"seen":[null],"here":true,"overtaken":false,` +
  `"refused":null}},"lines":{},"confirms":0,"leftOver":false,"rows":{},"madeOn":{},"fileName":"items_messy.csv"}`

// The import of `importId`, 00000000-0000-4000-8000-000000000001, escaped in the last part of each key.
const ownKey =
  "progress:v1:org_prairie:mem_dana:import%3A00000000-0000-4000-8000-000000000001%3Awaiting%3A0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f"
const goneKey = "progress:v1:org_prairie:mem_dana:import%3A00000000-0000-4000-8000-000000000001%3Awaiting%3Atab-gone"
const olderKey = "progress:v1:org_prairie:mem_dana:import%3A00000000-0000-4000-8000-000000000001%3Awaiting"

beforeEach(() => {
  for (const key of R.keys(browser.kept)) delete browser.kept[key]
})

describe("one tab's waiting rows", () => {
  it.live(
    "are kept under the member's scope, then import:<id>:waiting:<tab>",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const registry = yield* page()
      claimDraft({ registry, id: importId })
      expect(keptWaiting({ registry, id: importId })).toEqual(O.none())
      keepWaiting({ registry, id: importId, waits: O.some(waiting), fileName: O.some("items_messy.csv") })
      expect(browser.kept).toEqual({ [ownKey]: waitingText })
    })
  )

  it.live(
    "kept under that key, are what the tab reads back after a reload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const registry = yield* page()
      browser.kept[ownKey] = waitingText
      expect(keptWaiting({ registry, id: importId })).toEqual(O.some(waiting))
    })
  )
})

describe("rows another page kept", () => {
  it.live(
    "under the older key with no tab, are taken up where the browser has no locks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const registry = yield* page()
      browser.kept[olderKey] = waitingText
      browser.kept[goneKey] = waitingText
      const taken: Array<Waiting> = []
      takeUpGoneTabs({ registry, id: importId, take: (kept) => taken.push(kept) })
      // Without locks no tab can be told gone: only the older page's entry is taken, and erased.
      expect(taken).toEqual([waiting])
      expect(R.keys(browser.kept)).toEqual([goneKey])
    })
  )

  it.live(
    "under another tab's key, are claimed by a lock named inventory-kept: and the key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          delete browser.navigator["locks"]
        })
      )
      browser.navigator["locks"] = locks
      browser.asked.length = 0
      const registry = yield* page()
      // The tab's id is its own once it holds its lock.
      expect(registry.get(thisTab)).toEqual(O.none())
      browser.kept[goneKey] = waitingText
      yield* until(() => O.isSome(registry.get(thisTab)))
      takeUpGoneTabs({ registry, id: importId, take: () => undefined })
      yield* until(() => A.some(browser.asked, Str.startsWith("inventory-kept:")))
      expect(A.filter(browser.asked, Str.startsWith("inventory-kept:"))).toEqual([
        "inventory-kept:progress:v1:org_prairie:mem_dana:import%3A00000000-0000-4000-8000-000000000001%3Awaiting%3Atab-gone"
      ])
      expect(registry.get(thisTab)).toEqual(O.some("0c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f"))
    })
  )
})

describe("the take-backs a member dismissed", () => {
  it.live(
    "are kept under import:<id>:takenBack, as a bare list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const key = dismissalsKey({
        actor: MemberRef.make({ organizationId: OrganizationId.make("org_prairie"), id: MemberId.make("mem_dana") }),
        id: importId
      })
      expect(key).toBe("progress:v1:org_prairie:mem_dana:import%3A00000000-0000-4000-8000-000000000001%3AtakenBack")
      const registry = yield* page()
      registry.set(takeBackDismissalsOf(key), O.some(["4:unitCost:accept"]))
      expect(browser.kept).toEqual({ [key]: `["4:unitCost:accept"]` })
    })
  )

  it.live(
    "kept as a bare list, are read back after a reload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const key = "progress:v1:org_prairie:mem_dana:import%3A00000000-0000-4000-8000-000000000001%3AtakenBack"
      const registry = yield* page()
      browser.kept[key] = `["4:unitCost:accept"]`
      expect(registry.get(takeBackDismissalsOf(key))).toEqual(O.some(["4:unitCost:accept"]))
    })
  )
})

describe("the review's saved progress", () => {
  it.live(
    "is kept under import:<id> and restored after a reload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const unticked = { "group-1": ["row-1"] }
      yield* Effect.scoped(
        Effect.gen(function* () {
          const registry = yield* page()
          registry.set(reviewUntickedOf(importId)(0), unticked)
        })
      )
      expect(R.keys(browser.kept)).toEqual([
        "progress:v1:org_prairie:mem_dana:import%3A00000000-0000-4000-8000-000000000001"
      ])
      const reopened = yield* page()
      expect(reopened.get(reviewUntickedOf(importId)(0))).toEqual(unticked)
    })
  )
})
