import { expect, it } from "@effect/vitest"
import { deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"

import type * as Oxigraph from "oxigraph"
import { vi } from "vitest"

import { OxigraphSparqlQueryServiceLive } from "@beep/oxigraph/OxigraphSparql"
import type { Dataset } from "@beep/rdf/Rdf"
import { makeDataset, makeLiteral, makeNamedNode, makeQuad } from "@beep/rdf/Rdf"
import type { SparqlQueryError } from "@beep/semantic-web/services/sparql-query"
import { SparqlQueryRequest, SparqlQueryResult, SparqlQueryService } from "@beep/semantic-web/services/sparql-query"

const engine = vi.hoisted(() => {
  const loaded: Array<typeof Oxigraph> = []
  return { imports: 0, constructions: 0, loadedQuads: 0, loaded }
})

// The stand-in is built from the engine the test loaded itself, and counts each store it makes and each quad loaded
// into one. The factory runs when the driver first imports `oxigraph`, never before.
vi.mock("oxigraph", () => {
  engine.imports += 1
  const actual = O.getOrThrow(A.head(engine.loaded))
  class CountingStore extends actual.Store {
    constructor(...args: ConstructorParameters<typeof actual.Store>) {
      super(...args)
      engine.constructions += 1
    }
    override add(quad: Oxigraph.Quad): void {
      engine.loadedQuads += 1
      super.add(quad)
    }
  }
  return { ...actual, Store: CountingStore }
})

const importObservation = { imports: engine.imports, constructions: engine.constructions }

const selectedRows = (result: SparqlQueryResult): number =>
  SparqlQueryResult.match(result, {
    Select: (select) => select.rows.length,
    Ask: () => -1,
    Construct: () => -1
  })

const namedPerson = (person: { readonly id: string; readonly name: string }): Dataset =>
  makeDataset([
    makeQuad(
      makeNamedNode(`https://example.test/${person.id}`),
      makeNamedNode("https://example.test/name"),
      makeLiteral(person.name)
    )
  ])

it.layer(OxigraphSparqlQueryServiceLive, { timeout: "30 seconds" })("@beep/oxigraph lazy service surface", (it) => {
  it("imports the live layer without constructing an Oxigraph store", () => {
    expect(OxigraphSparqlQueryServiceLive).toBeDefined()
    deepStrictEqual(importObservation, { imports: 0, constructions: 0 })
  })

  it.effect(
    "reuses the loaded store for repeated queries over one dataset instance",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SparqlQueryError, SparqlQueryService> {
      const dataset = namedPerson({ id: "alice", name: "Alice" })
      const request = SparqlQueryRequest.make({
        dataset,
        profile: "Select",
        query: "SELECT ?name WHERE { <https://example.test/alice> <https://example.test/name> ?name }"
      })
      const actual = yield* Effect.promise(() => vi.importActual<typeof Oxigraph>("oxigraph"))
      engine.loaded.push(actual)
      const sparql = yield* SparqlQueryService
      const first = yield* sparql.execute(request)
      const second = yield* sparql.execute(request)

      deepStrictEqual(first, second)
      strictEqual(engine.imports, 1)
      strictEqual(engine.constructions, 1)
      strictEqual(engine.loadedQuads, HashSet.size(dataset.quads))
      strictEqual(selectedRows(first), 1)

      const differentDataset = namedPerson({ id: "bob", name: "Bob" })
      const different = yield* sparql.execute(
        SparqlQueryRequest.make({ dataset: differentDataset, profile: "Select", query: request.query })
      )
      strictEqual(engine.constructions, 2)
      strictEqual(engine.loadedQuads, HashSet.size(dataset.quads) + HashSet.size(differentDataset.quads))
      strictEqual(selectedRows(different), 0)
    })
  )
})
