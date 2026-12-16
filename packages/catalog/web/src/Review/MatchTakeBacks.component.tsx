/**
 * Each match notice names the decisions it took back and can be dismissed on its own.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"

import { TriangleAlertIcon } from "lucide-react"

import { readerWording } from "@inventory/client/Reader.atoms"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"

import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

/**
 * What matches took back from decisions already saved, one line each, above the review: who did what to which field's
 * column, how many decisions of which kind, on which rows. The review below already shows each row as it reads now; the
 * line stays until the person dismisses it, or every row of it was decided again.
 *
 * @category models
 */
export type MatchTakeBacksProps = {
  readonly taken: ReadonlyArray<{ readonly key: string; readonly text: string; readonly dismiss: () => void }>
}

/**
 * Show column-match changes that can be taken back during review.
 *
 * @category constructors
 */
export function MatchTakeBacks(props: MatchTakeBacksProps) {
  const narrow = useAtomValue(isNarrow)
  const say = useAtomValue(readerWording).say(reviewScreen)
  const c = ReviewScreen.cases
  if (!A.isReadonlyArrayNonEmpty(props.taken)) return null
  return (
    // Not read out as it changes: it stands until dismissed, and the review below already shows each row as it reads.
    <Alert
      role="group"
      aria-label={say(c.MatchTakenLabel.make({}))}
      className={narrow ? "mx-4 mt-3 w-auto" : "mx-6 mt-4 w-auto"}
    >
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{say(c.MatchTakenTitle.make({ count: props.taken.length }))}</AlertTitle>
      <AlertDescription>
        <ul className="flex flex-col gap-2">
          {A.map(props.taken, ({ key, text, dismiss }) => (
            <li key={key} className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-0">{text}</span>
              <Button variant="outline" size="xs" onClick={dismiss}>
                {say(c.Dismiss.make({}))}
              </Button>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}
