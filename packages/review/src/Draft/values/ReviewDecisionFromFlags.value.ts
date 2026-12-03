/**
 * A decision read from and written to its stored flags: the codec a saved draft uses. Its identity is the one it had in `ReviewDecision.schema.ts`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $ReviewId } from "../../internal/identity.ts"
import { DecisionFlags, decisionFromFlags, flagsFromDecision } from "./DecisionFlags.value.ts"
import { ReviewDecision } from "./ReviewDecision.value.ts"

const $I = $ReviewId.create("ReviewDecision")

/**
 * A decision read from and written to its stored flags: the codec a saved draft uses.
 *
 * @category schemas
 */
export const ReviewDecisionFromFlags = DecisionFlags.pipe(
  S.decodeTo(
    ReviewDecision,
    SchemaTransformation.transform({
      decode: decisionFromFlags,
      encode: (decision) => DecisionFlags.make(flagsFromDecision(decision), { disableChecks: true })
    })
  ),
  $I.annoteSchema("ReviewDecisionFromFlags", { description: "A decision, stored as the flags drafts hold" })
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
  export type Encoded = DecisionFlags.Encoded
}
