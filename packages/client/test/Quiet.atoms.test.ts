/**
 * A read looked at quietly: code that decides by itself when to ask. A changed key and a return leave it as it is, and
 * what it asks is the one request the screens share.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as TestClock from "effect/testing/TestClock"

import { invalidate, makeApiAtoms, whenChanged } from "@inventory/client/Api.runtime"

import { libraryClockFaked, libraryTimePasses, registryOnTestClock, settle } from "./TestWorld.fixture"

interface StockServerShape {
  readonly stock: Effect.Effect<string>
}
class StockServer extends Context.Service<StockServer, StockServerShape>()(
  "@inventory/client/test/Quiet.atoms.test/StockServer"
) {}

/** A read that follows "quiet-stock"; each answer waits until the test gives it. */
const world = Effect.gen(function* () {
  const reads = MutableRef.make(0)
  const first = yield* Deferred.make<string>()
  const answer = MutableRef.make(first)
  const query = makeApiAtoms(StockServer).query((server) => server.stock, {
    keep: "Unwatched",
    reactivityKeys: O.some(["quiet-stock"])
  })
  const stock: StockServerShape["stock"] = Effect.suspend(() => {
    MutableRef.update(reads, Num.increment)
    return answer.pipe(MutableRef.get, Deferred.await)
  })
  const registry = yield* registryOnTestClock({
    api: Layer.succeed(StockServer, StockServer.of({ stock })),
    initialValues: [],
    idleTTL: O.some(50)
  })
  return {
    registry,
    query,
    reads: () => MutableRef.get(reads),
    answers: Effect.fnUntraced(function* (value: string): Effect.fn.Return<void> {
      const out = MutableRef.get(answer)
      const next = yield* Deferred.make<string>()
      MutableRef.set(answer, next)
      yield* Deferred.succeed(out, value)
      yield* settle
    })
  }
})

describe("a read looked at quietly", () => {
  it.effect(
    "asks when nothing is held, and again only when it is told to, not when its key changes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      t.registry.mount(t.query.quiet)
      yield* settle
      yield* t.answers("4 crates")
      expect(t.reads()).toBe(1)
      yield* Effect.sync(() => invalidate(["quiet-stock"]))
      yield* settle
      expect(t.reads()).toBe(1)
      yield* Effect.sync(() => t.registry.refresh(t.query.quiet))
      yield* settle
      expect(t.reads()).toBe(2)
      expect(t.registry.get(t.query.quiet).waiting).toBe(true)
      yield* t.answers("5 crates")
      expect(AsyncResult.value(t.registry.get(t.query.quiet))).toEqual(O.some("5 crates"))
    })
  )

  it.effect(
    "shares the request that is out with a screen that opens, and leaves it to that screen",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const t = yield* world
      const leaves = t.registry.mount(t.query.quiet)
      yield* settle
      t.registry.mount(t.query)
      leaves()
      yield* settle
      yield* t.answers("4 crates")
      expect(t.reads()).toBe(1)
      expect(AsyncResult.value(t.registry.get(t.query))).toEqual(O.some("4 crates"))
    })
  )

  it.effect(
    "is not asked again by a return to it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockFaked
      const t = yield* world
      const leaves = t.registry.mount(t.query.quiet)
      yield* settle
      yield* t.answers("4 crates")
      leaves()
      yield* libraryTimePasses("2 seconds")
      t.registry.mount(t.query.quiet)
      yield* settle
      expect(t.reads()).toBe(1)
      expect(AsyncResult.value(t.registry.get(t.query.quiet))).toEqual(O.some("4 crates"))
    })
  )

  it.effect(
    "left beside a screen that shows the read, takes nothing from that screen when its own time is up",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* libraryClockFaked
      const t = yield* world
      t.registry.mount(t.query)
      yield* settle
      yield* t.answers("4 crates")
      yield* Effect.sync(() => t.registry.set(t.query, "5 crates"))
      const leaves = t.registry.mount(t.query.quiet)
      yield* settle
      leaves()
      yield* libraryTimePasses("200 millis")
      yield* TestClock.adjust("6 minutes")
      yield* settle
      expect(AsyncResult.value(t.registry.get(t.query))).toEqual(O.some("5 crates"))
      expect(t.reads()).toBe(1)
    })
  )
})

describe("hearing that a key changed", () => {
  it("runs once for each change of the key, until it is stopped", () => {
    const heard = MutableRef.make(0)
    const stop = whenChanged({ keys: ["quiet-heard"], act: () => MutableRef.update(heard, Num.increment) })
    invalidate(["quiet-other"])
    invalidate(["quiet-heard"])
    invalidate(["quiet-heard"])
    expect(MutableRef.get(heard)).toBe(2)
    stop()
    invalidate(["quiet-heard"])
    expect(MutableRef.get(heard)).toBe(2)
  })
})
