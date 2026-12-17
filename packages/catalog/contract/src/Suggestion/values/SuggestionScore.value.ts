/**
 * The probability that a model's proposed fix is right.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The probability that a model's proposed fix is right
 *
 * **Details**
 *
 * A finite number from 0 to 1 inclusive.
 *
 * @see {@link SuggestionScore.Encoded} for the number on the wire
 * @category models
 */
export const SuggestionScore = S.Finite.check(S.isGreaterThanOrEqualTo(0), S.isLessThanOrEqualTo(1)).pipe(
  $I.annotate("SuggestionScore", { description: "The probability that a model's proposed fix is right" })
)
export type SuggestionScore = typeof SuggestionScore.Type
export declare namespace SuggestionScore {
  /**
   * The probability as a number on the wire.
   *
   * @see {@link SuggestionScore} for the range it holds
   * @category models
   */
  export type Encoded = number
}
