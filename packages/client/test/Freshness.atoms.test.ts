/**
 * Coming back to a screen shows what was there at once, marked waiting, and swaps in the fresh answer: no skeleton on
 * a return (Benjamin: "Old rows at once, refreshed behind").
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as TestClock from "effect/testing/TestClock"

import { makeApiAtoms } from "@inventory/client/Api"

import { answersAfter, libraryClockFaked, libraryTimePasses, registryOnTestClock, settle } from "./TestWorld.fixture.ts"
import { assertedValue } from "./support"

interface RowServerShape {
  /** The rows, as the server answers them. */
  readonly rows: Effect.Effect<string>
}
class RowServer extends Context.Service<RowServer, RowServerShape>()(
  "@inventory/client/test/Freshness.atoms.test/RowServer"
) {}

describe("a return to a screen", () => {
  it.effect(
    "shows the rows it had at once, marked waiting, then the fresh ones",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // AtomRegistry.ts:681,688 and Atom.ts:2532 in effect/reactivity read the library's wall clock.
      yield* libraryClockFaked
      let reads = 0
      const layer = Layer.sync(RowServer, () => {
        // Answers after a moment, as a server does, on the test's clock.
        const rows: RowServerShape["rows"] = answersAfter("20 millis")(Effect.sync(() => `rows of read ${++reads}`))
        return RowServer.of({ rows })
      })
      const rows = makeApiAtoms(RowServer).query((server) => server.rows, {
        keep: "unwatched",
        reactivityKeys: O.none()
      })
      // The app's registry lets an unread screen's atoms go 400 ms later; shorter here.
      const registry = yield* registryOnTestClock({ api: layer, initialValues: [], idleTTL: O.some(50) })
      let leave = registry.mount(rows)
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => leave()).pipe(
          Effect.andThen(libraryTimePasses("300 millis")),
          Effect.andThen(
            Effect.sync(() => {
              rows.letGo(registry)
              registry.dispose()
            })
          )
        )
      )
      const seen = () => {
        const result = registry.get(rows)
        return { rows: result.pipe(AsyncResult.value, assertedValue), waiting: result.waiting }
      }
      yield* TestClock.adjust("20 millis")
      yield* settle
      expect(seen()).toEqual({ rows: "rows of read 1", waiting: false })

      // The person leaves the screen, and comes back later.
      leave()
      yield* libraryTimePasses("1200 millis")
      leave = registry.mount(rows)
      // At once: the rows it had, never a skeleton.
      expect(seen().rows).toBe("rows of read 1")
      // A moment later (the next tick asks again): the same rows, marked waiting.
      yield* settle
      expect(seen()).toEqual({ rows: "rows of read 1", waiting: true })
      yield* TestClock.adjust("20 millis")
      yield* settle
      expect(seen()).toEqual({ rows: "rows of read 2", waiting: false })
    })
  )
})
