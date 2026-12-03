/**
 * A selected term follows navigation history across the tree, details and graph, including when
 * two terms share their label.
 *
 * @packageDocumentation
 */

import { assert, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"
import * as Router from "effect/ui/Router"
import * as HtmlLocator from "effect/ui/html/testing/HtmlLocator"
import * as HtmlPlay from "effect/ui/html/testing/HtmlPlay"
import type * as Play from "effect/ui/testing/Play"
import * as TestHost from "effect/ui/testing/TestHost"

import { Relation, Taxonomy, Term } from "@beep/vocabulary/Taxonomy"

import { Components } from "../src/Explorer.component.ts"
import { ExplorerRoute } from "../src/ExplorerRoute.schema.ts"

const sampleClass = (key: string) =>
  Term.make({
    id: key,
    key,
    iri: `urn:test:${key}`,
    kind: "Class",
    label: "Person",
    aliases: [],
    definition: key,
    relations: []
  })
const parent = sampleClass("gist:Person")
const child = Term.make({
  ...sampleClass("inv:Person"),
  relations: [Relation.make({ kind: "Parent", target: parent.id })]
})
const taxonomy = Taxonomy.make({ version: "0.2.0", terms: [parent, child] })
const localGraph = ExplorerRoute.Graph.href({ params: { id: child.id } })
const externalGraph = ExplorerRoute.Graph.href({ params: { id: parent.id } })
const heading = (name: string) => HtmlLocator.role("heading", { name })
const runtime = Layer.mergeAll(Router.memory({ routes: ExplorerRoute, url: localGraph }), TestHost.layer())

it.layer(runtime)("public term navigation", (it) => {
  it.effect(
    "opens the requested class graph, restores it on Back and handles a missing term",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Play.StepError,
      Router.Router | TestHost.TestHost | Scope.Scope
    > {
      const router = yield* Router.Router
      const play = yield* HtmlPlay.make(
        Components.Explorer,
        Effect.map(Router.currentRoute(ExplorerRoute), (route) => ({ route, taxonomy }))
      )
      yield* play.expect(heading("Person")).toExist()
      yield* play.expect(heading("Parents")).toExist()
      yield* router.navigate(externalGraph)
      yield* play.expect(heading("Subclasses")).toExist()
      yield* router.back
      yield* play.expect(heading("Parents")).toExist()
      assert.strictEqual(router.location().url, localGraph)
      yield* router.navigate(ExplorerRoute.Details.href({ params: { id: "inv:Missing" } }))
      yield* play.expect(heading("Term not found")).toExist()
    })
  )
})
