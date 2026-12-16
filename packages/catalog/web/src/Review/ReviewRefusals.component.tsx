/**
 * A refused review action keeps its explanation on screen until the refusal can be dismissed.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"

import { TriangleAlertIcon } from "lucide-react"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { readerWording } from "@inventory/client/Reader.atoms"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { Alert, AlertDescription } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import { dismissLiveReviewRefusalOf, liveReviewRefusalsOf } from "./LiveReview.atoms.ts"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

/**
 * A group or history press that is waiting on a refusal leaves its sentence at the review.
 *
 * @category models
 */
export type ReviewRefusalsProps = { readonly id: ImportId }

/**
 * Present the server’s refusals for review actions.
 *
 * @category constructors
 */
export function ReviewRefusals(props: ReviewRefusalsProps) {
  const narrow = useAtomValue(isNarrow)
  const say = useAtomValue(readerWording).say(reviewScreen)
  const refusals = useAtomValue(liveReviewRefusalsOf(props.id))
  const dismiss = useAtomSet(dismissLiveReviewRefusalOf(props.id))
  if (A.isReadonlyArrayEmpty(refusals)) return null
  return (
    <Alert role="status" className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}>
      <TriangleAlertIcon aria-hidden />
      <AlertDescription>
        <ul className="flex flex-col gap-2">
          {A.map(refusals, ({ commandId, sentence, dismiss: dismissible }) => (
            <li key={commandId} className="flex flex-wrap items-center gap-2">
              <span>{sentence}</span>
              {dismissible ? (
                <Button variant="outline" size="xs" onClick={() => dismiss(commandId)}>
                  {say(ReviewScreen.cases.Dismiss.make({}))}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}
