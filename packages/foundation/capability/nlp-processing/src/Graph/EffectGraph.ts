/**
 * A typed, immutable directed graph of processing results, with a catamorphism, an anamorphism and a functor map.
 *
 * **Details**
 *
 * Each node holds its data, a generated {@link NodeId}, an optional parent id and {@link NodeMetadata} (depth, the
 * operation that produced it and a creation timestamp read from `Clock`). Edges run from a parent to its children.
 * Every combinator returns a new graph and leaves its input unchanged.
 *
 * Fold and unfold steps take one object or one seed, so an algebra reads `{ node, children }`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Graph from "effect/Graph"
import * as HashMap from "effect/HashMap"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Random from "effect/Random"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { $I } from "../internal/identity.ts"

/**
 * Unique identifier for graph nodes.
 *
 * **Example** (Brand a node id)
 *
 * ```ts
 * import { NodeId } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * NodeId.make("node-1")
 * // => "node-1"
 * ```
 *
 * @see {@link NodeId.Encoded} for the node id supplied as a string
 * @category models
 */
export const NodeId = S.String.pipe(
  S.brand("NodeId"),
  $I.annotate("NodeId", { description: "Unique identifier for graph nodes." })
)

export type NodeId = typeof NodeId.Type

export declare namespace NodeId {
  /**
   * Encoded representation of {@link NodeId}.
   *
   * @see {@link NodeId} for the schema that checks the node id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Generate a fresh node id from the clock and the random service.
 *
 * **Example** (Generate a node id)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Str from "effect/String"
 * import { generateNodeId } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * const id = Effect.runSync(generateNodeId)
 * Str.startsWith("node-")(id)
 * // => true
 * ```
 *
 * @category constructors
 */
export const generateNodeId: Effect.Effect<NodeId> = Effect.zipWith(
  Clock.currentTimeMillis,
  Random.nextInt,
  (ms, rand) => NodeId.make(`node-${ms}-${rand}`)
)

/**
 * Raised when a graph node id cannot be resolved during traversal.
 *
 * **Example** (Describe a missing node)
 *
 * ```ts
 * import { NodeId, NodeNotFoundError } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * NodeNotFoundError.make({ nodeId: NodeId.make("node-1") }).nodeId
 * // => "node-1"
 * ```
 *
 * @see {@link NodeNotFoundError.Encoded} for the `_tag` and `nodeId` fields
 * @category errors
 */
export class NodeNotFoundError extends S.TaggedError<NodeNotFoundError, { readonly brand: unique symbol }>(
  $I.id("NodeNotFoundError")
)(
  "NodeNotFoundError",
  { nodeId: NodeId.annotateKey({ description: "The id that resolved to no node." }) },
  { description: "Raised when a graph node id cannot be resolved during traversal." }
) {
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace NodeNotFoundError {
  /**
   * Encoded representation of {@link NodeNotFoundError}.
   *
   * @see {@link NodeNotFoundError} for the schema that checks the `_tag` and `nodeId` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "NodeNotFoundError"
    readonly nodeId: string
  }
}

/**
 * Metadata associated with each graph node, tracking traversal depth, operation, and timestamp.
 *
 * **Example** (Build root metadata)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { NodeMetadata } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * NodeMetadata.make({ depth: 0, operation: O.none(), timestamp: 0 }).depth
 * // => 0
 * ```
 *
 * @see {@link NodeMetadata.Encoded} for fields such as `depth` and `operation`
 * @category models
 */
export class NodeMetadata extends S.Opaque<NodeMetadata, { readonly brand: unique symbol }>()(
  S.Struct({
    depth: S.Natural.annotateKey({ description: "How many edges separate the node from its root." }),
    operation: S.Option(S.String).annotateKey({ description: "The operation that produced the node." }),
    timestamp: S.Finite.annotateKey({ description: "When the node was created, in epoch milliseconds." })
  }).pipe(
    $I.annotate("NodeMetadata", {
      description: "Metadata associated with each graph node, tracking traversal depth, operation, and timestamp."
    })
  )
) {}

export declare namespace NodeMetadata {
  /**
   * Encoded representation of {@link NodeMetadata}.
   *
   * @see {@link NodeMetadata} for the schema that checks fields such as `depth` and `operation`
   * @category models
   */
  export interface Encoded {
    readonly depth: number
    readonly operation: O.Option<string>
    readonly timestamp: number
  }
}

/**
 * A node of an {@link EffectGraph}: its data, its id, its metadata and the id of its parent, if any.
 *
 * @category models
 */
export interface GraphNode<A> {
  readonly data: A
  readonly id: NodeId
  readonly metadata: NodeMetadata
  readonly parentId: O.Option<NodeId>
}

/**
 * Represents a directed edge in the graph, indicating a 'child' relationship.
 *
 * **Example** (Build a child edge)
 *
 * ```ts
 * import { GraphEdge } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * GraphEdge.make({ relation: "Child" }).relation
 * // => "Child"
 * ```
 *
 * @see {@link GraphEdge.Encoded} for the `relation` field
 * @category models
 */
export class GraphEdge extends S.Opaque<GraphEdge, { readonly brand: unique symbol }>()(
  S.Struct({
    relation: S.tag("Child").annotateKey({ description: "The edge's relation: the target is a child." })
  }).pipe(
    $I.annotate("GraphEdge", {
      description: "Represents a directed edge in the graph, indicating a 'child' relationship."
    })
  )
) {}

export declare namespace GraphEdge {
  /**
   * Encoded representation of {@link GraphEdge}.
   *
   * @see {@link GraphEdge} for the schema that checks the `relation` field
   * @category models
   */
  export interface Encoded {
    readonly relation: "Child"
  }
}

/**
 * An immutable directed graph of {@link GraphNode}s with indexes between node ids and graph indices.
 *
 * @category models
 */
export interface EffectGraph<A> {
  readonly graph: Graph.DirectedGraph<GraphNode<A>, GraphEdge>
  readonly indexToNodeId: HashMap.HashMap<Graph.NodeIndex, NodeId>
  readonly nodeIdToIndex: HashMap.HashMap<NodeId, Graph.NodeIndex>
}

/**
 * The parent and the operation of a node {@link makeNode} creates; each is `O.none()` when left out.
 *
 * @category models
 */
export interface MakeNodeOptions {
  readonly operation?: O.Option<string>
  readonly parentId?: O.Option<NodeId>
}

/**
 * Create a graph node with a generated id and a creation timestamp.
 *
 * **Details**
 *
 * A node with a parent starts at depth 1; {@link addNode} sets its real depth from the parent it finds in the graph.
 * An omitted parent or operation is `O.none()`, so `{}` makes a root node with no operation.
 *
 * **Example** (Create a root node)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { makeNode } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * Effect.runSync(makeNode("root", {})).metadata.depth
 * // => 0
 * ```
 *
 * @category constructors
 */
export const makeNode: {
  /**
   * Data-first: the data, then the options naming its parent id and operation.
   *
   * **Example** (Create a child node)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { NodeId, makeNode } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * Effect.runSync(makeNode("child", { parentId: O.some(NodeId.make("node-1")) })).metadata.depth
   * // => 1
   * ```
   */
  <A>(data: A, options: MakeNodeOptions): Effect.Effect<GraphNode<A>>
  /**
   * Data-last: the options naming the parent id and operation first, the data applied last.
   *
   * **Example** (Make child nodes with a maker)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { NodeId, makeNode } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * const child = makeNode({ operation: O.some("trim"), parentId: O.some(NodeId.make("node-1")) })
   * Effect.runSync(child("text")).metadata.operation
   * // => O.some("trim")
   * ```
   */
  (options: MakeNodeOptions): <A>(data: A) => Effect.Effect<GraphNode<A>>
} = dual(
  2,
  Effect.fn("makeNode")(function* <A>(data: A, options: MakeNodeOptions): Effect.fn.Return<GraphNode<A>> {
    const parent = O.flatten(O.fromUndefinedOr(options.parentId))
    const timestamp = yield* Clock.currentTimeMillis
    const id = yield* generateNodeId
    return {
      id,
      data,
      parentId: parent,
      metadata: NodeMetadata.make({
        operation: O.flatten(O.fromUndefinedOr(options.operation)),
        timestamp,
        depth: S.Natural.make(O.isSome(parent) ? 1 : 0)
      })
    }
  })
)

/**
 * Create an empty graph.
 *
 * **Example** (Count an empty graph)
 *
 * ```ts
 * import { empty, size } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * size(empty<string>())
 * // => 0
 * ```
 *
 * @category constructors
 */
export const empty = <A>(): EffectGraph<A> => ({
  graph: Graph.directed<GraphNode<A>, GraphEdge>(),
  nodeIdToIndex: HashMap.empty(),
  indexToNodeId: HashMap.empty()
})

/**
 * Add a node to a graph, linking it under its parent when the parent is in the graph.
 *
 * **Details**
 *
 * The node's depth becomes its parent's depth plus one; a parent id the graph does not hold counts as depth 0.
 *
 * **Example** (Add a child under a root)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { addNode, empty, makeNode, size } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * const program = Effect.gen(function* () {
 *   const root = yield* makeNode("root", {})
 *   const child = yield* makeNode("child", { parentId: O.some(root.id) })
 *   const withRoot = addNode(empty<string>(), root)
 *   return addNode(withRoot, child)
 * })
 * const graph = Effect.runSync(program)
 * size(graph)
 * // => 2
 * ```
 *
 * @category combinators
 */
export const addNode: {
  /**
   * Data-first: the graph, then the node.
   *
   * **Example** (Add a root node)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { addNode, empty, makeNode, size } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * size(addNode(empty<string>(), Effect.runSync(makeNode("root", {}))))
   * // => 1
   * ```
   */
  <A>(effectGraph: EffectGraph<A>, node: GraphNode<A>): EffectGraph<A>
  /**
   * Data-last: the node first, the graph applied last.
   *
   * **Example** (Add a root node in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { addNode, empty, makeNode, size } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * size(addNode(Effect.runSync(makeNode("root", {})))(empty<string>()))
   * // => 1
   * ```
   */
  <A>(node: GraphNode<A>): (effectGraph: EffectGraph<A>) => EffectGraph<A>
} = dual(2, <A>(effectGraph: EffectGraph<A>, node: GraphNode<A>): EffectGraph<A> => {
  const parentIndex = O.flatMap(node.parentId, (parentId) => HashMap.get(effectGraph.nodeIdToIndex, parentId))
  const nodeAtParentDepth: GraphNode<A> = O.match(node.parentId, {
    onNone: () => node,
    onSome: () => {
      const parentDepth = parentIndex.pipe(
        O.flatMap((idx) => Graph.getNode(effectGraph.graph, idx)),
        O.match({ onNone: () => 0, onSome: (parent) => parent.metadata.depth })
      )
      return {
        data: node.data,
        id: node.id,
        parentId: node.parentId,
        metadata: NodeMetadata.make(Struct.assign(node.metadata, { depth: S.Natural.make(parentDepth + 1) }))
      }
    }
  })

  let newNodeIndex: O.Option<Graph.NodeIndex> = O.none()
  const newGraph = Graph.mutate(effectGraph.graph, (mutable) => {
    const nodeIndex = Graph.addNode(mutable, nodeAtParentDepth)
    newNodeIndex = O.some(nodeIndex)
    O.map(parentIndex, (idx) => Graph.addEdge(mutable, idx, nodeIndex, GraphEdge.make({ relation: "Child" })))
  })

  return O.match(newNodeIndex, {
    onNone: () => effectGraph,
    onSome: (idx) => ({
      graph: newGraph,
      nodeIdToIndex: HashMap.set(effectGraph.nodeIdToIndex, nodeAtParentDepth.id, idx),
      indexToNodeId: HashMap.set(effectGraph.indexToNodeId, idx, nodeAtParentDepth.id)
    })
  })
})

/**
 * Create a graph holding one root node.
 *
 * **Example** (Create a one-node graph)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { singleton, size } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * const graph = Effect.runSync(singleton("root"))
 * size(graph)
 * // => 1
 * ```
 *
 * @category constructors
 */
export const singleton = Effect.fn("singleton")(function* <A>(data: A): Effect.fn.Return<EffectGraph<A>> {
  const node = yield* makeNode(data, {})
  return addNode(empty<A>(), node)
})

/**
 * Look up a node by its id.
 *
 * **Example** (Find a root by id)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import { getNode, getRoots, singleton } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * const graph = Effect.runSync(singleton("root"))
 * const root = O.fromUndefinedOr(getRoots(graph)[0])
 * root.pipe(O.flatMap((node) => getNode(graph, node.id)), O.isSome)
 * // => true
 * ```
 *
 * @category getters
 */
export const getNode: {
  /**
   * Data-first: the graph, then the node id.
   *
   * **Example** (Miss an unknown id)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { NodeId, empty, getNode } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * O.isNone(getNode(empty<string>(), NodeId.make("node-1")))
   * // => true
   * ```
   */
  <A>(graph: EffectGraph<A>, nodeId: NodeId): O.Option<GraphNode<A>>
  /**
   * Data-last: the node id first, the graph applied last.
   *
   * **Example** (Miss an unknown id in a pipe)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { NodeId, empty, getNode } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * O.isNone(getNode(NodeId.make("node-1"))(empty<string>()))
   * // => true
   * ```
   */
  <A>(nodeId: NodeId): (graph: EffectGraph<A>) => O.Option<GraphNode<A>>
} = dual(2, <A>(graph: EffectGraph<A>, nodeId: NodeId): O.Option<GraphNode<A>> =>
  graph.nodeIdToIndex.pipe(
    HashMap.get(nodeId),
    O.flatMap((idx) => Graph.getNode(graph.graph, idx))
  )
)

/**
 * List the children of a node; an unknown id has none.
 *
 * **Example** (List no children of an unknown id)
 *
 * ```ts
 * import { NodeId, empty, getChildren } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * getChildren(empty<string>(), NodeId.make("node-1")).length
 * // => 0
 * ```
 *
 * @category getters
 */
export const getChildren: {
  /**
   * Data-first: the graph, then the node id.
   *
   * **Example** (List the children of a leaf)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Effect from "effect/Effect"
   * import { getChildren, getRoots, singleton } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * const graph = Effect.runSync(singleton("root"))
   * A.flatMap(getRoots(graph), (root) => getChildren(graph, root.id)).length
   * // => 0
   * ```
   */
  <A>(graph: EffectGraph<A>, nodeId: NodeId): ReadonlyArray<GraphNode<A>>
  /**
   * Data-last: the node id first, the graph applied last.
   *
   * **Example** (List children in a pipe)
   *
   * ```ts
   * import { NodeId, empty, getChildren } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * getChildren(NodeId.make("node-1"))(empty<string>()).length
   * // => 0
   * ```
   */
  <A>(nodeId: NodeId): (graph: EffectGraph<A>) => ReadonlyArray<GraphNode<A>>
} = dual(2, <A>(graph: EffectGraph<A>, nodeId: NodeId): ReadonlyArray<GraphNode<A>> =>
  graph.nodeIdToIndex.pipe(
    HashMap.get(nodeId),
    O.match({
      onNone: A.empty<GraphNode<A>>,
      onSome: (idx) =>
        graph.graph.pipe(
          Graph.neighbors(idx),
          A.map((childIdx) => Graph.getNode(graph.graph, childIdx)),
          A.getSomes
        )
    })
  )
)

/**
 * List the nodes with no incoming edge.
 *
 * **Example** (List the root of a one-node graph)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import { getRoots, singleton } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * const graph = Effect.runSync(singleton("root"))
 * A.map(getRoots(graph), (root) => root.data)
 * // => ["root"]
 * ```
 *
 * @category getters
 */
export const getRoots = <A>(graph: EffectGraph<A>): ReadonlyArray<GraphNode<A>> =>
  graph.graph.pipe(
    Graph.externals({ direction: "incoming" }),
    Graph.indices,
    A.fromIterable,
    A.map((idx) => Graph.getNode(graph.graph, idx)),
    A.getSomes
  )

/**
 * A bottom-up fold step: a node and the folded values of its children give the node's value.
 *
 * @category models
 */
export type GraphAlgebra<A, B> = (step: { readonly node: GraphNode<A>; readonly children: ReadonlyArray<B> }) => B

/**
 * Fold a graph bottom-up (a catamorphism), one value per root.
 *
 * **Details**
 *
 * Each node is folded once; a node reached twice reuses its folded value. The algebra receives one object holding the
 * node and its children's folded values.
 *
 * **Example** (Count the nodes of a one-node graph)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { cata, singleton } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * const graph = Effect.runSync(singleton("root"))
 * Effect.runSync(cata(graph, (step: { readonly children: ReadonlyArray<number> }) => 1 + step.children.length))
 * // => [1]
 * ```
 *
 * @category combinators
 */
export const cata: {
  /**
   * Data-first: the graph, then the algebra.
   *
   * **Example** (Fold an empty graph)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { cata, empty } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * Effect.runSync(cata(empty<string>(), ({ node }) => node.data))
   * // => []
   * ```
   */
  <A, B>(graph: EffectGraph<A>, algebra: GraphAlgebra<A, B>): Effect.Effect<ReadonlyArray<B>, NodeNotFoundError>
  /**
   * Data-last: the algebra first, the graph applied last.
   *
   * **Example** (Fold an empty graph in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { cata, empty } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * Effect.runSync(cata<string, string>(({ node }) => node.data)(empty<string>()))
   * // => []
   * ```
   */
  <A, B>(algebra: GraphAlgebra<A, B>): (graph: EffectGraph<A>) => Effect.Effect<ReadonlyArray<B>, NodeNotFoundError>
} = dual(
  2,
  <A, B>(graph: EffectGraph<A>, algebra: GraphAlgebra<A, B>): Effect.Effect<ReadonlyArray<B>, NodeNotFoundError> => {
    const memo = MutableHashMap.empty<NodeId, B>()

    const go = Effect.fnUntraced(function* (nodeId: NodeId): Effect.fn.Return<B, NodeNotFoundError> {
      const cached = MutableHashMap.get(memo, nodeId)
      if (O.isSome(cached)) {
        return cached.value
      }
      const node = yield* Effect.fromOption(getNode(graph, nodeId)).pipe(
        Effect.mapError(() => NodeNotFoundError.make({ nodeId }))
      )
      const processedChildren = yield* Effect.all(
        A.map(getChildren(graph, nodeId), (child) => go(child.id)),
        { concurrency: 1 }
      )
      const result = algebra({ node, children: processedChildren })
      MutableHashMap.set(memo, nodeId, result)
      return result
    })

    return Effect.all(
      A.map(getRoots(graph), (root) => go(root.id)),
      { concurrency: 1 }
    )
  }
)

/**
 * An unfold step: a seed gives a node's data and the seeds of its children.
 *
 * @category models
 */
export type GraphCoalgebra<A, B> = (seed: B) => Effect.Effect<readonly [A, ReadonlyArray<B>]>

/**
 * Unfold a graph from a seed (an anamorphism), depth first.
 *
 * **Example** (Unfold a chain of three nodes)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ana, size } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * const graph = Effect.runSync(ana(2, (n: number) => Effect.succeed([`n${n}`, n > 0 ? [n - 1] : []] as const)))
 * size(graph)
 * // => 3
 * ```
 *
 * @category constructors
 */
export const ana: {
  /**
   * Data-first: the seed, then the coalgebra.
   *
   * **Example** (Unfold one node)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { ana, size } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * const graph = Effect.runSync(ana(0, (n: number) => Effect.succeed([`n${n}`, []] as const)))
   * size(graph)
   * // => 1
   * ```
   */
  <A, B>(seed: B, coalgebra: GraphCoalgebra<A, B>): Effect.Effect<EffectGraph<A>, NodeNotFoundError>
  /**
   * Data-last: the coalgebra first, the seed applied last.
   *
   * **Example** (Unfold one node in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { ana, size } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * const unfold = ana((n: number) => Effect.succeed([`n${n}`, []] as const))
   * const graph = Effect.runSync(unfold(0))
   * size(graph)
   * // => 1
   * ```
   */
  <A, B>(coalgebra: GraphCoalgebra<A, B>): (seed: B) => Effect.Effect<EffectGraph<A>, NodeNotFoundError>
} = dual(
  2,
  Effect.fnUntraced(function* <A, B>(
    seed: B,
    coalgebra: GraphCoalgebra<A, B>
  ): Effect.fn.Return<EffectGraph<A>, NodeNotFoundError> {
    let graph = empty<A>()

    const go = Effect.fnUntraced(function* (step: {
      readonly currentSeed: B
      readonly parentId: O.Option<NodeId>
    }): Effect.fn.Return<NodeId> {
      const [data, childSeeds] = yield* coalgebra(step.currentSeed)
      const node = yield* makeNode(data, { parentId: step.parentId })
      graph = addNode(graph, node)
      yield* Effect.all(
        A.map(childSeeds, (childSeed) => go({ currentSeed: childSeed, parentId: O.some(node.id) })),
        { concurrency: 1 }
      )
      return node.id
    })

    yield* go({ currentSeed: seed, parentId: O.none() })
    return graph
  })
)

/**
 * Transform every node's data, keeping ids, metadata and edges.
 *
 * **Example** (Measure a one-node graph)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import { getRoots, map, singleton } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * const graph = Effect.runSync(singleton("root"))
 * A.map(getRoots(map(graph, (s) => s.length)), (root) => root.data)
 * // => [4]
 * ```
 *
 * @category combinators
 */
export const map: {
  /**
   * Data-first: the graph, then the function.
   *
   * **Example** (Map an empty graph)
   *
   * ```ts
   * import { empty, map, size } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * size(map(empty<string>(), (s) => s.length))
   * // => 0
   * ```
   */
  <A, B>(graph: EffectGraph<A>, f: (a: A) => B): EffectGraph<B>
  /**
   * Data-last: the function first, the graph applied last.
   *
   * **Example** (Map an empty graph in a pipe)
   *
   * ```ts
   * import { empty, map, size } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * size(map((s: string) => s.length)(empty<string>()))
   * // => 0
   * ```
   */
  <A, B>(f: (a: A) => B): (graph: EffectGraph<A>) => EffectGraph<B>
} = dual(2, <A, B>(graph: EffectGraph<A>, f: (a: A) => B): EffectGraph<B> => {
  const nodeMap = MutableHashMap.empty<NodeId, Graph.NodeIndex>()
  const indexMap = MutableHashMap.empty<Graph.NodeIndex, Graph.NodeIndex>()

  const newGraph = Graph.directed<GraphNode<B>, GraphEdge>((mutable) => {
    for (const [oldIdx, node] of Graph.nodes(graph.graph)) {
      const mappedNode: GraphNode<B> = {
        data: f(node.data),
        id: node.id,
        metadata: node.metadata,
        parentId: node.parentId
      }
      const newIdx = Graph.addNode(mutable, mappedNode)
      MutableHashMap.set(nodeMap, node.id, newIdx)
      MutableHashMap.set(indexMap, oldIdx, newIdx)
    }
    for (const [, edge] of Graph.edges(graph.graph)) {
      O.map(
        O.all([MutableHashMap.get(indexMap, edge.source), MutableHashMap.get(indexMap, edge.target)]),
        ([from, to]) => Graph.addEdge(mutable, from, to, GraphEdge.make({ relation: "Child" }))
      )
    }
  })

  const entries = A.fromIterable(nodeMap)
  return {
    graph: newGraph,
    nodeIdToIndex: HashMap.fromIterable(A.map(entries, ([id, idx]) => [id, idx] as const)),
    indexToNodeId: HashMap.fromIterable(A.map(entries, ([id, idx]) => [idx, id] as const))
  }
})

/**
 * List every node of a graph.
 *
 * **Example** (List a one-node graph)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import { singleton, toArray } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * const graph = Effect.runSync(singleton("root"))
 * A.map(toArray(graph), (node) => node.data)
 * // => ["root"]
 * ```
 *
 * @category converting
 */
export const toArray = <A>(graph: EffectGraph<A>): ReadonlyArray<GraphNode<A>> =>
  A.fromIterable(graph.graph.pipe(Graph.nodes, Graph.values))

/**
 * Count the nodes of a graph.
 *
 * **Example** (Count a one-node graph)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { singleton, size } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * const graph = Effect.runSync(singleton("root"))
 * size(graph)
 * // => 1
 * ```
 *
 * @category getters
 */
export const size = <A>(graph: EffectGraph<A>): number => Graph.nodeCount(graph.graph)

/**
 * Render a graph as an indented tree, one line a node: `[operation] data`, `[root]` for a node no operation made.
 *
 * **Example** (Render a one-node graph)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { show, singleton } from "@beep/nlp-processing/Graph/EffectGraph"
 *
 * const graph = Effect.runSync(singleton("hello"))
 * show(graph, (s) => s)
 * // => "[root] hello"
 * ```
 *
 * @category formatting
 */
export const show: {
  /**
   * Data-first: the graph, then the data renderer.
   *
   * **Example** (Render an empty graph)
   *
   * ```ts
   * import { empty, show } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * show(empty<string>(), (s) => s)
   * // => ""
   * ```
   */
  <A>(graph: EffectGraph<A>, showData: (a: A) => string): string
  /**
   * Data-last: the data renderer first, the graph applied last.
   *
   * **Example** (Render an empty graph in a pipe)
   *
   * ```ts
   * import { empty, show } from "@beep/nlp-processing/Graph/EffectGraph"
   *
   * show((s: string) => s)(empty<string>())
   * // => ""
   * ```
   */
  <A>(showData: (a: A) => string): (graph: EffectGraph<A>) => string
} = dual(2, <A>(graph: EffectGraph<A>, showData: (a: A) => string): string => {
  const visited = MutableHashSet.empty<NodeId>()

  const visit = ({ indent, nodeId }: { readonly nodeId: NodeId; readonly indent: number }): ReadonlyArray<string> => {
    if (MutableHashSet.has(visited, nodeId)) return A.empty()
    MutableHashSet.add(visited, nodeId)
    return O.match(getNode(graph, nodeId), {
      onNone: A.empty<string>,
      onSome: (node) => {
        const label = O.match(node.metadata.operation, { onNone: () => "[root]", onSome: (op) => `[${op}]` })
        const line = `${Str.repeat("  ", indent)}${label} ${showData(node.data)}`
        return A.prepend(
          A.flatMap(getChildren(graph, nodeId), (child) => visit({ nodeId: child.id, indent: indent + 1 })),
          line
        )
      }
    })
  }

  return A.join(
    A.flatMap(getRoots(graph), (root) => visit({ nodeId: root.id, indent: 0 })),
    "\n"
  )
})
