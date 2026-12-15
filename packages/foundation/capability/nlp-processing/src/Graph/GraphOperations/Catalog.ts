/**
 * A library of standard NLP graph operations the graph executor can apply to a text graph.
 *
 * **Details**
 *
 * The linguistic operations are backed by the pluggable `NLPBackend` (so they require it in their context `R` and
 * fail with `NLPBackendError`); the pure string operations are context-free transformations. Node creation is
 * effectful (`EffectGraph.makeNode` reads `Clock` and `Random`), so each run goes through `Effect.forEach`. Text
 * utilities such as paragraphing, whitespace normalization and stemming are not backend operations; they live on the
 * Core and tool layers.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Struct from "effect/Struct"

import { iri } from "@beep/rdf/Registry"
import { TermIri } from "@beep/rdf/Term"

import * as Backend from "../../Backend/NLPBackend.ts"
import type { GraphNode } from "../EffectGraph.ts"
import { makeNode } from "../EffectGraph.ts"
import type { DependencyNode, EntityNode, LemmaNode, POSNode, RelationNode } from "../Schema.schema.ts"
import { CatalogInvariant } from "./Errors.schema.ts"
import * as Op from "./Operation.ts"
import { OperationCategory } from "./Types.ts"

const sentencizeTerm = TermIri.make(iri("operation:Sentencize"))
const tokenizeTerm = TermIri.make(iri("operation:Tokenize"))
const posTagTerm = TermIri.make(iri("operation:PosTag"))
const lemmatizeTerm = TermIri.make(iri("operation:Lemmatize"))
const extractEntitiesTerm = TermIri.make(iri("operation:ExtractEntities"))
const parseDependenciesTerm = TermIri.make(iri("operation:ParseDependencies"))
const extractRelationsTerm = TermIri.make(iri("operation:ExtractRelations"))

const toLowerCaseTerm = TermIri.make(iri("operation:ToLowerCase"))
const toUpperCaseTerm = TermIri.make(iri("operation:ToUpperCase"))
const trimTerm = TermIri.make(iri("operation:Trim"))

/** A backend-backed expansion: asks the backend for the leaf's values and mints one child node for each. */
const backendStep = <B>(step: {
  readonly name: TermIri
  readonly span: string
  readonly read: (
    backend: Backend.NLPBackendShape
  ) => (text: string) => Effect.Effect<ReadonlyArray<B>, Backend.NLPBackendError>
}): Op.GraphOperation<string, B, Backend.NLPBackend, Backend.NLPBackendError> =>
  Op.make({
    category: OperationCategory.Enum.Expansion,
    operation: {
      name: step.name,
      run: Effect.fn(step.span)(function* (
        node: GraphNode<string>
      ): Effect.fn.Return<ReadonlyArray<GraphNode<B>>, Backend.NLPBackendError, Backend.NLPBackend> {
        const backend = yield* Backend.NLPBackend
        const values = yield* step.read(backend)(node.data)
        return yield* Effect.forEach(values, makeNode({ operation: O.some(step.name), parentId: O.some(node.id) }), {
          concurrency: 1
        })
      })
    }
  })

// A string transformation run by decoding through a schema that owns it. The schema decodes every string, so a refusal
// is a broken invariant, raised as a defect: the operation keeps no error channel.
const schemaStep = (step: {
  readonly name: TermIri
  readonly label: string
  readonly schema: S.Codec<string, string>
}): Op.GraphOperation<string, string> => {
  const decode = S.decodeEffect(step.schema)
  return Op.make({
    category: OperationCategory.Enum.Transformation,
    operation: {
      name: step.name,
      run: Effect.fnUntraced(function* (node: GraphNode<string>): Effect.fn.Return<ReadonlyArray<GraphNode<string>>> {
        const value = yield* decode(node.data).pipe(
          Effect.catch(() => Effect.die(CatalogInvariant.make({ operation: step.label })))
        )
        return yield* Effect.forEach(
          A.of(value),
          makeNode({ operation: O.some(step.name), parentId: O.some(node.id) }),
          {
            concurrency: 1
          }
        )
      })
    }
  })
}

/**
 * Backend-backed operation that splits document text into sentence children.
 *
 * **Details**
 *
 * Each detected sentence becomes a child node of the source leaf. Execution requires `NLPBackend`; backend failures
 * are captured through the operation's typed error channel.
 *
 * **Example** (Read the sentencize category)
 *
 * ```ts
 * import { sentencize } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 * import { OperationCategory } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * sentencize.category === OperationCategory.Enum.Expansion
 * // => true
 * ```
 *
 * @category constants
 */
export const sentencize: Op.GraphOperation<string, string, Backend.NLPBackend, Backend.NLPBackendError> = backendStep({
  name: sentencizeTerm,
  span: "Catalog.sentencize",
  read: (backend) => backend.sentencize
})

/**
 * Backend-backed operation that splits text into token children.
 *
 * **Details**
 *
 * Tokenization expands one input leaf into zero or more token payloads while the graph executor handles parent
 * linkage and result caching.
 *
 * **Example** (Read the tokenize term)
 *
 * ```ts
 * import { tokenize } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 *
 * tokenize.operation.name
 * // => "https://beep-effect.com/ns/operation/Tokenize"
 * ```
 *
 * @category constants
 */
export const tokenize: Op.GraphOperation<string, string, Backend.NLPBackend, Backend.NLPBackendError> = backendStep({
  name: tokenizeTerm,
  span: "Catalog.tokenize",
  read: (backend) => backend.tokenize
})

/**
 * Backend-backed operation that emits part-of-speech annotation nodes.
 *
 * **Details**
 *
 * Apply this to token or sentence leaves depending on the backend's contract. The emitted `POSNode`s retain token
 * text, tag, position, timestamp, and optional metadata supplied by the backend.
 *
 * **Example** (Read the posTag term)
 *
 * ```ts
 * import { posTag } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 *
 * posTag.operation.name
 * // => "https://beep-effect.com/ns/operation/PosTag"
 * ```
 *
 * @category constants
 */
export const posTag: Op.GraphOperation<string, POSNode, Backend.NLPBackend, Backend.NLPBackendError> = backendStep({
  name: posTagTerm,
  span: "Catalog.posTag",
  read: (backend) => backend.posTag
})

/**
 * Backend-backed operation that emits canonical lemma nodes.
 *
 * **Details**
 *
 * Lemma nodes are child annotations of the source text leaf; repeated execution can be cached by operation name and
 * source node id.
 *
 * **Example** (Read the lemmatize term)
 *
 * ```ts
 * import { lemmatize } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 *
 * lemmatize.operation.name
 * // => "https://beep-effect.com/ns/operation/Lemmatize"
 * ```
 *
 * @category constants
 */
export const lemmatize: Op.GraphOperation<string, LemmaNode, Backend.NLPBackend, Backend.NLPBackendError> = backendStep(
  {
    name: lemmatizeTerm,
    span: "Catalog.lemmatize",
    read: (backend) => backend.lemmatize
  }
)

/**
 * Backend-backed operation that emits named-entity annotation nodes.
 *
 * **Details**
 *
 * Entity spans are relative to the source text payload supplied to the backend.
 *
 * **Example** (Read the extractEntities term)
 *
 * ```ts
 * import { extractEntities } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 *
 * extractEntities.operation.name
 * // => "https://beep-effect.com/ns/operation/ExtractEntities"
 * ```
 *
 * @category constants
 */
export const extractEntities: Op.GraphOperation<string, EntityNode, Backend.NLPBackend, Backend.NLPBackendError> =
  backendStep({
    name: extractEntitiesTerm,
    span: "Catalog.extractEntities",
    read: (backend) => backend.extractEntities
  })

/**
 * Backend-backed operation that emits syntactic dependency arcs for a sentence.
 *
 * **Details**
 *
 * The operation is intended for sentence-like leaves. Feed it token fragments only when the active backend accepts
 * token-local dependency parsing.
 *
 * **Example** (Read the parseDependencies term)
 *
 * ```ts
 * import { parseDependencies } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 *
 * parseDependencies.operation.name
 * // => "https://beep-effect.com/ns/operation/ParseDependencies"
 * ```
 *
 * @category constants
 */
export const parseDependencies: Op.GraphOperation<string, DependencyNode, Backend.NLPBackend, Backend.NLPBackendError> =
  backendStep({
    name: parseDependenciesTerm,
    span: "Catalog.parseDependencies",
    read: (backend) => backend.parseDependencies
  })

/**
 * Backend-backed operation that emits semantic relation annotations.
 *
 * **Details**
 *
 * Relation extraction typically assumes entity context is recoverable from the source text or backend model. The
 * graph operation itself only receives one leaf payload and does not inspect sibling entity nodes.
 *
 * **Example** (Read the extractRelations term)
 *
 * ```ts
 * import { extractRelations } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 *
 * extractRelations.operation.name
 * // => "https://beep-effect.com/ns/operation/ExtractRelations"
 * ```
 *
 * @category constants
 */
export const extractRelations: Op.GraphOperation<string, RelationNode, Backend.NLPBackend, Backend.NLPBackendError> =
  backendStep({
    name: extractRelationsTerm,
    span: "Catalog.extractRelations",
    read: (backend) => backend.extractRelations
  })

/**
 * Pure transformation that lowercases each source leaf.
 *
 * **Example** (Read the toLowerCase category)
 *
 * ```ts
 * import { toLowerCase } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 * import { OperationCategory } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 *
 * toLowerCase.category === OperationCategory.Enum.Transformation
 * // => true
 * ```
 *
 * @category constants
 */
export const toLowerCase: Op.GraphOperation<string, string> = schemaStep({
  name: toLowerCaseTerm,
  label: "Catalog.toLowerCase",
  schema: S.String.pipe(S.decodeTo(S.String, SchemaTransformation.toLowerCase()))
})

/**
 * Pure transformation that uppercases each source leaf.
 *
 * **Example** (Read the toUpperCase term)
 *
 * ```ts
 * import { toUpperCase } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 *
 * toUpperCase.operation.name
 * // => "https://beep-effect.com/ns/operation/ToUpperCase"
 * ```
 *
 * @category constants
 */
export const toUpperCase: Op.GraphOperation<string, string> = schemaStep({
  name: toUpperCaseTerm,
  label: "Catalog.toUpperCase",
  schema: S.String.pipe(S.decodeTo(S.String, SchemaTransformation.toUpperCase()))
})

/**
 * Pure transformation that trims leading and trailing whitespace.
 *
 * **Example** (Read the trim term)
 *
 * ```ts
 * import { trim } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 *
 * trim.operation.name
 * // => "https://beep-effect.com/ns/operation/Trim"
 * ```
 *
 * @category constants
 */
export const trim: Op.GraphOperation<string, string> = schemaStep({
  name: trimTerm,
  label: "Catalog.trim",
  schema: S.String.pipe(S.decodeTo(S.String, SchemaTransformation.trim()))
})

/**
 * Standard operations keyed by their public catalog names.
 *
 * **Details**
 *
 * Backend-backed entries require `NLPBackend` when executed. Pure string transformations can run with only the graph
 * executor and result store.
 *
 * **Example** (Read the tokenize entry's term)
 *
 * ```ts
 * import { StandardOperations } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 *
 * StandardOperations.tokenize.operation.name
 * // => "https://beep-effect.com/ns/operation/Tokenize"
 * ```
 *
 * @category constants
 */
export const StandardOperations = {
  extractEntities,
  extractRelations,
  lemmatize,
  parseDependencies,
  posTag,
  sentencize,
  toLowerCase,
  toUpperCase,
  tokenize,
  trim
} as const

/**
 * The stable operation names of {@link StandardOperations}.
 *
 * **Example** (Find tokenize among the names)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { getOperationNames } from "@beep/nlp-processing/Graph/GraphOperations/Catalog"
 *
 * A.contains(getOperationNames(), "tokenize")
 * // => true
 * ```
 *
 * @category constants
 */
export const getOperationNames = (): ReadonlyArray<string> => A.fromIterable(Struct.keys(StandardOperations))
