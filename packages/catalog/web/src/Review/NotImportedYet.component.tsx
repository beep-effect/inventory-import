/**
 * A refused confirmation leaves the import open and names the stored items it would replace.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { TriangleAlertIcon } from "lucide-react"

import { readerWording } from "@inventory/client/Reader.atoms"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"

import type { HeldBack } from "../Draft/values/HeldBack.value.ts"
import { heldBackSentence } from "../Import/ImportWords.rules.ts"
import { acceptsSentenceFor } from "./ReviewDraft.rules.ts"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

/**
 * Said above the review when a confirm was not made because the import had changed on another screen: nothing was
 * imported, the review below already shows the import as it is now, and the person confirms again.
 *
 * @category models
 */
export type NotImportedYetProps = { readonly why: O.Option<HeldBack>; readonly replacing: ReadonlyArray<string> }

/**
 * Explain the reason an import is held and which items it would replace.
 *
 * @category constructors
 */
export function NotImportedYet(props: NotImportedYetProps) {
  const narrow = useAtomValue(isNarrow)
  const words = useAtomValue(readerWording)
  const say = words.say(reviewScreen)
  if (O.isNone(props.why)) return null
  // Refused for a changed item: what the confirm would replace, as Items holds it now beside the file's value.
  const replacing = O.isSome(props.why.value.said) ? props.replacing : []
  return (
    <Alert role="alert" className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}>
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{say(ReviewScreen.cases.NothingImported.make({}))}</AlertTitle>
      <AlertDescription>
        <p>
          {heldBackSentence({
            why: props.why.value,
            accepts: acceptsSentenceFor(words)(props.why.value.accepts),
            words
          })}
        </p>
        {A.isReadonlyArrayNonEmpty(replacing) ? (
          <>
            <p>{say(ReviewScreen.cases.WouldReplace.make({}))}</p>
            <ul className="list-disc ps-5">
              {A.map(replacing, (line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}
