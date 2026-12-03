/**
 * What a screen builds from a read's data must not be built again when the read is asked again and answers the same.
 * The read itself changes twice per refresh (waiting, then answered); its answer, kept the same object while it is
 * equal, does not. The Items table's columns were built from the read, so every refresh drew every cell again, and an
 * open row editor with them.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestSchema from "effect/testing/TestSchema"

import { answerOf } from "@inventory/client/Api.atoms"
import { makeApiAtoms } from "@inventory/client/Api.runtime"

import { registryOnTestClock, settle } from "./TestWorld.fixture"

class Facets extends S.Opaque<Facets, { readonly brand: unique symbol }>()(
  S.Struct({ categories: S.Array(S.String).annotateKey({ description: "Categories in the current items" }) }).annotate({
    description: "The facets returned by the fake item server"
  })
) {}

it("generates valid facet responses", () => {
  new TestSchema.Asserts(Facets).arbitrary().verifyGeneration()
})

interface ServerShape {
  /** The facets of the items, as the server answers them. */
  readonly facets: Effect.Effect<Facets>
}
class Server extends Context.Service<Server, ServerShape>()("@inventory/client/test/Answer.atoms.test/Server") {}

describe("what is built from a read's answer", () => {
  it("distinguishes loading and error from a successful empty answer", () => {
    const read = Atom.make<AsyncResult.AsyncResult<ReadonlyArray<string>, string>>(AsyncResult.initial())
    const answer = answerOf(read)
    const registry = AtomRegistry.make()
    const release = registry.mount(answer)
    assertNone(registry.get(answer))
    registry.set(read, AsyncResult.fail("offline"))
    assertNone(registry.get(answer))
    registry.set(read, AsyncResult.success([]))
    assertSome(registry.get(answer), [])
    release()
    registry.dispose()
  })

  it.effect(
    "is built once per answer, however often the read is asked again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      let asked = 0
      let categories: ReadonlyArray<string> = ["packaging", "supplies"]
      const layer = Layer.sync(Server, () => {
        const facets: ServerShape["facets"] = Effect.sync(() => {
          asked++
          return Facets.make({ categories: [...categories] })
        })
        return Server.of({ facets })
      })
      const read = makeApiAtoms(Server).query({
        keep: "Unwatched",
        reactivityKeys: O.none()
      })((server) => server.facets)
      const answer = answerOf(read)
      let fromAnswer = 0
      let fromRead = 0
      const columns = Atom.readable((get) => {
        fromAnswer++
        return { of: get(answer) }
      })
      const columnsOnRead = Atom.readable((get) => {
        fromRead++
        return { of: get(read) }
      })
      const registry = yield* registryOnTestClock({ api: layer, initialValues: [], idleTTL: O.none() })
      registry.mount(read)
      registry.mount(columns)
      registry.mount(columnsOnRead)
      yield* settle
      const first = registry.get(columns)
      const builtForFirst = { fromAnswer, fromRead }
      // A saved edit asks for the values again, twice; they are the same.
      registry.refresh(read)
      yield* settle
      registry.refresh(read)
      yield* settle
      expect(asked).toBe(3)
      expect(registry.get(columns)).toBe(first)
      expect(fromAnswer).toBe(builtForFirst.fromAnswer)
      // Built on the read itself, the same thing is built again for every refresh, more than once.
      expect(fromRead).toBeGreaterThan(builtForFirst.fromRead + 1)
      // A new value is another answer: built once more.
      categories = ["packaging", "supplies", "components"]
      registry.refresh(read)
      yield* settle
      expect(registry.get(columns)).not.toBe(first)
      expect(fromAnswer).toBe(builtForFirst.fromAnswer + 1)
    })
  )
})
