/**
 * The import page's skeleton: the boxes of the step on its way, while its code or its import is loading.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { readerWording } from "@inventory/client/Reader.atoms"
import { TablePageSkeleton } from "@inventory/ui/TablePageSkeleton.component"
import { someColumns } from "@inventory/ui/TableSkeleton.rules"

import { ReviewScreen, reviewScreen } from "../Review/ReviewScreen.catalog.ts"
import { ReviewStepSkeleton } from "../Review/ReviewStepSkeleton.component.tsx"
import { ImportStep } from "./values/ImportStep.value.ts"

/**
 * The step on its way, and the file's name once the import is loaded.
 *
 * @category models
 */
export type ImportPageSkeletonProps = { readonly step: ImportStep; readonly fileName: O.Option<string> }

/**
 * The skeleton of the step on its way: the review's with the file's title once it is known, Match's, or the result's
 * (also while Upload's code is on its way).
 *
 * @category constructors
 */
export function ImportPageSkeleton(props: ImportPageSkeletonProps) {
  const sayReview = useAtomValue(readerWording).say(reviewScreen)
  const resultSkeleton = () => (
    <TablePageSkeleton line action views={4} caption="What happened to each row" columns={someColumns(7)} />
  )
  return ImportStep.match(props.step, {
    review: () => (
      <ReviewStepSkeleton
        {...O.match(props.fileName, {
          onNone: () => ({}),
          onSome: (fileName) => ({ title: sayReview(ReviewScreen.cases.Title.make({ fileName })) })
        })}
      />
    ),
    match: () => (
      <TablePageSkeleton title="Match columns" line action caption="Fields and columns" columns={someColumns(4)} />
    ),
    upload: resultSkeleton,
    result: resultSkeleton
  })
}
