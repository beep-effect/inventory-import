/**
 * The graph operation: an operation from one node of data `A` to its child nodes of data `B`, with its category, its
 * validation and its cost estimate.
 *
 * **Details**
 *
 * A {@link GraphOperation} wraps an `Operation` of the package that may need context `R` and fail with `E`. The
 * arrow's name is the operation's registry term, which also keys the executor's result cache. Operations that mint
 * nodes are effectful: {@link pure} uses `EffectGraph.makeNode`, which reads `Clock` and `Random`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { TermIri } from "@beep/rdf/Term"

import type { Operation } from "../../Operation.ts"
import type { GraphNode } from "../EffectGraph.ts"
import { makeNode } from "../EffectGraph.ts"
import * as Types from "./Types.ts"

/**
 * Operation contract for expanding one graph node into zero or more child nodes.
 *
 * **Details**
 *
 * `operation.run` is the only field allowed to create child nodes. The executor calls it for leaf nodes and records
 * operation failures per leaf instead of throwing away the whole execution result. `validate` and `estimateCost` are
 * advisory hooks used before execution and for planning; {@link make} supplies a valid result and zero cost when they
 * are omitted.
 *
 * @category models
 */
export interface GraphOperation<A, B, R = never, E = never> {
  readonly category: Types.OperationCategory
  readonly estimateCost: (node: GraphNode<A>) => Effect.Effect<Types.OperationCost>
  readonly operation: Operation<GraphNode<A>, ReadonlyArray<GraphNode<B>>, E, R>
  readonly validate: (node: GraphNode<A>) => Effect.Effect<Types.ValidationResult>
}

const zeroCost = (): Effect.Effect<Types.OperationCost> => Effect.succeed(Types.OperationCost.zero())

const alwaysValid = (): Effect.Effect<Types.ValidationResult> => Effect.succeed(Types.ValidationResult.valid())

/**
 * Build a graph operation while filling in safe validation and cost defaults.
 *
 * **Details**
 *
 * Use this constructor when the operation already owns node creation, validation, or backend effects. Omitted
 * validation means the executor may apply the operation to every leaf; omitted cost means a zero-cost planning
 * estimate.
 *
 * **Example** (Build an operation that emits nothing)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { make } from "@beep/nlp-processing/Graph/GraphOperations/Operation"
 * import { OperationCategory } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 * import { iri } from "@beep/rdf/Registry"
 * import { TermIri } from "@beep/rdf/Term"
 *
 * const operation = make<string, string>({
 *   operation: { name: TermIri.make(iri("operation:Trim")), run: () => Effect.succeed([]) },
 *   category: OperationCategory.Enum.Filtering
 * })
 *
 * operation.operation.name
 * // => "https://beep-effect.com/ns/operation/Trim"
 * ```
 *
 * @category constructors
 */
export const make = <A, B, R = never, E = never>(config: {
  readonly category: Types.OperationCategory
  readonly estimateCost?: (node: GraphNode<A>) => Effect.Effect<Types.OperationCost>
  readonly operation: Operation<GraphNode<A>, ReadonlyArray<GraphNode<B>>, E, R>
  readonly validate?: (node: GraphNode<A>) => Effect.Effect<Types.ValidationResult>
}): GraphOperation<A, B, R, E> => ({
  estimateCost: zeroCost,
  validate: alwaysValid,
  ...config
})

/**
 * Create an operation from a pure data function that emits child payloads.
 *
 * **Details**
 *
 * The supplied function never receives the full node. Parent linkage, generated child node ids, timestamps, and the
 * operation term are added by this helper through `makeNode`. Returning an empty array is the filtering case.
 *
 * **Example** (Duplicate each payload)
 *
 * ```ts
 * import { pure } from "@beep/nlp-processing/Graph/GraphOperations/Operation"
 * import { OperationCategory } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 * import { iri } from "@beep/rdf/Registry"
 * import { TermIri } from "@beep/rdf/Term"
 *
 * const duplicate = pure({
 *   name: TermIri.make(iri("operation:Tokenize")),
 *   category: OperationCategory.Enum.Expansion,
 *   f: (text: string) => [text, text]
 * })
 *
 * duplicate.category === OperationCategory.Enum.Expansion
 * // => true
 * ```
 *
 * @category constructors
 */
export const pure = <A, B>(config: {
  readonly category: Types.OperationCategory
  readonly f: (data: A) => ReadonlyArray<B>
  readonly name: TermIri
}): GraphOperation<A, B> =>
  make({
    category: config.category,
    operation: {
      name: config.name,
      run: (node) =>
        Effect.forEach(config.f(node.data), makeNode({ operation: O.some(config.name), parentId: O.some(node.id) }), {
          concurrency: 1
        })
    }
  })

/**
 * Create a one-to-one transformation operation.
 *
 * **Details**
 *
 * Each input leaf produces exactly one child node. The child node is linked to the input leaf and records this
 * operation's term in its metadata.
 *
 * **Example** (Lowercase each leaf)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { transform } from "@beep/nlp-processing/Graph/GraphOperations/Operation"
 * import { OperationCategory } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 * import { iri } from "@beep/rdf/Registry"
 * import { TermIri } from "@beep/rdf/Term"
 *
 * const normalize = transform({
 *   name: TermIri.make(iri("operation:ToLowerCase")),
 *   f: (text: string): string => Str.toLowerCase(text)
 * })
 *
 * normalize.category === OperationCategory.Enum.Transformation
 * // => true
 * ```
 *
 * @category constructors
 */
export const transform = <A, B>(config: { readonly f: (data: A) => B; readonly name: TermIri }): GraphOperation<A, B> =>
  pure({
    category: Types.OperationCategory.Enum.Transformation,
    f: (data) => A.of(config.f(data)),
    name: config.name
  })

/**
 * Create a one-to-many expansion operation.
 *
 * **Details**
 *
 * Expansion preserves all emitted values as sibling children of the source leaf. The executor treats every produced
 * child as a new candidate leaf for later operation passes.
 *
 * **Example** (Split words)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Str from "effect/String"
 *
 * import { expand } from "@beep/nlp-processing/Graph/GraphOperations/Operation"
 * import { OperationCategory } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 * import { iri } from "@beep/rdf/Registry"
 * import { TermIri } from "@beep/rdf/Term"
 *
 * const splitWords = expand({
 *   name: TermIri.make(iri("operation:Tokenize")),
 *   f: (text: string) => A.filter(Str.split(text, " "), Str.isNonEmpty)
 * })
 *
 * splitWords.category === OperationCategory.Enum.Expansion
 * // => true
 * ```
 *
 * @category constructors
 */
export const expand = <A, B>(config: {
  readonly f: (data: A) => ReadonlyArray<B>
  readonly name: TermIri
}): GraphOperation<A, B> => pure({ category: Types.OperationCategory.Enum.Expansion, f: config.f, name: config.name })

/**
 * Create a predicate operation that keeps or drops leaf payloads.
 *
 * **Details**
 *
 * Kept payloads are emitted as fresh child nodes; dropped payloads emit no children. The original graph is not
 * mutated by the operation itself.
 *
 * **Example** (Keep non-empty leaves)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { filter } from "@beep/nlp-processing/Graph/GraphOperations/Operation"
 * import { OperationCategory } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 * import { iri } from "@beep/rdf/Registry"
 * import { TermIri } from "@beep/rdf/Term"
 *
 * const nonEmpty = filter({
 *   name: TermIri.make(iri("operation:Trim")),
 *   predicate: (text: string) => Str.isNonEmpty(Str.trim(text))
 * })
 *
 * nonEmpty.category === OperationCategory.Enum.Filtering
 * // => true
 * ```
 *
 * @category constructors
 */
export const filter = <A>(config: {
  readonly name: TermIri
  readonly predicate: (data: A) => boolean
}): GraphOperation<A, A> =>
  pure({
    category: Types.OperationCategory.Enum.Filtering,
    f: (data) => (config.predicate(data) ? A.of(data) : A.empty<A>()),
    name: config.name
  })

/**
 * Read an operation's shape category.
 *
 * **Example** (Read a transformation's category)
 *
 * ```ts
 * import * as Str from "effect/String"
 *
 * import { getCategory, transform } from "@beep/nlp-processing/Graph/GraphOperations/Operation"
 * import { OperationCategory } from "@beep/nlp-processing/Graph/GraphOperations/Types"
 * import { iri } from "@beep/rdf/Registry"
 * import { TermIri } from "@beep/rdf/Term"
 *
 * const category = getCategory(transform({ name: TermIri.make(iri("operation:Trim")), f: (text: string): string => Str.trim(text) }))
 *
 * category === OperationCategory.Enum.Transformation
 * // => true
 * ```
 *
 * @category getters
 */
export const getCategory = <A, B, R, E>(operation: GraphOperation<A, B, R, E>): Types.OperationCategory =>
  operation.category
