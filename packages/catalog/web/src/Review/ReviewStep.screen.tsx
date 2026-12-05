/**
 * This step shows the rows that need a decision and what the import rules propose. Keep its review on the
 * same pure function the server runs at confirmation so the same file and decisions produce the same outcomes.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import * as React from "react"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { readerWording } from "@inventory/client/Reader.atoms"

import { ReviewBody } from "./ReviewBody.component.tsx"
import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"
import { ReviewStepSkeleton } from "./ReviewStepSkeleton.component.tsx"
import { StartedBeforeUpdate } from "./StartedBeforeUpdate.component.tsx"

/**
 * The review: every row that needs the person, what the rules propose for it, and one button that says what it
 * will import. The rows and proposals come from the same pure review the server runs at the confirm. Working out a
 * review of 50,000 rows takes the browser most of a second in one go: the skeleton is drawn first (a deferred value),
 * so the person sees what is coming instead of the last screen standing still.
 *
 * @category models
 */
export type ReviewStepProps = {
  readonly view: ImportView
  readonly table: StagedTable
  readonly canImport: boolean
}

/**
 * Render the review stage for the current import.
 *
 * @category constructors
 */
export function ReviewStep(props: ReviewStepProps) {
  const painted = React.useDeferredValue(true, false)
  const say = useAtomValue(readerWording).say(reviewScreen)
  const c = ReviewScreen.cases
  // An import started before its file was staged through the model has no review any more.
  if (props.view.legacyReview) return <StartedBeforeUpdate view={props.view} canImport={props.canImport} />
  return painted ? (
    <ReviewBody {...props} />
  ) : (
    <ReviewStepSkeleton title={say(c.Title.make({ fileName: props.view.fileName }))} />
  )
}
