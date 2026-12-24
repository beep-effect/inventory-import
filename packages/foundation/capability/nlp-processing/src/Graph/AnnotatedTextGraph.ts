/**
 * A text graph that also holds linguistic annotations.
 *
 * **Details**
 *
 * Next to the structural {@link TextNode}s of a document and its sentences, the graph holds part-of-speech, lemma,
 * named-entity, dependency and relation nodes, each hanging from the sentence it was read from. The annotations come
 * from the {@link Backend.NLPBackend} in the context.
 *
 * Each annotation pass is idempotent: a sentence that already has an annotation of the pass's kind is skipped.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Graph from "effect/Graph"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import * as Backend from "../Backend/NLPBackend.ts"
import { $I } from "../internal/identity.ts"
import * as Obs from "../internal/observability.ts"
import {
  DependencyNode,
  EntityNode,
  LemmaNode,
  POSNode,
  RelationNode,
  TextEdge,
  TextEdgeRelation,
  TextNode,
  TextNodeType
} from "./Schema.schema.ts"
import { makeTextNode } from "./TextGraph.ts"

/**
 * A structural text node or a linguistic-annotation node
 *
 * **Example** (Check a part-of-speech node)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { AnnotatedNode } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 * import { POSNode } from "@beep/nlp-processing/Graph/Schema"
 *
 * S.is(AnnotatedNode)(POSNode.make({ position: 0, tag: "NN", text: "Hello", timestamp: 0 }))
 * // => true
 * ```
 *
 * @see {@link AnnotatedNode.Encoded} for the input alternatives including `TextNode.Encoded` and `POSNode.Encoded`
 * @category models
 */
export const AnnotatedNode = S.Union([TextNode, POSNode, EntityNode, LemmaNode, DependencyNode, RelationNode]).pipe(
  $I.annotate("AnnotatedNode", { description: "A structural text node or a linguistic-annotation node" })
)

export type AnnotatedNode = typeof AnnotatedNode.Type

export declare namespace AnnotatedNode {
  /**
   * Wire shape of an {@link AnnotatedNode}.
   *
   * @see {@link AnnotatedNode} for the schema that distinguishes the cases including `TextNode.Encoded` and `POSNode.Encoded`
   * @category models
   */
  export type Encoded =
    | TextNode.Encoded
    | POSNode.Encoded
    | EntityNode.Encoded
    | LemmaNode.Encoded
    | DependencyNode.Encoded
    | RelationNode.Encoded
}

/**
 * Whether an annotated node is a structural text node.
 *
 * **Example** (Tell a text node apart)
 *
 * ```ts
 * import { isTextNode } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 * import { TextNode } from "@beep/nlp-processing/Graph/Schema"
 *
 * isTextNode(TextNode.make({ text: "Hi.", timestamp: 0, type: "Sentence" }))
 * // => true
 * ```
 *
 * @category predicates
 */
export const isTextNode: (node: AnnotatedNode) => node is TextNode = S.is(TextNode)

/**
 * Whether an annotated node is a part-of-speech node.
 *
 * **Example** (Tell a part-of-speech node apart)
 *
 * ```ts
 * import { isPOSNode } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 * import { POSNode } from "@beep/nlp-processing/Graph/Schema"
 *
 * isPOSNode(POSNode.make({ position: 0, tag: "NN", text: "Hello", timestamp: 0 }))
 * // => true
 * ```
 *
 * @category predicates
 */
export const isPOSNode: (node: AnnotatedNode) => node is POSNode = S.is(POSNode)

/**
 * Whether an annotated node is a named-entity node.
 *
 * **Example** (A text node is not an entity)
 *
 * ```ts
 * import { isEntityNode } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 * import { TextNode } from "@beep/nlp-processing/Graph/Schema"
 *
 * isEntityNode(TextNode.make({ text: "Hi.", timestamp: 0, type: "Sentence" }))
 * // => false
 * ```
 *
 * @category predicates
 */
export const isEntityNode: (node: AnnotatedNode) => node is EntityNode = S.is(EntityNode)

/**
 * Whether an annotated node is a lemma node.
 *
 * **Example** (Tell a lemma node apart)
 *
 * ```ts
 * import { isLemmaNode } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 * import { LemmaNode } from "@beep/nlp-processing/Graph/Schema"
 *
 * isLemmaNode(LemmaNode.make({ lemma: "run", position: 0, timestamp: 0, tokenText: "running" }))
 * // => true
 * ```
 *
 * @category predicates
 */
export const isLemmaNode: (node: AnnotatedNode) => node is LemmaNode = S.is(LemmaNode)

/**
 * Whether an annotated node is a dependency arc.
 *
 * **Example** (A text node is not a dependency)
 *
 * ```ts
 * import { isDependencyNode } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 * import { TextNode } from "@beep/nlp-processing/Graph/Schema"
 *
 * isDependencyNode(TextNode.make({ text: "Hi.", timestamp: 0, type: "Sentence" }))
 * // => false
 * ```
 *
 * @category predicates
 */
export const isDependencyNode: (node: AnnotatedNode) => node is DependencyNode = S.is(DependencyNode)

/**
 * Whether an annotated node is a semantic relation.
 *
 * **Example** (A text node is not a relation)
 *
 * ```ts
 * import { isRelationNode } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 * import { TextNode } from "@beep/nlp-processing/Graph/Schema"
 *
 * isRelationNode(TextNode.make({ text: "Hi.", timestamp: 0, type: "Sentence" }))
 * // => false
 * ```
 *
 * @category predicates
 */
export const isRelationNode: (node: AnnotatedNode) => node is RelationNode = S.is(RelationNode)

/**
 * A text graph holding annotation nodes as well as structural ones.
 *
 * @category models
 */
export type AnnotatedTextGraph = Graph.DirectedGraph<AnnotatedNode, TextEdge>

/**
 * An annotated text graph open for changes inside `Graph.mutate`.
 *
 * @category models
 */
export type MutableAnnotatedTextGraph = Graph.MutableDirectedGraph<AnnotatedNode, TextEdge>

/**
 * An empty annotated text graph.
 *
 * **Example** (Count the nodes of an empty graph)
 *
 * ```ts
 * import { empty, nodeCount } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * nodeCount(empty())
 * // => 0
 * ```
 *
 * @category constructors
 */
export const empty = (): AnnotatedTextGraph => Graph.directed<AnnotatedNode, TextEdge>()

class AnnotationOptions extends S.Opaque<AnnotationOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    includeDependencies: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false)),
      S.annotateKey({ description: "Add syntactic-dependency annotations (default false; expensive)." })
    ),
    includeEntities: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultTypeKey(Effect.succeed(true)),
      S.annotateKey({ description: "Add named-entity annotations (default true)." })
    ),
    includeLemmas: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultTypeKey(Effect.succeed(true)),
      S.annotateKey({ description: "Add lemma annotations (default true)." })
    ),
    includePOS: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultTypeKey(Effect.succeed(true)),
      S.annotateKey({ description: "Add part-of-speech annotations (default true)." })
    )
  }).pipe(
    $I.annotate("AnnotationOptions", {
      description: "Which annotation strata an annotated document graph gets"
    })
  )
) {}

/**
 * Which annotation passes {@link fromDocumentAnnotated} runs; every flag is optional.
 *
 * **Details**
 *
 * Part-of-speech, lemma and entity passes run unless turned off; the dependency pass runs only when turned on.
 *
 * @category models
 */
export type AnnotationOptionsInput = (typeof AnnotationOptions)["~type.make.in"]

interface SentenceAnnotationConfig<N extends AnnotatedNode> {
  readonly collect: (
    backend: Backend.NLPBackendShape
  ) => (text: string) => Effect.Effect<ReadonlyArray<N>, Backend.NLPBackendError>
  readonly graph: AnnotatedTextGraph
  readonly hasAnnotation: (node: AnnotatedNode) => node is N
  readonly relation: TextEdge["relation"]
}

const addSentenceAnnotations = Effect.fn("AnnotatedTextGraph.addSentenceAnnotations")(function* <
  N extends AnnotatedNode
>(
  config: SentenceAnnotationConfig<N>
): Effect.fn.Return<AnnotatedTextGraph, Backend.NLPBackendError, Backend.NLPBackend> {
  const backend = yield* Backend.NLPBackend
  const collect = config.collect(backend)
  const result = yield* config.graph.pipe(
    Graph.findNodes<AnnotatedNode>(TextNode.guards.Sentence),
    Effect.reduce(
      () => config.graph,
      (current, sentenceIndex) =>
        config.graph.pipe(
          Graph.getNode(sentenceIndex),
          O.filter(isTextNode),
          O.match({
            onNone: () => Effect.succeed(current),
            onSome: (sentence) =>
              current.pipe(
                Graph.neighbors(sentenceIndex),
                A.some((childIndex) => current.pipe(Graph.getNode(childIndex), O.exists(config.hasAnnotation)))
              )
                ? Effect.succeed(current)
                : collect(sentence.text).pipe(
                    Effect.map((annotations) =>
                      Graph.mutate(current, (mutable) => {
                        A.forEach(annotations, (annotation) => {
                          const annotationIndex = Graph.addNode(mutable, annotation)
                          Graph.addEdge(
                            mutable,
                            sentenceIndex,
                            annotationIndex,
                            TextEdge.make({ relation: config.relation })
                          )
                        })
                      })
                    )
                  )
          })
        )
    )
  )
  yield* Obs.noteNlpStep("addSentenceAnnotations")
  return result
}, Obs.observeNlpWorkflow("AnnotatedTextGraph.addSentenceAnnotations"))

/**
 * Add part-of-speech nodes under every sentence that has none.
 *
 * **Example** (Describe a part-of-speech pass)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { addPOSAnnotations, empty } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * empty().pipe(addPOSAnnotations, Effect.isEffect)
 * // => true
 * ```
 *
 * @category programs
 */
export const addPOSAnnotations = (
  graph: AnnotatedTextGraph
): Effect.Effect<AnnotatedTextGraph, Backend.NLPBackendError, Backend.NLPBackend> =>
  addSentenceAnnotations({
    collect: (backend) => backend.posTag,
    graph,
    hasAnnotation: isPOSNode,
    relation: TextEdgeRelation.Enum.Contains
  })

/**
 * Add lemma nodes under every sentence that has none.
 *
 * **Example** (Describe a lemma pass)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { addLemmaAnnotations, empty } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * empty().pipe(addLemmaAnnotations, Effect.isEffect)
 * // => true
 * ```
 *
 * @category programs
 */
export const addLemmaAnnotations = (
  graph: AnnotatedTextGraph
): Effect.Effect<AnnotatedTextGraph, Backend.NLPBackendError, Backend.NLPBackend> =>
  addSentenceAnnotations({
    collect: (backend) => backend.lemmatize,
    graph,
    hasAnnotation: isLemmaNode,
    relation: TextEdgeRelation.Enum.Contains
  })

/**
 * Add named-entity nodes under every sentence that has none, each linked as an entity mention.
 *
 * **Example** (Describe an entity pass)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { addEntityAnnotations, empty } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * empty().pipe(addEntityAnnotations, Effect.isEffect)
 * // => true
 * ```
 *
 * @category programs
 */
export const addEntityAnnotations = (
  graph: AnnotatedTextGraph
): Effect.Effect<AnnotatedTextGraph, Backend.NLPBackendError, Backend.NLPBackend> =>
  addSentenceAnnotations({
    collect: (backend) => backend.extractEntities,
    graph,
    hasAnnotation: isEntityNode,
    relation: TextEdgeRelation.Enum.EntityMention
  })

/**
 * Add dependency arcs under every sentence that has none.
 *
 * **Example** (Describe a dependency pass)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { addDependencyAnnotations, empty } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * empty().pipe(addDependencyAnnotations, Effect.isEffect)
 * // => true
 * ```
 *
 * @category programs
 */
export const addDependencyAnnotations = (
  graph: AnnotatedTextGraph
): Effect.Effect<AnnotatedTextGraph, Backend.NLPBackendError, Backend.NLPBackend> =>
  addSentenceAnnotations({
    collect: (backend) => backend.parseDependencies,
    graph,
    hasAnnotation: isDependencyNode,
    relation: TextEdgeRelation.Enum.HeadOf
  })

/**
 * Build an annotated document graph: the document node, a sentence node per sentence the backend finds, and the
 * annotation passes the options ask for.
 *
 * **Details**
 *
 * Part-of-speech, lemma and entity passes run unless turned off; the dependency pass runs only when turned on. The
 * run is recorded as the `AnnotatedTextGraph.fromDocument` workflow.
 *
 * @category programs
 */
export const fromDocumentAnnotated: {
  /**
   * Data-last: the options first, the text applied last.
   *
   * **Example** (Describe a build with only part-of-speech tags)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { fromDocumentAnnotated } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
   *
   * const build = fromDocumentAnnotated({ includeEntities: false, includeLemmas: false })
   * Effect.isEffect(build("One two three."))
   * // => true
   * ```
   */
  (
    options: AnnotationOptionsInput
  ): (text: string) => Effect.Effect<AnnotatedTextGraph, Backend.NLPBackendError, Backend.NLPBackend>
  /**
   * Data-first: the text, then the options; `{}` runs the default passes.
   *
   * **Example** (Describe a build with the default passes)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { fromDocumentAnnotated } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
   *
   * Effect.isEffect(fromDocumentAnnotated("Apple makes phones.", {}))
   * // => true
   * ```
   */
  (
    text: string,
    options: AnnotationOptionsInput
  ): Effect.Effect<AnnotatedTextGraph, Backend.NLPBackendError, Backend.NLPBackend>
} = dual(
  2,
  Effect.fn("AnnotatedTextGraph.fromDocument")(function* (
    text: string,
    options: AnnotationOptionsInput
  ): Effect.fn.Return<AnnotatedTextGraph, Backend.NLPBackendError, Backend.NLPBackend> {
    const backend = yield* Backend.NLPBackend
    const resolved = AnnotationOptions.make({ ...options })
    const sentences = yield* backend.sentencize(text)
    const docNode = yield* makeTextNode({ operation: O.some("root"), text, type: TextNodeType.Enum.Document })
    const sentenceNodes = yield* Effect.forEach(
      sentences,
      (sentence) => makeTextNode({ operation: O.some("sentencize"), text: sentence, type: TextNodeType.Enum.Sentence }),
      { concurrency: 1 }
    )
    const structural: AnnotatedTextGraph = Graph.directed<AnnotatedNode, TextEdge>((mutable) => {
      const docIndex = Graph.addNode(mutable, docNode)
      A.forEach(sentenceNodes, (sentenceNode) => {
        const sentenceIndex = Graph.addNode(mutable, sentenceNode)
        Graph.addEdge(mutable, docIndex, sentenceIndex, TextEdge.make({ relation: TextEdgeRelation.Enum.Contains }))
      })
    })
    const withPOS = resolved.includePOS ? yield* addPOSAnnotations(structural) : structural
    const withLemmas = resolved.includeLemmas ? yield* addLemmaAnnotations(withPOS) : withPOS
    const withEntities = resolved.includeEntities ? yield* addEntityAnnotations(withLemmas) : withLemmas
    const graph = resolved.includeDependencies ? yield* addDependencyAnnotations(withEntities) : withEntities
    yield* Obs.noteNlpStep("fromDocumentAnnotated")
    return graph
  }, Obs.observeNlpWorkflow("AnnotatedTextGraph.fromDocument"))
)

/**
 * One node of an annotated graph with its index.
 *
 * @category models
 */
export interface IndexedNode<K extends AnnotatedNode> {
  readonly index: Graph.NodeIndex
  readonly node: K
}

const entriesWhere: {
  <K extends AnnotatedNode>(
    refine: (node: AnnotatedNode) => node is K
  ): (graph: AnnotatedTextGraph) => ReadonlyArray<IndexedNode<K>>
  <K extends AnnotatedNode>(
    graph: AnnotatedTextGraph,
    refine: (node: AnnotatedNode) => node is K
  ): ReadonlyArray<IndexedNode<K>>
} = dual(
  2,
  <K extends AnnotatedNode>(
    graph: AnnotatedTextGraph,
    refine: (node: AnnotatedNode) => node is K
  ): ReadonlyArray<IndexedNode<K>> =>
    graph.pipe(
      Graph.nodes,
      Graph.entries,
      A.fromIterable,
      A.map(([index, node]) => (refine(node) ? O.some({ index, node }) : O.none())),
      A.getSomes
    )
)

/**
 * Every part-of-speech node with its index.
 *
 * **Example** (No tags in an empty graph)
 *
 * ```ts
 * import { empty, getPOSNodes } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * getPOSNodes(empty())
 * // => []
 * ```
 *
 * @category getters
 */
export const getPOSNodes = (graph: AnnotatedTextGraph): ReadonlyArray<IndexedNode<POSNode>> =>
  entriesWhere(graph, isPOSNode)

/**
 * Every named-entity node with its index.
 *
 * **Example** (No entities in an empty graph)
 *
 * ```ts
 * import { empty, getEntityNodes } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * getEntityNodes(empty())
 * // => []
 * ```
 *
 * @category getters
 */
export const getEntityNodes = (graph: AnnotatedTextGraph): ReadonlyArray<IndexedNode<EntityNode>> =>
  entriesWhere(graph, isEntityNode)

/**
 * Every lemma node with its index.
 *
 * **Example** (No lemmas in an empty graph)
 *
 * ```ts
 * import { empty, getLemmaNodes } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * getLemmaNodes(empty())
 * // => []
 * ```
 *
 * @category getters
 */
export const getLemmaNodes = (graph: AnnotatedTextGraph): ReadonlyArray<IndexedNode<LemmaNode>> =>
  entriesWhere(graph, isLemmaNode)

/**
 * Every structural text node with its index.
 *
 * **Example** (No text nodes in an empty graph)
 *
 * ```ts
 * import { empty, getTextNodes } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * getTextNodes(empty())
 * // => []
 * ```
 *
 * @category getters
 */
export const getTextNodes = (graph: AnnotatedTextGraph): ReadonlyArray<IndexedNode<TextNode>> =>
  entriesWhere(graph, isTextNode)

/**
 * The entity nodes of one entity type.
 *
 * @category getters
 */
export const filterEntitiesByType: {
  /**
   * Data-last: the entity type first, the graph applied last.
   *
   * **Example** (No organizations in an empty graph, in a pipe)
   *
   * ```ts
   * import { empty, filterEntitiesByType } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
   *
   * filterEntitiesByType("ORG")(empty())
   * // => []
   * ```
   */
  (entityType: string): (graph: AnnotatedTextGraph) => ReadonlyArray<EntityNode>
  /**
   * Data-first: the graph, then the entity type.
   *
   * **Example** (No people in an empty graph)
   *
   * ```ts
   * import { empty, filterEntitiesByType } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
   *
   * filterEntitiesByType(empty(), "PERSON")
   * // => []
   * ```
   */
  (graph: AnnotatedTextGraph, entityType: string): ReadonlyArray<EntityNode>
} = dual(2, (graph: AnnotatedTextGraph, entityType: string): ReadonlyArray<EntityNode> =>
  graph.pipe(
    getEntityNodes,
    A.filter((item) => item.node.entityType === entityType),
    A.map((item) => item.node)
  )
)

/**
 * The part-of-speech nodes of one tag.
 *
 * @category getters
 */
export const filterByPOSTag: {
  /**
   * Data-last: the tag first, the graph applied last.
   *
   * **Example** (No nouns in an empty graph, in a pipe)
   *
   * ```ts
   * import { empty, filterByPOSTag } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
   *
   * filterByPOSTag("NN")(empty())
   * // => []
   * ```
   */
  (tag: string): (graph: AnnotatedTextGraph) => ReadonlyArray<POSNode>
  /**
   * Data-first: the graph, then the tag.
   *
   * **Example** (No verbs in an empty graph)
   *
   * ```ts
   * import { empty, filterByPOSTag } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
   *
   * filterByPOSTag(empty(), "VB")
   * // => []
   * ```
   */
  (graph: AnnotatedTextGraph, tag: string): ReadonlyArray<POSNode>
} = dual(2, (graph: AnnotatedTextGraph, tag: string): ReadonlyArray<POSNode> =>
  graph.pipe(
    getPOSNodes,
    A.filter((item) => item.node.tag === tag),
    A.map((item) => item.node)
  )
)

/**
 * How many nodes of each kind the graph holds: text, part of speech, entity, lemma, dependency and relation.
 *
 * **Example** (Count an empty graph)
 *
 * ```ts
 * import { countNodesByType, empty } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * countNodesByType(empty()).text
 * // => 0
 * ```
 *
 * @category getters
 */
export const countNodesByType = (graph: AnnotatedTextGraph): Record<string, number> =>
  graph.pipe(
    toArray,
    A.reduce({ dependency: 0, entity: 0, lemma: 0, pos: 0, relation: 0, text: 0 }, (counts, node) => {
      if (isTextNode(node)) return R.set(counts, "text", Num.increment(counts.text))
      if (isPOSNode(node)) return R.set(counts, "pos", Num.increment(counts.pos))
      if (isEntityNode(node)) return R.set(counts, "entity", Num.increment(counts.entity))
      if (isLemmaNode(node)) return R.set(counts, "lemma", Num.increment(counts.lemma))
      if (isDependencyNode(node)) return R.set(counts, "dependency", Num.increment(counts.dependency))
      return R.set(counts, "relation", Num.increment(counts.relation))
    })
  )

/**
 * Every node of the graph, in index order.
 *
 * **Example** (List an empty graph)
 *
 * ```ts
 * import { empty, toArray } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * toArray(empty())
 * // => []
 * ```
 *
 * @category converting
 */
export const toArray = (graph: AnnotatedTextGraph): ReadonlyArray<AnnotatedNode> =>
  graph.pipe(Graph.nodes, Graph.values, A.fromIterable)

/**
 * How many nodes the graph holds.
 *
 * **Example** (Count the nodes)
 *
 * ```ts
 * import { empty, nodeCount } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * nodeCount(empty())
 * // => 0
 * ```
 *
 * @category getters
 */
export const nodeCount = (graph: AnnotatedTextGraph): number => Graph.nodeCount(graph)

/**
 * The indices of the nodes no edge enters.
 *
 * **Example** (No roots in an empty graph)
 *
 * ```ts
 * import { empty, getRoots } from "@beep/nlp-processing/Graph/AnnotatedTextGraph"
 *
 * getRoots(empty())
 * // => []
 * ```
 *
 * @category getters
 */
export const getRoots = (graph: AnnotatedTextGraph): ReadonlyArray<Graph.NodeIndex> =>
  graph.pipe(Graph.externals({ direction: "incoming" }), Graph.indices, A.fromIterable)
