/**
 * Text processing over Effect's in-core `effect/Graph`.
 *
 * **Details**
 *
 * Builds and changes directed graphs of {@link TextNode} data linked by {@link TextEdge} relations, asking the
 * package's tokenization service for sentences and tokens.
 *
 * Node-creating constructors read `Clock` for the node timestamp, and {@link addChildren} fails with a tagged
 * {@link GraphCycleError} instead of throwing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import { constTrue, dual, pipe } from "effect/Function"
import * as Graph from "effect/Graph"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Tok from "../Core/Tokenization.ts"
import { $I } from "../internal/identity.ts"
import * as Obs from "../internal/observability.ts"
import { TextEdge, TextEdgeRelation, TextNode, TextNodeType } from "./Schema.schema.ts"

/**
 * A text-processing graph: {@link TextNode} data with {@link TextEdge} relations.
 *
 * @category models
 */
export type TextGraph = Graph.DirectedGraph<TextNode, TextEdge>

/**
 * A text-processing graph open for changes inside `Graph.mutate`.
 *
 * @category models
 */
export type MutableTextGraph = Graph.MutableDirectedGraph<TextNode, TextEdge>

/**
 * Raised when a text-graph change would create a cycle
 *
 * **Example** (Name the parent of the refused change)
 *
 * ```ts
 * import { GraphCycleError } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * GraphCycleError.make({ parentIndex: 0 })._tag
 * // => "GraphCycleError"
 * ```
 *
 * @see {@link GraphCycleError.Encoded} for the `_tag` and `parentIndex` fields
 * @category errors
 */
export class GraphCycleError extends S.TaggedError<GraphCycleError, { readonly brand: unique symbol }>(
  $I.id("GraphCycleError")
)(
  "GraphCycleError",
  {
    parentIndex: S.Finite.pipe(S.annotateKey({ description: "The node the refused children hang from" }))
  },
  { description: "Raised when a text-graph change would create a cycle" }
) {
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace GraphCycleError {
  /**
   * Wire shape of a {@link GraphCycleError} failure.
   *
   * @see {@link GraphCycleError} for the schema that checks the `_tag` and `parentIndex` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GraphCycleError"
    readonly parentIndex: number
  }
}

interface TextNodeFields {
  readonly operation: O.Option<string>
  readonly text: string
  readonly type: TextNode["type"]
}

/**
 * A text node stamped with the current time.
 *
 * **Details**
 *
 * The node carries its operation only when one is given.
 *
 * **Example** (Make a sentence node)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { makeTextNode } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * Effect.runSync(makeTextNode({ operation: O.some("sentencize"), text: "Hello.", type: "Sentence" })).operation
 * // => "sentencize"
 * ```
 *
 * @category constructors
 */
export const makeTextNode = (fields: TextNodeFields): Effect.Effect<TextNode> =>
  Effect.map(Clock.currentTimeMillis, (timestamp) =>
    TextNode.make(
      fields.operation.pipe(
        O.match({
          onNone: () => ({ text: fields.text, timestamp, type: fields.type }),
          onSome: (operation) => ({ operation, text: fields.text, timestamp, type: fields.type })
        })
      )
    )
  )

/**
 * An empty text graph.
 *
 * **Example** (Count the nodes of an empty graph)
 *
 * ```ts
 * import { empty, nodeCount } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * nodeCount(empty())
 * // => 0
 * ```
 *
 * @category constructors
 */
export const empty = (): TextGraph => Graph.directed<TextNode, TextEdge>()

/**
 * A text graph of one node.
 *
 * @category constructors
 */
export const singleton: {
  /**
   * Data-last: the node type first, the text applied last.
   *
   * **Example** (Make a one-sentence graph in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { nodeCount, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   *
   * singleton("Sentence")("Hello.").pipe(Effect.runSync, nodeCount)
   * // => 1
   * ```
   */
  (type: TextNode["type"]): (text: string) => Effect.Effect<TextGraph>
  /**
   * Data-first: the text, then the node type.
   *
   * **Example** (Make a one-document graph)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { nodeCount, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   *
   * singleton("Hello.", "Document").pipe(Effect.runSync, nodeCount)
   * // => 1
   * ```
   */
  (text: string, type: TextNode["type"]): Effect.Effect<TextGraph>
} = dual(2, (text: string, type: TextNode["type"]): Effect.Effect<TextGraph> =>
  Effect.map(makeTextNode({ operation: O.none(), text, type }), (node) =>
    Graph.directed<TextNode, TextEdge>((mutable) => {
      Graph.addNode(mutable, node)
    })
  )
)

interface ContainedLinks {
  readonly children: ReadonlyArray<TextNode>
  readonly parentIndex: Graph.NodeIndex
}

const addContained: {
  (links: ContainedLinks): (mutable: MutableTextGraph) => void
  (mutable: MutableTextGraph, links: ContainedLinks): void
} = dual(2, (mutable: MutableTextGraph, links: ContainedLinks): void =>
  A.forEach(links.children, (child) => {
    const childIndex = Graph.addNode(mutable, child)
    Graph.addEdge(mutable, links.parentIndex, childIndex, TextEdge.make({ relation: TextEdgeRelation.Enum.Contains }))
  })
)

/**
 * Build a document graph: the document node, and one sentence node per sentence it contains.
 *
 * **Details**
 *
 * Needs the tokenization service; the run is recorded as the `TextGraph.fromDocument` workflow.
 *
 * **Example** (Describe a document graph build)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { fromDocument, nodeCount } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * const program = Effect.map(fromDocument("One. Two."), nodeCount)
 * Effect.isEffect(program)
 * // => true
 * ```
 *
 * @category programs
 */
export const fromDocument = Effect.fn("TextGraph.fromDocument")(function* (
  text: string
): Effect.fn.Return<TextGraph, Tok.TokenizationError, Tok.Tokenization> {
  const sentenceModels = yield* Tok.sentences(text)
  const docNode = yield* makeTextNode({ operation: O.some("root"), text, type: TextNodeType.Enum.Document })
  const sentenceNodes = yield* Effect.forEach(
    sentenceModels,
    (sentence) =>
      makeTextNode({ operation: O.some("sentencize"), text: sentence.text, type: TextNodeType.Enum.Sentence }),
    { concurrency: 1 }
  )
  const graph = Graph.directed<TextNode, TextEdge>((mutable) => {
    const docIndex = Graph.addNode(mutable, docNode)
    addContained(mutable, { children: sentenceNodes, parentIndex: docIndex })
  })
  yield* Obs.noteNlpStep("fromDocument")
  return graph
}, Obs.observeNlpWorkflow("TextGraph.fromDocument"))

/**
 * What {@link addChildren} adds: the children, the node they hang from and the relation of each new edge.
 *
 * @category models
 */
export interface AddChildrenOptions {
  readonly children: ReadonlyArray<TextNode>
  readonly parentIndex: Graph.NodeIndex
  readonly relation: TextEdge["relation"]
}

/**
 * Add children under one node, refusing a change that would create a cycle.
 *
 * @category combinators
 */
export const addChildren: {
  /**
   * Data-last: the options first, the graph applied last.
   *
   * **Example** (Add a token under the root in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { addChildren, nodeCount, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   * import { TextNode } from "@beep/nlp-processing/Graph/Schema"
   *
   * const child = TextNode.make({ text: "Hello", timestamp: 0, type: "Token" })
   * const program = Effect.flatMap(
   *   singleton("Hello.", "Sentence"),
   *   addChildren({ children: [child], parentIndex: 0, relation: "Contains" })
   * )
   * program.pipe(Effect.runSync, nodeCount)
   * // => 2
   * ```
   */
  (options: AddChildrenOptions): (graph: TextGraph) => Effect.Effect<TextGraph, GraphCycleError>
  /**
   * Data-first: the graph, then the options.
   *
   * **Example** (Add a token under the root)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { addChildren, edgeCount, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   * import { TextNode } from "@beep/nlp-processing/Graph/Schema"
   *
   * const child = TextNode.make({ text: "Hello", timestamp: 0, type: "Token" })
   * const program = Effect.flatMap(singleton("Hello.", "Sentence"), (graph) =>
   *   addChildren(graph, { children: [child], parentIndex: 0, relation: "Contains" })
   * )
   * program.pipe(Effect.runSync, edgeCount)
   * // => 1
   * ```
   */
  (graph: TextGraph, options: AddChildrenOptions): Effect.Effect<TextGraph, GraphCycleError>
} = dual(2, (graph: TextGraph, options: AddChildrenOptions): Effect.Effect<TextGraph, GraphCycleError> => {
  const candidate = Graph.mutate(graph, (mutable) => {
    A.forEach(options.children, (child) => {
      const childIndex = Graph.addNode(mutable, child)
      Graph.addEdge(mutable, options.parentIndex, childIndex, TextEdge.make({ relation: options.relation }))
    })
  })
  return Graph.isAcyclic(candidate)
    ? Effect.succeed(candidate)
    : Effect.fail(GraphCycleError.make({ parentIndex: options.parentIndex }))
})

/**
 * Tokenize every sentence node that has no token children yet.
 *
 * **Details**
 *
 * Each new token hangs from its sentence by a `Contains` edge. A sentence that already has a token child is left as
 * it is, so running this twice adds nothing. The run is recorded as the `TextGraph.tokenizeNodes` workflow.
 *
 * **Example** (Describe a tokenization pass)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { singleton, tokenizeNodes } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * const program = Effect.flatMap(singleton("Hello world.", "Sentence"), tokenizeNodes)
 * Effect.isEffect(program)
 * // => true
 * ```
 *
 * @category programs
 */
export const tokenizeNodes = Effect.fn("TextGraph.tokenizeNodes")(function* (
  graph: TextGraph
): Effect.fn.Return<TextGraph, Tok.TokenizationError, Tok.Tokenization> {
  const sentenceEntries = pipe(
    graph,
    Graph.nodes,
    Graph.entries,
    A.fromIterable,
    A.filter(([, node]) => TextNode.guards.Sentence(node))
  )
  const result = yield* Effect.reduce(
    sentenceEntries,
    () => graph,
    (current, [sentenceIndex, sentence]) =>
      current.pipe(
        getChildren(sentenceIndex),
        A.some((childIndex) => current.pipe(Graph.getNode(childIndex), O.exists(TextNode.guards.Token)))
      )
        ? Effect.succeed(current)
        : Tok.tokenize(sentence.text).pipe(
            Effect.flatMap((tokens) =>
              Effect.forEach(
                tokens,
                (token) =>
                  makeTextNode({ operation: O.some("tokenize"), text: token.text, type: TextNodeType.Enum.Token }),
                { concurrency: 1 }
              )
            ),
            Effect.map((tokenNodes) =>
              Graph.mutate(current, (mutable) => {
                addContained(mutable, { children: tokenNodes, parentIndex: sentenceIndex })
              })
            )
          )
  )
  yield* Obs.noteNlpStep("tokenizeNodes")
  return result
}, Obs.observeNlpWorkflow("TextGraph.tokenizeNodes"))

interface RebuildSteps {
  readonly keep: (node: TextNode) => boolean
  readonly transform: (node: TextNode) => TextNode
}

const rebuild: {
  (steps: RebuildSteps): (graph: TextGraph) => TextGraph
  (graph: TextGraph, steps: RebuildSteps): TextGraph
} = dual(2, (graph: TextGraph, steps: RebuildSteps): TextGraph => {
  const indexMap = MutableHashMap.empty<Graph.NodeIndex, Graph.NodeIndex>()
  return Graph.directed<TextNode, TextEdge>((mutable) => {
    graph.pipe(
      Graph.nodes,
      Graph.entries,
      A.forEach(([oldIndex, node]) => {
        if (steps.keep(node)) MutableHashMap.set(indexMap, oldIndex, Graph.addNode(mutable, steps.transform(node)))
      })
    )
    graph.pipe(
      Graph.edges,
      Graph.values,
      A.forEach((edge) => {
        const from = MutableHashMap.get(indexMap, edge.source)
        const to = MutableHashMap.get(indexMap, edge.target)
        if (O.isSome(from) && O.isSome(to)) Graph.addEdge(mutable, from.value, to.value, edge.data)
      })
    )
  })
})

/**
 * A graph with every node rewritten by `f`, its edges kept.
 *
 * @category combinators
 */
export const mapNodes: {
  /**
   * Data-last: the rewrite first, the graph applied last.
   *
   * **Example** (Upper-case every node in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   * import { mapNodes, singleton, toArray } from "@beep/nlp-processing/Graph/TextGraph"
   * import { TextNode } from "@beep/nlp-processing/Graph/Schema"
   *
   * const graph = Effect.runSync(singleton("hi", "Token"))
   * const upper = mapNodes((node: TextNode) => ({ ...node, text: Str.toUpperCase(node.text) }))
   * graph.pipe(upper, toArray)[0]?.text
   * // => "HI"
   * ```
   */
  (f: (node: TextNode) => TextNode): (graph: TextGraph) => TextGraph
  /**
   * Data-first: the graph, then the rewrite.
   *
   * **Example** (Upper-case every node)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   * import { mapNodes, singleton, toArray } from "@beep/nlp-processing/Graph/TextGraph"
   *
   * const graph = Effect.runSync(singleton("hi", "Token"))
   * const mapped = mapNodes(graph, (node) => ({ ...node, text: Str.toUpperCase(node.text) }))
   * toArray(mapped)[0]?.text
   * // => "HI"
   * ```
   */
  (graph: TextGraph, f: (node: TextNode) => TextNode): TextGraph
} = dual(2, (graph: TextGraph, f: (node: TextNode) => TextNode): TextGraph =>
  rebuild(graph, { keep: constTrue, transform: f })
)

/**
 * A graph of the nodes that pass `predicate`, with the edges between them.
 *
 * @category combinators
 */
export const filterNodes: {
  /**
   * Data-last: the predicate first, the graph applied last.
   *
   * **Example** (Drop every token in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { filterNodes, nodeCount, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   * import { TextNode } from "@beep/nlp-processing/Graph/Schema"
   *
   * const graph = Effect.runSync(singleton("hi", "Token"))
   * graph.pipe(filterNodes((node: TextNode) => !TextNode.guards.Token(node)), nodeCount)
   * // => 0
   * ```
   */
  (predicate: (node: TextNode) => boolean): (graph: TextGraph) => TextGraph
  /**
   * Data-first: the graph, then the predicate.
   *
   * **Example** (Keep every token)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { filterNodes, nodeCount, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   * import { TextNode } from "@beep/nlp-processing/Graph/Schema"
   *
   * const graph = Effect.runSync(singleton("hi", "Token"))
   * const tokens = filterNodes(graph, TextNode.guards.Token)
   * nodeCount(tokens)
   * // => 1
   * ```
   */
  (graph: TextGraph, predicate: (node: TextNode) => boolean): TextGraph
} = dual(2, (graph: TextGraph, predicate: (node: TextNode) => boolean): TextGraph =>
  rebuild(graph, { keep: predicate, transform: (node) => node })
)

const isTraversalDataFirst = (args: IArguments): boolean =>
  args.length >= 2 || (args.length === 1 && P.isNotUndefined(args[0]) && !A.isArray(args[0]))

type StartNodes = ReadonlyArray<Graph.NodeIndex>

type TextWalker = Graph.NodeWalker<TextNode>

const searchFrom = (start: StartNodes | undefined): Graph.SearchConfig =>
  P.isUndefined(start) ? {} : { start: A.fromIterable(start) }

const walkWith = (search: (graph: TextGraph, config: Graph.SearchConfig) => TextWalker) =>
  dual(isTraversalDataFirst, (graph: TextGraph, start?: StartNodes): TextWalker => search(graph, searchFrom(start)))

/**
 * A depth-first walk of the graph, from the given start nodes.
 *
 * **Details**
 *
 * With no start nodes the walk is empty, as `effect/Graph`'s is.
 *
 * @category getters
 */
export const dfs: {
  /**
   * Data-last: the start nodes first, the graph applied last.
   *
   * **Example** (Walk depth first in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Graph from "effect/Graph"
   * import { dfs, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   *
   * const graph = Effect.runSync(singleton("Hello.", "Document"))
   * const walker = graph.pipe(dfs([0]))
   * Array.from(Graph.indices(walker))
   * // => [0]
   * ```
   */
  (start?: StartNodes): (graph: TextGraph) => TextWalker
  /**
   * Data-first: the graph, then the start nodes.
   *
   * **Example** (Walk depth first from the root)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Graph from "effect/Graph"
   * import { dfs, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   *
   * const graph = Effect.runSync(singleton("Hello.", "Document"))
   * const walker = dfs(graph, [0])
   * Array.from(Graph.indices(walker))
   * // => [0]
   * ```
   */
  (graph: TextGraph, start?: StartNodes): TextWalker
} = walkWith(Graph.dfs)

/**
 * A breadth-first walk of the graph, from the given start nodes.
 *
 * **Details**
 *
 * With no start nodes the walk is empty, as `effect/Graph`'s is.
 *
 * @category getters
 */
export const bfs: {
  /**
   * Data-last: the start nodes first, the graph applied last.
   *
   * **Example** (Walk breadth first in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Graph from "effect/Graph"
   * import { bfs, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   *
   * const graph = Effect.runSync(singleton("Hello.", "Document"))
   * const walker = graph.pipe(bfs([0]))
   * Array.from(Graph.indices(walker))
   * // => [0]
   * ```
   */
  (start?: StartNodes): (graph: TextGraph) => TextWalker
  /**
   * Data-first: the graph, then the start nodes.
   *
   * **Example** (Walk breadth first from the root)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Graph from "effect/Graph"
   * import { bfs, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   *
   * const graph = Effect.runSync(singleton("Hello.", "Document"))
   * const walker = bfs(graph, [0])
   * Array.from(Graph.indices(walker))
   * // => [0]
   * ```
   */
  (graph: TextGraph, start?: StartNodes): TextWalker
} = walkWith(Graph.bfs)

/**
 * A topological walk of the graph: each parent before its children.
 *
 * **Example** (Walk a one-node graph in order)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Graph from "effect/Graph"
 * import { singleton, topo } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * const walker = singleton("Hello.", "Document").pipe(Effect.runSync, topo)
 * Array.from(Graph.indices(walker))
 * // => [0]
 * ```
 *
 * @category getters
 */
export const topo = (graph: TextGraph): TextWalker => Graph.topo(graph)

/**
 * Every node of the graph, in index order.
 *
 * **Example** (List the nodes)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { singleton, toArray } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * singleton("Hello.", "Document").pipe(Effect.runSync, toArray).length
 * // => 1
 * ```
 *
 * @category getters
 */
export const toArray = (graph: TextGraph): ReadonlyArray<TextNode> =>
  graph.pipe(Graph.nodes, Graph.values, A.fromIterable)

/**
 * How many nodes the graph holds.
 *
 * **Example** (Count the nodes)
 *
 * ```ts
 * import { empty, nodeCount } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * nodeCount(empty())
 * // => 0
 * ```
 *
 * @category getters
 */
export const nodeCount = (graph: TextGraph): number => Graph.nodeCount(graph)

/**
 * How many edges the graph holds.
 *
 * **Example** (Count the edges)
 *
 * ```ts
 * import { edgeCount, empty } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * edgeCount(empty())
 * // => 0
 * ```
 *
 * @category getters
 */
export const edgeCount = (graph: TextGraph): number => Graph.edgeCount(graph)

/**
 * The indices of every node of one type.
 *
 * @category getters
 */
export const findNodesByType: {
  /**
   * Data-last: the type first, the graph applied last.
   *
   * **Example** (Find the sentences in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { findNodesByType, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   *
   * singleton("Hello.", "Sentence").pipe(Effect.runSync, findNodesByType("Sentence"))
   * // => [0]
   * ```
   */
  (type: TextNode["type"]): (graph: TextGraph) => ReadonlyArray<Graph.NodeIndex>
  /**
   * Data-first: the graph, then the type.
   *
   * **Example** (Find no tokens in a sentence graph)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { findNodesByType, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   *
   * const graph = Effect.runSync(singleton("Hello.", "Sentence"))
   * findNodesByType(graph, "Token")
   * // => []
   * ```
   */
  (graph: TextGraph, type: TextNode["type"]): ReadonlyArray<Graph.NodeIndex>
} = dual(2, (graph: TextGraph, type: TextNode["type"]): ReadonlyArray<Graph.NodeIndex> =>
  Graph.findNodes(graph, TextNode.isAnyOf([type]))
)

/**
 * The indices of the nodes no edge enters.
 *
 * **Example** (Find the root)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { getRoots, singleton } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * singleton("Hello.", "Document").pipe(Effect.runSync, getRoots)
 * // => [0]
 * ```
 *
 * @category getters
 */
export const getRoots = (graph: TextGraph): ReadonlyArray<Graph.NodeIndex> =>
  graph.pipe(Graph.externals({ direction: "incoming" }), Graph.indices, A.fromIterable)

/**
 * The indices of the nodes no edge leaves.
 *
 * **Example** (Find the leaves)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { getLeaves, singleton } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * singleton("Hello.", "Document").pipe(Effect.runSync, getLeaves)
 * // => [0]
 * ```
 *
 * @category getters
 */
export const getLeaves = (graph: TextGraph): ReadonlyArray<Graph.NodeIndex> =>
  graph.pipe(Graph.externals({ direction: "outgoing" }), Graph.indices, A.fromIterable)

/**
 * The indices of the nodes one node points to.
 *
 * @category getters
 */
export const getChildren: {
  /**
   * Data-last: the node index first, the graph applied last.
   *
   * **Example** (List the root's children in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { getChildren, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   *
   * singleton("Hello.", "Document").pipe(Effect.runSync, getChildren(0))
   * // => []
   * ```
   */
  (nodeIndex: Graph.NodeIndex): (graph: TextGraph) => ReadonlyArray<Graph.NodeIndex>
  /**
   * Data-first: the graph, then the node index.
   *
   * **Example** (List the root's children)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { getChildren, singleton } from "@beep/nlp-processing/Graph/TextGraph"
   *
   * const graph = Effect.runSync(singleton("Hello.", "Document"))
   * getChildren(graph, 0)
   * // => []
   * ```
   */
  (graph: TextGraph, nodeIndex: Graph.NodeIndex): ReadonlyArray<Graph.NodeIndex>
} = dual(2, (graph: TextGraph, nodeIndex: Graph.NodeIndex): ReadonlyArray<Graph.NodeIndex> =>
  Graph.neighbors(graph, nodeIndex)
)

/**
 * The graph in GraphViz DOT, each node labelled with its type and the start of its text.
 *
 * **Example** (Render a one-node graph)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 * import { singleton, toGraphViz } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * singleton("Hello.", "Document").pipe(Effect.runSync, toGraphViz, Str.includes("TextProcessingGraph"))
 * // => true
 * ```
 *
 * @category formatting
 */
export const toGraphViz = (graph: TextGraph): string =>
  Graph.toGraphViz(graph, {
    edgeLabel: (edge) => edge.relation,
    graphName: "TextProcessingGraph",
    nodeLabel: (node) => `${node.type}: ${Str.slice(0, 30)(node.text)}...`
  })

/**
 * The graph as a Mermaid flowchart, each node's shape following its type.
 *
 * **Example** (Render a one-node graph)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 * import { singleton, toMermaid } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * singleton("Hello.", "Document").pipe(Effect.runSync, toMermaid, Str.startsWith("flowchart TB"))
 * // => true
 * ```
 *
 * @category formatting
 */
export const toMermaid = (graph: TextGraph): string =>
  Graph.toMermaid(graph, {
    direction: "TB",
    edgeLabel: (edge) => edge.relation,
    nodeLabel: (node) => `${node.type}: ${Str.slice(0, 20)(node.text)}`,
    nodeShape: TextNode.match({
      Document: (): Graph.MermaidNodeShape => "rounded",
      Paragraph: (): Graph.MermaidNodeShape => "rectangle",
      Sentence: (): Graph.MermaidNodeShape => "rectangle",
      Token: (): Graph.MermaidNodeShape => "circle"
    })
  })

const operationLabel = (node: TextNode): string => (P.isUndefined(node.operation) ? "node" : node.operation)

interface ShowStep {
  readonly depth: number
  readonly index: Graph.NodeIndex
}

/**
 * The graph as an indented outline from its roots, one line per node, each node shown once.
 *
 * **Example** (Outline a one-node graph)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { show, singleton } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * singleton("Hello.", "Document").pipe(Effect.runSync, show)
 * // => "[node] Document: Hello."
 * ```
 *
 * @category formatting
 */
export const show = (graph: TextGraph): string => {
  const visited = MutableHashSet.empty<Graph.NodeIndex>()
  const visit = (step: ShowStep): ReadonlyArray<string> => {
    if (MutableHashSet.has(visited, step.index)) return []
    MutableHashSet.add(visited, step.index)
    return graph.pipe(
      Graph.getNode(step.index),
      O.match({
        onNone: A.empty<string>,
        onSome: (node) => [
          `${Str.repeat(step.depth)("  ")}[${operationLabel(node)}] ${node.type}: ${Str.slice(0, 40)(node.text)}`,
          ...graph.pipe(
            getChildren(step.index),
            A.flatMap((child) => visit({ depth: step.depth + 1, index: child }))
          )
        ]
      })
    )
  }
  return graph.pipe(
    getRoots,
    A.flatMap((root) => visit({ depth: 0, index: root })),
    A.join("\n")
  )
}

/**
 * Whether the graph has no cycle.
 *
 * **Example** (Check a one-node graph)
 *
 * ```ts
 * import { empty, isAcyclic } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * isAcyclic(empty())
 * // => true
 * ```
 *
 * @category predicates
 */
export const isAcyclic = (graph: TextGraph): boolean => Graph.isAcyclic(graph)

/**
 * The graph's strongly connected components, each a list of node indices.
 *
 * **Example** (One component per node of an acyclic graph)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { singleton, stronglyConnectedComponents } from "@beep/nlp-processing/Graph/TextGraph"
 *
 * singleton("Hello.", "Document").pipe(Effect.runSync, stronglyConnectedComponents)
 * // => [[0]]
 * ```
 *
 * @category getters
 */
export const stronglyConnectedComponents = (graph: TextGraph): ReadonlyArray<ReadonlyArray<Graph.NodeIndex>> =>
  Graph.stronglyConnectedComponents(graph)
