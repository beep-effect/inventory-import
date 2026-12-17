/**
 * The probability that a model's proposed fix is right.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The probability that a model's proposed fix is right, from 0 to 1 inclusive.
 *
 * @see {@link SuggestionScore.Encoded}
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
   * @see {@link SuggestionScore}
   * @category models
   */
  export type Encoded = number
}
