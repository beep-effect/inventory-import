/**
 * The buttons beside the review's summary: ask for suggestions where the rules have none, match a suggested file
 * column, and what the last pass that ended on this page did.
 *
 * @packageDocumentation
 */

import { useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"

import type { WordsShape } from "@beep/locale/Words"

import { suggestionAnswer, suggestionLine } from "@inventory/catalog-contract/Import/Suggestion.catalog"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import * as RecordSuggestion from "@inventory/catalog-domain/Import/commands/RecordSuggestion.command"
import { PassOutcome } from "@inventory/catalog-domain/Suggestion/values/PassOutcome.value"
import { registryOf } from "@inventory/client/Api.atoms"
import { press } from "@inventory/client/Api.runtime"
import { readerWording } from "@inventory/client/Reader.atoms"
import type { RefusalWords } from "@inventory/client/SayError.runtime"
import { toastCause } from "@inventory/client/Toast.browser"
import { Button } from "@inventory/ui/components/button"
import { Spinner } from "@inventory/ui/components/spinner"

import { importRefusalFor } from "../Import/ImportWords.rules.ts"
import { sendSuggestionAskOf, suggestionPassOf } from "../Import/Imports.atoms.ts"
import type { ColumnSuggestion } from "./ReviewBody.rules.ts"
import { reviewLocalOf } from "./ReviewDraft.atoms.ts"
import { ReviewScreen, reviewFieldLabel, reviewScreen } from "./ReviewScreen.catalog.ts"
import { followSuggestionPassOf, passAskedOf } from "./ReviewSuggestions.atoms.ts"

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

const stillRunning = RecordSuggestion.SuggestionsStillRunning.is

/** The words of a press refused because a pass on the import still runs; any other refusal reads as an import's does. */
const askRefusalFor =
  (reader: WordsShape) =>
  (error: unknown): O.Option<RefusalWords> =>
    stillRunning(error)
      ? O.some({
          title: reader.say(ReviewScreen.cases.ImportRefused.make({}), reviewScreen),
          sentence: reader.say(ReviewScreen.cases.SuggestionsRunning.make({}), reviewScreen)
        })
      : importRefusalFor(reader)(error)

/** What the last pass of the import did, in words: its lines and who answered, or that it made none. */
function PassOutcomeStatus(props: { readonly outcome: PassOutcome; readonly reader: WordsShape }) {
  const { reader } = props
  return (
    <span role="status" className="min-w-0 text-foreground">
      {PassOutcome.match(props.outcome, {
        Done: (done) =>
          A.join(
            A.append(A.map(done.lines, reader.say(suggestionLine)), reader.say(done.answeredBy, suggestionAnswer)),
            ". "
          ),
        Failed: () => reader.say(ReviewScreen.cases.SuggestionFailed.make({}), reviewScreen)
      })}
    </span>
  )
}

/** The button that asks for suggestions, reading "Suggesting fixes" while a pass runs; a refused press says why. */
function SuggestButton(props: {
  readonly importId: ImportId
  readonly suggesting: boolean
  readonly reader: WordsShape
}) {
  const { importId, reader, suggesting } = props
  const say = reader.say(reviewScreen)
  const c = ReviewScreen.cases
  const registry = useAtomValue(registryOf)
  const write = sendSuggestionAskOf(importId)
  const setAsked = useAtomSet(passAskedOf(importId))
  const refused = <A, E>(exit: Exit.Exit<A, E>): void => {
    if (Exit.isSuccess(exit)) return
    setAsked(false)
    toastCause(exit.cause, {
      lead: O.some(say(c.SuggestionFailed.make({}))),
      reader,
      refusal: askRefusalFor(reader)
    })
  }
  const suggest = () => {
    setAsked(true)
    press({ registry, write, value: RecordSuggestion.Command.make({ importId }), ended: refused })
  }
  return (
    <Button variant="outline" size="xs" disabled={suggesting} onClick={suggest}>
      {suggesting ? <Spinner aria-hidden /> : null}
      {say(suggesting ? c.Suggesting.make({}) : c.Suggest.make({}))}
    </Button>
  )
}

/** One button for each suggested file column, matching it when pressed. */
function ColumnButtons(
  props: Pick<ReviewSuggestionsProps, "columnSuggestions" | "canMatch" | "onMatch"> & {
    readonly reader: WordsShape
  }
) {
  const { reader } = props
  const say = reader.say(reviewScreen)
  return (
    <>
      {A.map(props.columnSuggestions, (suggestion) => (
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
        </Button>
      ))}
    </>
  )
}

/**
 * Asks for suggestions where the rules have none (nothing a pass makes changes a row: each waits for the person),
 * offers each suggested column, and says what the last pass did once none is running.
 *
 * **Details**
 *
 * The button reads "Suggesting fixes" from the press until the import's status says the pass ended, on every page
 * that shows the import, whoever pressed.
 *
 * @category constructors
 */
export function ReviewSuggestions(props: ReviewSuggestionsProps) {
  const reader = useAtomValue(readerWording)
  const local = useAtomValue(reviewLocalOf(props.importId))
  const sending = useAtomValue(sendSuggestionAskOf(props.importId)).waiting
  const pass = useAtomValue(suggestionPassOf(props.importId))
  const asked = useAtomValue(passAskedOf(props.importId))
  useAtomMount(followSuggestionPassOf(props.importId))
  const suggesting = sending || asked || O.exists(pass, (shown) => shown.running)
  return (
    <>
      {props.canSuggest ? <SuggestButton importId={props.importId} suggesting={suggesting} reader={reader} /> : null}
      <ColumnButtons
        columnSuggestions={props.columnSuggestions}
        canMatch={props.canMatch}
        onMatch={props.onMatch}
        reader={reader}
      />
      {local.suggested.pipe(
        O.filter(() => !suggesting),
        O.match({
          onNone: () => null,
          onSome: (suggested) => <PassOutcomeStatus outcome={suggested} reader={reader} />
        })
      )}
    </>
  )
}
