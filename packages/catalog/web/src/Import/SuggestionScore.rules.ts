/**
 * The wording the review uses for scored suggestions.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import type { WordsShape } from "@beep/locale/Words"

import { SuggestionByKind } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import type { SuggestionScore } from "@inventory/catalog-contract/Suggestion/values/SuggestionScore.value"

import { ReviewScreen, reviewScreen } from "../Review/ReviewScreen.catalog.ts"

/**
 * The score in the reader's words, when a model suggestion was scored.
 *
 * **Details**
 *
 * Round the probability to the nearest whole percent, including zero and one hundred.
 *
 * @see {@link SuggestionScore} for the probability range
 * @category formatting
 */
export const suggestionScoreLabel =
  (words: WordsShape) =>
  (suggestion: { readonly by: SuggestionByKind; readonly score: O.Option<SuggestionScore> }): O.Option<string> =>
    SuggestionByKind.is.Model(suggestion.by)
      ? O.map(suggestion.score, (score) =>
          words.say(ReviewScreen.cases.ScoreLikelyRight.make({ percent: Math.round(score * 100) }), reviewScreen)
        )
      : O.none()
