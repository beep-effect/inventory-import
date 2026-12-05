/**
 * A decision read from and written to its stored flags: the codec a saved draft uses. Its identity is the one it had in `ReviewDecision.schema.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../../internal/identity.ts"
import { DecisionFlags, decisionFromFlags, flagsFromDecision } from "./DecisionFlags.value.ts"
import { ReviewDecision } from "./ReviewDecision.value.ts"

/**
 * A decision, stored as the flags drafts hold
 *
 * **Details**
 *
 * A decision read from and written to its stored flags: the codec a saved draft uses.
 *
 * @category models
 */
export const ReviewDecisionFromFlags = DecisionFlags.pipe(
  S.decodeTo(
    ReviewDecision,
    // The flags are made with their checks on: a decision whose flags they refuse fails its encode, typed.
    SchemaTransformation.makeTransformation({
      decode: SchemaGetter.transform(decisionFromFlags),
      encode: SchemaGetter.transformEffect((decision: ReviewDecision.Encoded) =>
        DecisionFlags.makeEffect(flagsFromDecision(decision))
      )
    })
  ),
  $I.annotate("ReviewDecisionFromFlags", { description: "A decision, stored as the flags drafts hold" })
)

/**
 * The decoded value of `ReviewDecisionFromFlags`: a decision.
 *
 * @category models
 */
export type ReviewDecisionFromFlags = typeof ReviewDecisionFromFlags.Type
/**
 * `ReviewDecisionFromFlags` as it is stored: the decision's flags.
 *
 * @category models
 */
export declare namespace ReviewDecisionFromFlags {
  /**
   * The encoded form accepted by the `ReviewDecisionFromFlags` schema.
   *
   * @category models
   */
  export type Encoded = DecisionFlags.Encoded
}
