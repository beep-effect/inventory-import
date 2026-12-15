/**
 * Says that a page's read failed, in the person's words, with the failure's reference and a Try again button. The one
 * thing a reader must not break: the sentence and the reference are the ones the caller's `sayError` gave, so every
 * page says the same failure the same way.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"

import { ReferenceLine } from "./ReferenceLine.component.tsx"
import { screenParts } from "./ScreenParts.data.ts"
import { Alert, AlertDescription, AlertTitle } from "./components/alert.tsx"
import { Button } from "./components/button.tsx"

/**
 * What `ReadFailed` takes: what could not be read, the failure said in the person's words, and how to read it again.
 *
 * @category models
 */
export type ReadFailedProps = {
  /** What could not be read, as the alert's title: "The people could not be loaded". */
  readonly title: string
  /** The failure in the person's words, as `sayError` gives it. */
  readonly sentence: string
  /** The failure's reference, when it has one, as `sayError` gives it. */
  readonly reference: O.Option<string>
  /** Reads it again. */
  readonly onRetry: () => void
}

/**
 * The destructive alert a page shows in place of what it could not read, with Try again.
 *
 * **Details**
 *
 * It sits in the page's padding, under the page's header, and the reference is a line of its own (`ReferenceLine`).
 *
 * @category constructors
 */
export function ReadFailed(props: ReadFailedProps) {
  return (
    <div className={screenParts.ReadFailed.className}>
      <Alert variant="destructive">
        <AlertTitle>{props.title}</AlertTitle>
        <AlertDescription>
          {props.sentence}
          <ReferenceLine reference={props.reference} />
          <Button variant="outline" size="sm" onClick={props.onRetry}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  )
}
