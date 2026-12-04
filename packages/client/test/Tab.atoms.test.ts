/**
 * A tab whose storage the browser refuses (a private window refuses even to hand it over; blocked site data refuses
 * every call) still has an id of its own: only a reload of it counts as another tab. The rule that would hurt if
 * wrong: without an id, nothing the tab keeps or sends is told apart from another tab's.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Logger from "effect/Logger"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as References from "effect/References"
import type * as Scope from "effect/Scope"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { afterEach, onTestFinished, vi } from "vitest"

import { installPageRuntime, pageRuntime } from "@beep/browser/PageRuntime.runtime"
import { throwInTest } from "@beep/test-throw"

import { thisTab } from "@inventory/client/Tab.atoms"
import { lockOf, takingOf } from "@inventory/client/Tab.rules"

import { settle } from "./TestWorld.fixture"
import { assertedValue } from "./support"

afterEach(() => {
  vi.unstubAllGlobals()
})

const refused = (): never => throwInTest(new DOMException("The operation is insecure.", "SecurityError"))

const refusing = { getItem: refused, setItem: refused, removeItem: refused, key: refused, clear: refused }

describe.each([
  ["the storage itself is refused", refused],
  ["each call on the storage is refused", () => refusing]
] as const)("when %s", (_, storage) => {
  it("the tab has an id of its own", () => {
    vi.stubGlobal("window", {
      get sessionStorage() {
        return storage()
      }
    })
    // No locks: the id is the tab's own at once.
    vi.stubGlobal("navigator", {})
    const registry = AtomRegistry.make()
    onTestFinished(() => registry.dispose())
    const other = AtomRegistry.make()
    onTestFinished(() => other.dispose())
    const id = assertedValue(registry.get(thisTab))
    const otherId = assertedValue(other.get(thisTab))
    const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    expect(id).toMatch(uuidV4)
    expect(otherId).toMatch(uuidV4)
    expect(otherId).not.toBe(id)
    expect(registry.get(thisTab)).toEqual(O.some(id))
    expect(other.get(thisTab)).toEqual(O.some(otherId))
  })
})

/** Ids a tab made before: v4 UUIDs, as the tab writes them. */
const copiedId = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b"
const reloadId = "0b1c2d3e-4f50-4617-a829-3a4b5c6d7e8f"
const keptTabId = "9a8b7c6d-5e4f-4a3b-9c2d-1e0f2a3b4c5d"

const storageWith = (id: string) => {
  let stored = id
  const setItem = vi.fn((_key: string, value: string) => {
    stored = value
  })
  vi.stubGlobal("window", { sessionStorage: { getItem: () => stored, setItem } })
  return { setItem, current: () => stored }
}

describe.each([
  ["empty", ""],
  ["cut short", "6f1c2a3b-4d5e"],
  ["no v4 UUID", "6f1c2a3b-4d5e-1f60-8a7b-9c0d1e2f3a4b"]
] as const)("a kept id that is %s", (_, kept) => {
  it("is no id: the tab takes a new one and keeps that", () => {
    const storage = storageWith(kept)
    vi.stubGlobal("navigator", {})
    const registry = AtomRegistry.make()
    onTestFinished(() => registry.dispose())
    const id = assertedValue(registry.get(thisTab))
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect([id === kept, storage.current()]).toEqual([false, id])
  })
})

interface LockAsked {
  readonly name: string
  readonly options: LockOptions
  readonly grant: LockGrantedCallback<ReturnType<LockManager["request"]>>
}

const lockRequests = Effect.gen(function* () {
  const pending = yield* Queue.unbounded<LockAsked>()
  const accepted = vi.fn<LockManager["request"]>().mockResolvedValue(undefined)
  const request = vi
    .fn<(name: string, options: LockOptions, grant: LockAsked["grant"]) => ReturnType<LockManager["request"]>>()
    .mockImplementation((name, options, grant) => {
      Queue.offerUnsafe(pending, { name, options, grant })
      return accepted(name, options, grant)
    })
  vi.stubGlobal("navigator", { locks: { request } })
  return { next: Queue.take(pending) }
})

describe("owning a tab id with Web Locks", () => {
  it.effect(
    "replaces a copied id and holds ownership until disposal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const storage = storageWith(copiedId)
      const { next } = yield* lockRequests
      const registry = AtomRegistry.make()
      yield* Effect.addFinalizer(() => Effect.sync(() => registry.dispose()))
      registry.mount(thisTab)

      const copied = yield* next
      expect(copied.name).toBe(lockOf(copiedId))
      expect(copied.options.ifAvailable).toBe(true)
      yield* Effect.promise(() => copied.grant(null))

      const own = yield* next
      const id = storage.current()
      expect(id).not.toBe(copiedId)
      expect(own.name).toBe(lockOf(id))
      expect(own.options.ifAvailable).toBe(true)
      const released = yield* Deferred.make<void>()
      const owning = yield* Effect.promise(() => own.grant({ name: own.name, mode: "exclusive" })).pipe(
        Effect.ensuring(Deferred.succeed(released, undefined)),
        Effect.forkChild
      )
      const taking = yield* next
      expect(taking.name).toBe(takingOf(id))
      yield* Effect.promise(() => taking.grant({ name: taking.name, mode: "exclusive" }))
      yield* settle
      expect(registry.get(thisTab)).toEqual(O.some(id))
      const releasedEarly = yield* Deferred.isDone(released)
      expect(releasedEarly).toBe(false)

      registry.dispose()
      yield* Fiber.join(owning)
      const releasedOnDispose = yield* Deferred.isDone(released)
      expect(releasedOnDispose).toBe(true)
    })
  )

  it.effect(
    "keeps the stored id unpublished until the take-up lock is released",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const storage = storageWith(reloadId)
      const { next } = yield* lockRequests
      const registry = AtomRegistry.make()
      yield* Effect.addFinalizer(() => Effect.sync(() => registry.dispose()))
      registry.mount(thisTab)
      const own = yield* next
      expect(own.name).toBe(lockOf(reloadId))
      const owning = yield* Effect.promise(() => own.grant({ name: own.name, mode: "exclusive" })).pipe(
        Effect.forkChild
      )
      const taking = yield* next
      expect(taking.name).toBe(takingOf(reloadId))
      expect(taking.options.mode).toBe("exclusive")
      expect(taking.options.ifAvailable).toBeUndefined()
      expect(registry.get(thisTab)).toEqual(O.none())
      yield* Effect.promise(() => taking.grant({ name: taking.name, mode: "exclusive" }))
      yield* settle
      expect(registry.get(thisTab)).toEqual(O.some(reloadId))
      expect(storage.setItem).not.toHaveBeenCalled()
      registry.dispose()
      yield* Fiber.join(owning)
    })
  )

  it.effect(
    "warns once for a refused lock and stays quiet when Web Locks are absent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      storageWith(keptTabId)
      const messages: Array<unknown> = []
      const previous = pageRuntime()
      const runtime = ManagedRuntime.make(
        Logger.layer([
          Logger.make(({ logLevel, message, fiber }) => {
            messages.push({ logLevel, message, annotations: fiber.getRef(References.CurrentLogAnnotations) })
          })
        ])
      )
      installPageRuntime(runtime)
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => installPageRuntime(previous)).pipe(Effect.andThen(runtime.disposeEffect))
      )
      const registry = AtomRegistry.make()
      const withoutLocks = AtomRegistry.make()
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          withoutLocks.dispose()
          registry.dispose()
        })
      )
      const request = vi.fn<LockManager["request"]>().mockRejectedValue(new DOMException("Private reason"))
      vi.stubGlobal("navigator", { locks: { request } })
      registry.mount(thisTab)
      yield* settle
      expect(registry.get(thisTab)).toEqual(O.some(keptTabId))
      expect(messages).toEqual([
        {
          logLevel: "Warn",
          message: ["The browser refused a tab lock."],
          annotations: { "error.type": "LockRefused" }
        }
      ])
      vi.stubGlobal("navigator", {})
      expect(withoutLocks.get(thisTab)).toEqual(O.some(keptTabId))
      expect(messages).toHaveLength(1)
    })
  )
})
