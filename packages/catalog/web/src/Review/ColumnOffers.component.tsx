/**
 * Offer a suggested file column for the person to match.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { WordsShape } from "@beep/locale/Words"

import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { Button } from "@inventory/ui/components/button"

import { SuggestionConfidence } from "../Import/SuggestionConfidence.component.tsx"
import { suggestionScoreLabel } from "../Import/SuggestionScore.rules.ts"
import type { ColumnSuggestion } from "./ReviewBody.rules.ts"
import { ReviewScreen, reviewFieldLabel, reviewScreen } from "./ReviewScreen.catalog.ts"

/**
 * What `ColumnOffers` takes: the offered columns, whether the person may match, the match command and the reader's
 * words.
 *
 * @category models
 */
export interface ColumnOffersProps {
  readonly suggestions: ReadonlyArray<ColumnSuggestion>
  readonly canMatch: boolean
  readonly onMatch: (input: { readonly field: Field; readonly column: O.Option<number> }) => void
  readonly reader: WordsShape
}

/**
 * One match button for each offered column.
 *
 * **Details**
 *
 * Each offer names the heading, its destination field and the confidence the guard assigned.
 *
 * @see {@link SuggestionConfidence} for how the guard's word and score are displayed
 * @category constructors
 */
export function ColumnOffers(props: ColumnOffersProps) {
  const { reader } = props
  const say = reader.say(reviewScreen)
  const scoreLabel = suggestionScoreLabel(reader)
  return (
    <>
      {A.map(props.suggestions, (suggestion) => (
        <Button
          key={suggestion.id}
          variant="outline"
          size="xs"
          disabled={!props.canMatch}
          onClick={() => props.onMatch({ field: suggestion.field, column: O.some(suggestion.column) })}
        >
          {say(
            ReviewScreen.cases.UseColumn.make({
              heading: suggestion.heading,
              field: reviewFieldLabel(reader)(suggestion.field)
            })
          )}
          <SuggestionConfidence
            confidence={suggestion.confidence}
            scoreLabel={scoreLabel({ by: suggestion.by.kind, score: suggestion.score })}
          />
        </Button>
      ))}
    </>
  )
}
