/**
 * The Items table keeps its rows while the next page loads: one read whose page comes from another atom answers the
 * previous page, marked waiting, until the next one arrives (BRIEF-atoms.md, "keep-previous-data paging").
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { makeApiAtoms } from "@inventory/client/Api.runtime"

import { registryOnTestClock, settle } from "./TestWorld.fixture"
import { assertedValue } from "./support"

interface PageServerShape {
  /** One page of rows, answered only when the test says so. */
  readonly page: (n: number) => Effect.Effect<ReadonlyArray<string>>
}
class PageServer extends Context.Service<PageServer, PageServerShape>()(
  "@inventory/client/test/Paging.atoms.test/PageServer"
) {}

describe("paging", () => {
  it.effect(
    "keeps the previous page's rows, waiting, until the next page has come",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const answers: Array<Deferred.Deferred<void>> = []
      const layer = Layer.sync(PageServer, () => {
        const page: PageServerShape["page"] = Effect.fnUntraced(function* (
          n: number
        ): Effect.fn.Return<ReadonlyArray<string>> {
          const answer = Deferred.makeUnsafe<void>()
          answers.push(answer)
          yield* Deferred.await(answer)
          return [`row ${n * 2 + 1}`, `row ${n * 2 + 2}`]
        })
        return PageServer.of({ page })
      })
      const api = makeApiAtoms(PageServer)
      const page = Atom.make(0)
      const rows = api.query((server, get) => server.page(get(page)), { keep: "Unwatched", reactivityKeys: O.none() })
      const registry = yield* registryOnTestClock({ api: layer, initialValues: [], idleTTL: O.none() })
      registry.mount(rows)
      yield* settle
      const first = answers[0]
      assertDefined(first)
      yield* Deferred.succeed(first, undefined)
      yield* settle
      expect(registry.get(rows).pipe(AsyncResult.value, assertedValue)).toEqual(["row 1", "row 2"])

      registry.set(page, 1)
      yield* settle
      const loading = registry.get(rows)
      expect(loading.waiting).toBe(true)
      expect(loading.pipe(AsyncResult.value, assertedValue)).toEqual(["row 1", "row 2"])

      const second = answers[1]
      assertDefined(second)
      yield* Deferred.succeed(second, undefined)
      yield* settle
      const next = registry.get(rows)
      expect(next.waiting).toBe(false)
      expect(next.pipe(AsyncResult.value, assertedValue)).toEqual(["row 3", "row 4"])
    })
  )
})
