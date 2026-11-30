/**
 * Coming back to a screen shows what was there at once, marked waiting, and swaps in the fresh answer: no skeleton on
 * a return (Benjamin: "Old rows at once, refreshed behind").
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as TestClock from "effect/testing/TestClock"

import { heldReadMembers, makeApiAtoms } from "@inventory/client/Api"

import { libraryClockFaked, libraryTimePasses, registryOnTestClock, settle } from "./TestWorld.fixture"
import { assertedValue } from "./support"

interface RowServerShape {
  /** The rows, as the server answers them. */
  readonly rows: Effect.Effect<string>
}
class RowServer extends Context.Service<RowServer, RowServerShape>()(
  "@inventory/client/test/Freshness.atoms.test/RowServer"
) {}

const world = Effect.gen(function* () {
  const response = yield* Deferred.make<string>()
  let reads = 0
  const query = makeApiAtoms(RowServer).query((server) => server.rows, {
    keep: "unwatched",
    reactivityKeys: O.none()
  })
  const rows: RowServerShape["rows"] = Effect.suspend(() =>
    ++reads === 1 ? Effect.succeed("old rows") : Deferred.await(response)
  )
  const layer = Layer.succeed(RowServer, RowServer.of({ rows }))
  const registry = yield* registryOnTestClock({
    api: layer,
    initialValues: [],
    idleTTL: O.some(50)
  })
  const leave = registry.mount(query)
  yield* settle
  expect(AsyncResult.value(registry.get(query))).toEqual(O.some("old rows"))
  return { registry, rows: query, leave, reads: () => reads, response }
})

describe("a return to a screen", () => {
  it.effect(
    "shows a fresh cached answer after eviction without asking again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // AtomRegistry's 50 ms idle sweep and Atom.swr use the library's clock.
      yield* libraryClockFaked
      const t = yield* world
      t.leave()
      yield* libraryTimePasses("200 millis")
      expect(t.registry.getNodes().has(t.rows)).toBe(false)

      t.registry.mount(t.rows)
      const seen = () => {
        const result = t.registry.get(t.rows)
        return [AsyncResult.value(result), result.waiting]
      }
      expect(seen()).toEqual([O.some("old rows"), false])
      yield* settle
      expect(seen()).toEqual([O.some("old rows"), false])
      expect(t.reads()).toBe(1)
    })
  )

  it.effect("shows the rows it had at once, marked waiting, then the fresh ones just before five minutes", () =>
    Effect.gen(function* () {
      yield* libraryClockFaked
      const t = yield* world
      const seen = () => {
        const result = t.registry.get(t.rows)
        return { rows: result.pipe(AsyncResult.value, assertedValue), waiting: result.waiting }
      }
      t.leave()
      yield* libraryTimePasses("2 seconds")
      yield* TestClock.adjust("299999 millis")
      t.registry.mount(t.rows)
      expect(seen().rows).toBe("old rows")
      yield* settle
      expect(seen()).toEqual({ rows: "old rows", waiting: true })
      expect(t.reads()).toBe(2)
      yield* Deferred.succeed(t.response, "fresh rows")
      yield* settle
      expect(seen()).toEqual({ rows: "fresh rows", waiting: false })
    })
  )

  it.effect(
    "starts from the skeleton and asks once after the five-minute hold and idle sweep",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      yield* libraryClockFaked
      const t = yield* world
      t.leave()
      yield* libraryTimePasses("2 seconds")
      expect(heldReadMembers()).toContain("")
      yield* TestClock.adjust("5 minutes")
      yield* settle
      expect(heldReadMembers()).toContain("")
      yield* libraryTimePasses("200 millis")
      expect(heldReadMembers()).not.toContain("")
      t.registry.mount(t.rows)
      expect(AsyncResult.isInitial(t.registry.get(t.rows))).toBe(true)
      yield* settle
      expect(AsyncResult.value(t.registry.get(t.rows))).toEqual(O.none())
      expect(t.reads()).toBe(2)
      yield* Deferred.succeed(t.response, "fresh rows")
      yield* settle
      expect(AsyncResult.value(t.registry.get(t.rows))).toEqual(O.some("fresh rows"))
    })
  )
})
