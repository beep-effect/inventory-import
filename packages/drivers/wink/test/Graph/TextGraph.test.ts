/**
 * Proofs for the TextGraph over the wink tokenizer: construction, sentence and token graph building through the
 * Tokenization service, acyclicity, traversal and queries.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Graph from "effect/Graph"
import * as Struct from "effect/Struct"

import type { Tokenization, TokenizationError } from "@beep/nlp-processing/Core/Tokenization"
import { TextNode } from "@beep/nlp-processing/Graph/Schema"
import * as TG from "@beep/nlp-processing/Graph/TextGraph"
import { WinkTokenizationLive } from "@beep/wink/WinkTokenization"

const withoutTimestamp = (node: TextNode): Omit<TextNode, "timestamp"> => Struct.omit(node, ["timestamp"])

const nodesWithoutTimestamps = (graph: TG.TextGraph): ReadonlyArray<Omit<TextNode, "timestamp">> =>
  graph.pipe(TG.toArray, A.map(withoutTimestamp))

const edgeEntries = (graph: TG.TextGraph) => A.fromIterable(graph.pipe(Graph.edges, Graph.entries))

const withOneSentence = Effect.fnUntraced(function* (
  text: string
): Effect.fn.Return<
  { readonly graph: TG.TextGraph; readonly root: Graph.NodeIndex },
  Cause.NoSuchElementError | TG.GraphCycleError
> {
  const start = yield* TG.singleton("doc", "Document")
  const root = yield* Effect.fromOption(start.pipe(TG.getRoots, A.head))
  const child = TextNode.make({ text, timestamp: 0, type: "Sentence" })
  const graph = yield* TG.addChildren(start, { children: [child], parentIndex: root, relation: "Contains" })
  return { graph, root }
})

describe("TextGraph construction", () => {
  it.effect(
    "singleton builds a one-node graph",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const graph = yield* TG.singleton("Hello world.", "Document")
      strictEqual(TG.nodeCount(graph), 1)
      strictEqual(graph.pipe(TG.findNodesByType("Document"), A.length), 1)
    })
  )

  it("empty graph has no nodes", () => {
    strictEqual(TG.nodeCount(TG.empty()), 0)
  })
})

describe("TextGraph acyclicity", () => {
  it.effect(
    "addChildren keeps the graph acyclic",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError | TG.GraphCycleError> {
      const { graph, root } = yield* withOneSentence("a sentence")
      const acyclic = TG.isAcyclic(graph)
      strictEqual(TG.nodeCount(graph), 2)
      assertTrue(acyclic)
      strictEqual(graph.pipe(TG.getChildren(root), A.length), 1)
    })
  )
})

describe("TextGraph from document (service-backed)", () => {
  it.layer(WinkTokenizationLive, { timeout: "30 seconds" })(
    "fromDocument creates a doc root with sentence children",
    (it) => {
      it.effect(
        "fromDocument creates a doc root with sentence children",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, TokenizationError, Tokenization> {
          const graph = yield* TG.fromDocument("Hello there. How are you?")
          const sentenceCount = graph.pipe(TG.findNodesByType("Sentence"), A.length)
          strictEqual(graph.pipe(TG.findNodesByType("Document"), A.length), 1)
          assertTrue(sentenceCount >= 2)
        })
      )
    }
  )

  it.layer(WinkTokenizationLive, { timeout: "30 seconds" })("tokenizeNodes is idempotent", (it) => {
    it.effect(
      "tokenizeNodes is idempotent",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, TokenizationError, Tokenization> {
        const g0 = yield* TG.fromDocument("Hello there.")
        const g1 = yield* TG.tokenizeNodes(g0)
        const firstTokens = TG.findNodesByType(g1, "Token")
        const tokensAfterFirst = A.length(firstTokens)
        assertTrue(A.isReadonlyArrayNonEmpty(firstTokens))
        const g2 = yield* TG.tokenizeNodes(g1)
        strictEqual(g2.pipe(TG.findNodesByType("Token"), A.length), tokensAfterFirst)
        deepStrictEqual(nodesWithoutTimestamps(g2), nodesWithoutTimestamps(g1))
        deepStrictEqual(edgeEntries(g2), edgeEntries(g1))
      })
    )
  })
})

describe("TextGraph traversal & queries", () => {
  it.effect(
    "getRoots / getLeaves reflect structure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError | TG.GraphCycleError> {
      const { graph } = yield* withOneSentence("leaf")
      const leaves = TG.getLeaves(graph)
      strictEqual(graph.pipe(TG.getRoots, A.length), 1)
      assertTrue(A.isReadonlyArrayNonEmpty(leaves))
    })
  )

  it.effect(
    "topo walker yields all nodes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError | TG.GraphCycleError> {
      const { graph } = yield* withOneSentence("s")
      const indices = A.fromIterable(graph.pipe(TG.topo, Graph.indices))
      strictEqual(A.length(indices), 2)
    })
  )
})
