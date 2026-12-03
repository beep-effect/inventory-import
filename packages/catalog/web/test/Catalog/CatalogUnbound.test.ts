/**
 * Before the app binds the catalog screens to its runtime (`configureCatalog`), nothing throws: each call dies with
 * `CatalogUnbound` through its own channel, so the mistake is said where the call is made. Nothing here binds them.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertExitFailure } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"

import {
  CatalogUnbound,
  apiPrefixOf,
  call,
  callWrite,
  catalogRuntime,
  fork
} from "@inventory/catalog-web/Catalog.runtime"

const unbound = Cause.die(
  CatalogUnbound.make({ message: "configureCatalog was not called before a catalog screen ran" })
)

describe("a catalog call before the app binds the screens", () => {
  it.effect(
    "ends a call with CatalogUnbound",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const called = yield* Effect.exit(call(() => Effect.succeed(1)))
      const written = yield* Effect.exit(callWrite(() => Effect.succeed(1)))
      assertExitFailure(called, unbound)
      assertExitFailure(written, unbound)
    })
  )

  it.effect(
    "ends a forked program, a run and the runtime's start, each dying with CatalogUnbound",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const forked = yield* Fiber.await(fork(() => Effect.succeed(1)))
      const ran = yield* Fiber.await(catalogRuntime().runFork(Effect.succeed(1)))
      const onRuntime = yield* Effect.exit(catalogRuntime().contextEffect)
      assertExitFailure(forked, unbound)
      assertExitFailure(ran, unbound)
      assertExitFailure(onRuntime, unbound)
    })
  )

  it("knows no path for the API", () => {
    expect(apiPrefixOf()).toEqual(O.none())
  })
})
