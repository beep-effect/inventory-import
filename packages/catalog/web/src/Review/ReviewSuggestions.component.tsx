/**
 * The buttons beside the review's summary: ask for suggestions where the rules have none, match a suggested file
 * column, and the answer the last request gave.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { suggestionAnswer, suggestionLine } from "@inventory/catalog-contract/Import/Suggestion.catalog"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { registryOf } from "@inventory/client/Api.atoms"
import { press } from "@inventory/client/Api.runtime"
import { readerWording } from "@inventory/client/Reader.atoms"
import { toastCause } from "@inventory/client/Toast.browser"
import { Button } from "@inventory/ui/components/button"
import { Spinner } from "@inventory/ui/components/spinner"

import { importRefusalFor } from "../Import/ImportWords.rules.ts"
import { suggestFixes } from "../Import/Imports.atoms.ts"
import type { ColumnSuggestion } from "./ReviewBody.rules.ts"
import { reviewLocalOf } from "./ReviewDraft.atoms.ts"
import { ReviewScreen, reviewFieldLabel, reviewScreen } from "./ReviewScreen.catalog.ts"
import { ReviewLocal } from "./values/ReviewLocal.value.ts"

/**
 * The import, whether suggestions can be asked for, the columns suggested, whether a column can be matched now, and
 * what matches one.
 *
 * @category models
 */
export type ReviewSuggestionsProps = {
  readonly importId: ImportId
  readonly canSuggest: boolean
  readonly columnSuggestions: ReadonlyArray<ColumnSuggestion>
  readonly canMatch: boolean
  readonly onMatch: (input: { readonly field: Field; readonly column: O.Option<number> }) => void
}

/**
 * Asks for suggestions where the rules have none (nothing it returns changes a row: each waits for the person),
 * offers each suggested column, and says the last answer once no request is on its way.
 *
 * @category constructors
 */
export function ReviewSuggestions(props: ReviewSuggestionsProps) {
  const reader = useAtomValue(readerWording)
  const say = reader.say(reviewScreen)
  const c = ReviewScreen.cases
  const registry = useAtomValue(registryOf)
  const [local, setLocal] = useAtom(reviewLocalOf(props.importId))
  const suggesting = useAtomValue(suggestFixes).waiting
  const suggest = () =>
    press({
      registry,
      write: suggestFixes,
      value: props.importId,
      ended: (exit) =>
        Exit.match(exit, {
          onSuccess: (suggested) =>
            setLocal((now) => ReviewLocal.make(Struct.assign(now, { suggested: O.some(suggested) }))),
          onFailure: (cause) =>
            toastCause(cause, {
              lead: O.some(say(c.SuggestionFailed.make({}))),
              reader,
              refusal: importRefusalFor(reader)
            })
        })
    })
  return (
    <>
      {props.canSuggest ? (
        <Button variant="outline" size="xs" disabled={suggesting} onClick={suggest}>
          {suggesting ? <Spinner aria-hidden /> : null}
          {say(suggesting ? c.Suggesting.make({}) : c.Suggest.make({}))}
        </Button>
      ) : null}
      {A.map(props.columnSuggestions, (suggestion) => (
        <Button
          key={suggestion.id}
          variant="outline"
          size="xs"
          disabled={!props.canMatch}
          onClick={() => props.onMatch({ field: suggestion.field, column: O.some(suggestion.column) })}
        >
          {say(c.UseColumn.make({ heading: suggestion.heading, field: reviewFieldLabel(reader)(suggestion.field) }))}
        </Button>
      ))}
      {local.suggested.pipe(
        O.filter(() => !suggesting),
        O.match({
          onNone: () => null,
          onSome: (suggested) => (
            <span role="status" className="min-w-0 text-foreground">
              {A.join(
                [
                  ...A.map(suggested.lines, reader.say(suggestionLine)),
                  reader.say(suggested.answeredBy, suggestionAnswer)
                ],
                ". "
              )}
            </span>
          )
        })
      )}
    </>
  )
}
