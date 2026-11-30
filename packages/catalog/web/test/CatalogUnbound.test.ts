/**
 * Before the app binds the catalog screens to its runtime (`configureCatalog`), nothing throws: each call dies with
 * `CatalogUnbound` through its own channel, so the mistake is said where the call is made. Nothing here binds them.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { CatalogUnbound, apiPrefixOf, call, catalogRuntime, fork, runExit } from "@inventory/catalog-web/Catalog"

const isUnbound = S.is(CatalogUnbound)

/** The defect an exit died with, or none when it did not die. */
const defectOf = <A, E>(exit: Exit.Exit<A, E>): O.Option<unknown> =>
  Exit.match(exit, {
    onFailure: (cause): O.Option<unknown> => cause.pipe(Cause.squash, O.some),
    onSuccess: () => O.none()
  })

describe("a catalog call before the app binds the screens", () => {
  it.effect(
    "rejects a call with CatalogUnbound",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // A rejected promise is the defect `Effect.promise` dies with: the reason the call gave.
      const called = yield* Effect.exit(Effect.promise(() => call(() => Effect.succeed(1))))
      expect(O.exists(defectOf(called), isUnbound)).toBe(true)
    })
  )

  it.effect(
    "ends a forked program, a run and the runtime's start, each dying with CatalogUnbound",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const forked = yield* Fiber.await(fork(() => Effect.succeed(1)))
      const ran = yield* Effect.promise(() => runExit(Effect.succeed(1)))
      const onRuntime = yield* Effect.exit(catalogRuntime().contextEffect)
      expect(O.exists(defectOf(forked), isUnbound)).toBe(true)
      expect(O.exists(defectOf(ran), isUnbound)).toBe(true)
      expect(O.exists(defectOf(onRuntime), isUnbound)).toBe(true)
    })
  )

  it("knows no path for the API", () => {
    expect(apiPrefixOf()).toEqual(O.none())
  })
})
