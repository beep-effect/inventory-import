/**
 * The relation vocabulary of a bitemporal epistemic edge, and the subset whose endpoint order carries no meaning.
 *
 * **Details**
 *
 * The logical-edge digest reads the symmetric subset to collapse both endpoint orderings onto one key.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

const EdgeRelationBase = LiteralKit(["Supports", "Refutes", "Contradicts"])

/**
 * Bounded relation vocabulary carried by a bitemporal epistemic edge.
 *
 * **Details**
 *
 * One endpoint `Supports`, `Refutes` or `Contradicts` the other.
 *
 * **Example** (Recognising a supports relation)
 *
 * ```ts
 * import { EdgeRelation } from "@beep/epistemics/EdgeRelation/EdgeRelationModel"
 *
 * EdgeRelation.is.Supports("Supports") // => true
 * ```
 *
 * @see {@link EdgeRelation.Encoded} for the input alternatives including `"Supports"` and `"Refutes"`
 * @category models
 */
export const EdgeRelation = EdgeRelationBase.pipe(
  $I.annotate("EdgeRelation", {
    description: "Bounded relation vocabulary carried by a bitemporal epistemic edge."
  })
)

export type EdgeRelation = typeof EdgeRelation.Type

export declare namespace EdgeRelation {
  /**
   * Encoded representation of {@link EdgeRelation}.
   *
   * @see {@link EdgeRelation} for the schema that distinguishes the cases including `"Supports"` and `"Refutes"`
   * @category models
   */
  export type Encoded = "Supports" | "Refutes" | "Contradicts"
}

/**
 * Subset of the edge relation vocabulary whose endpoint ordering carries no meaning.
 *
 * **Details**
 *
 * An edge carrying a symmetric relation denotes the same logical claim whichever endpoint is recorded as its source.
 *
 * **Example** (Recognising a symmetric relation)
 *
 * ```ts
 * import { SymmetricEdgeRelation } from "@beep/epistemics/EdgeRelation/EdgeRelationModel"
 *
 * SymmetricEdgeRelation.is.Contradicts("Contradicts") // => true
 * ```
 *
 * @see {@link SymmetricEdgeRelation.Encoded} for the `"Contradicts"` input for SymmetricEdgeRelation
 * @see {@link EdgeRelation} for the full set of relations
 * @category models
 */
export const SymmetricEdgeRelation = EdgeRelationBase.pick(["Contradicts"]).pipe(
  $I.annotate("SymmetricEdgeRelation", {
    description: "Subset of the edge relation vocabulary whose endpoint ordering carries no meaning."
  })
)

export type SymmetricEdgeRelation = typeof SymmetricEdgeRelation.Type

export declare namespace SymmetricEdgeRelation {
  /**
   * Encoded representation of {@link SymmetricEdgeRelation}.
   *
   * @see {@link SymmetricEdgeRelation} for the schema that checks the `"Contradicts"` input for SymmetricEdgeRelation
   * @category models
   */
  export type Encoded = "Contradicts"
}

/**
 * The relation literals that are symmetric, in vocabulary order.
 *
 * **Example** (Listing the symmetric relations)
 *
 * ```ts
 * import { symmetricEdgeRelations } from "@beep/epistemics/EdgeRelation/EdgeRelationModel"
 *
 * symmetricEdgeRelations // => ["Contradicts"]
 * ```
 *
 * @category constants
 */
export const symmetricEdgeRelations: ReadonlyArray<EdgeRelation> = SymmetricEdgeRelation.literals

/**
 * Whether a relation's endpoint ordering carries no meaning, read from the {@link SymmetricEdgeRelation} subset.
 *
 * **Example** (Checking relation symmetry)
 *
 * ```ts
 * import { isSymmetricEdgeRelation } from "@beep/epistemics/EdgeRelation/EdgeRelationModel"
 *
 * isSymmetricEdgeRelation("Supports") // => false
 * ```
 *
 * @category predicates
 */
export const isSymmetricEdgeRelation: (relation: EdgeRelation) => relation is SymmetricEdgeRelation =
  S.is(SymmetricEdgeRelation)
