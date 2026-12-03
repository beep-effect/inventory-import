/**
 * Decisions still in this browser can be sent again from the notice above the review.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import { TriangleAlertIcon } from "lucide-react"

import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

/**
 * Said above the review while decisions wait after a save that failed: they are on the screen and kept in this
 * browser, not on the server yet. It stays until they are saved; the button sends them now.
 */
export type NotSavedYetProps = { readonly rows: number; readonly onSaveAgain: () => void }

export function NotSavedYet(props: NotSavedYetProps) {
  const narrow = useAtomValue(isNarrow)
  if (props.rows === 0) return null
  const one = props.rows === 1
  return (
    <Alert role="status" className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}>
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{one ? "1 decision is not saved yet" : `${props.rows} decisions are not saved yet`}</AlertTitle>
      <AlertDescription>
        <p>
          The server did not take {one ? "it" : "them"}. {one ? "It is" : "They are"} kept in this browser and sent with
          your next decision, or now. Where someone decided {one ? "that row" : "one of those rows"} otherwise
          meanwhile, you are asked which stands.
        </p>
        <Button variant="outline" size="xs" onClick={props.onSaveAgain}>
          Save again
        </Button>
      </AlertDescription>
    </Alert>
  )
}
