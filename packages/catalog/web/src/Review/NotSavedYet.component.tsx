/**
 * Decisions still in this browser can be sent again from the notice above the review.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import { TriangleAlertIcon } from "lucide-react"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { readerWording } from "@inventory/client/Reader.atoms"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

/**
 * Said above the review while decisions wait after a save that failed: they are on the screen and kept in this
 * browser, not on the server yet. It stays until they are saved; the button sends them now. A press of Import, which
 * waits for them, goes to it.
 *
 * @category models
 */
export type NotSavedYetProps = { readonly id: ImportId; readonly rows: number; readonly onSaveAgain: () => void }

/**
 * Show how many rows still need saving and let the reader retry.
 *
 * @category constructors
 */
export function NotSavedYet(props: NotSavedYetProps) {
  const narrow = useAtomValue(isNarrow)
  const say = useAtomValue(readerWording).say(reviewScreen)
  const c = ReviewScreen.cases
  if (props.rows === 0) return null
  return (
    <Alert
      data-review-waiting={props.id}
      tabIndex={-1}
      role="status"
      className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}
    >
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{say(c.UnsavedCount.make({ count: props.rows }))}</AlertTitle>
      <AlertDescription>
        <p>{say(c.UnsavedNote.make({ count: props.rows }))}</p>
        <Button variant="outline" size="xs" onClick={props.onSaveAgain}>
          {say(c.SaveAgain.make({}))}
        </Button>
      </AlertDescription>
    </Alert>
  )
}
