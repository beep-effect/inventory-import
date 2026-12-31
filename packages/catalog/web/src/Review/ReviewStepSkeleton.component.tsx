/**
 * The review step while its code or its rows are on their way, in the review's own bands. The shell can show it
 * before the review's rows, grid and decision logic load.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import type * as React from "react"

import { readerWording } from "@inventory/client/Reader.atoms"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { TableSkeletonGrid } from "@inventory/ui/TableSkeleton.component"
import { loadingColumns } from "@inventory/ui/TableSkeleton.rules"
import { Skeleton } from "@inventory/ui/components/skeleton"

import { ReviewScreen, reviewScreen } from "./ReviewScreen.catalog.ts"

/**
 * What `ReviewStepSkeleton` takes: the review's title when the page knows it, and what is being read while the import
 * itself is on its way.
 *
 * @category models
 */
export type ReviewStepSkeletonProps = { readonly title?: string; readonly reading?: string }

/**
 * The review while its code or its rows are on their way, in the review's own bands: the title row, the filter row,
 * the grid with its header and 36px rows, and the bar with the import button. On a phone, the one-decision queue.
 *
 * @category constructors
 */
export function ReviewStepSkeleton(props: ReviewStepSkeletonProps) {
  const narrow = useAtomValue(isNarrow)
  const say = useAtomValue(readerWording).say(reviewScreen)
  const c = ReviewScreen.cases
  const gutter = "px-4 sm:px-9"
  const title =
    props.title === undefined ? (
      <Skeleton className="h-5 w-64" />
    ) : (
      <h1 className="min-w-0 flex-1 truncate text-xl font-semibold tracking-tight">{props.title}</h1>
    )
  // On a large file the first read takes seconds: said in the place of the first box, so nothing moves.
  const readingOr = (box: React.ReactElement) =>
    props.reading === undefined ? (
      box
    ) : (
      <p role="status" className="min-w-0 truncate text-sm text-muted-foreground">
        {props.reading}
      </p>
    )
  return (
    <section aria-busy="true" aria-label={say(c.ReviewLoading.make({}))} className="flex h-full min-h-0 flex-col">
      <div className={`flex h-12 flex-none items-center gap-3 ${gutter}`}>
        {title}
        <span className="flex-1" />
        {narrow ? null : (
          <>
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-8 w-20" />
            <Skeleton className="h-6 w-32" />
          </>
        )}
        <Skeleton className="h-8 w-16" />
      </div>
      {narrow ? (
        <>
          <div className="flex flex-none flex-col gap-1 px-4 pb-2">
            <Skeleton className="h-11 w-full" />
            <div className="flex h-11 items-center gap-1.5">
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-6 w-24" />
            </div>
          </div>
          <div className="flex min-h-0 flex-1 flex-col gap-3 border-y p-4">
            {readingOr(<Skeleton className="h-4 w-32" />)}
            <Skeleton className="h-64 w-full" />
          </div>
        </>
      ) : (
        <>
          <div className={`flex h-11 flex-none items-center gap-3 pb-1 ${gutter}`}>
            {readingOr(<Skeleton className="h-8 w-72" />)}
            <span className="flex-1" />
            <Skeleton className="h-8 w-32" />
          </div>
          <TableSkeletonGrid
            caption={say(c.RowsOfFile.make({}))}
            loadingLabel={say(c.RowsOfFileLoading.make({}))}
            columns={loadingColumns(10)}
            rows={20}
          />
        </>
      )}
      <div className={`flex h-16 flex-none items-center gap-2 ${gutter}`}>
        <Skeleton className="h-4 w-40" />
        <span className="flex-1" />
        <Skeleton className={narrow ? "h-11 w-40" : "h-9 w-48"} />
      </div>
    </section>
  )
}
