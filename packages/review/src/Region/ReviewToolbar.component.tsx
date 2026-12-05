/**
 * Search, history, views and table tools above the review grid.
 *
 * @packageDocumentation
 */

import { Separator } from "@inventory/ui/components/separator"
import { Skeleton } from "@inventory/ui/components/skeleton"

type ReviewToolbarProps = {
  readonly wide: boolean
  readonly loading: boolean
  readonly readOnly: boolean
  readonly search: React.ReactNode
  readonly views: React.ReactNode
  readonly history: React.ReactNode
  readonly tableOptions: React.ReactNode
  readonly density: React.ReactNode
  readonly download: React.ReactNode
  readonly panels: React.ReactNode
  readonly importAction: React.ReactElement | null
}

function TableTools(props: Pick<ReviewToolbarProps, "loading" | "tableOptions" | "density" | "download" | "panels">) {
  return (
    <>
      {props.loading ? null : props.tableOptions}
      {props.density}
      {props.loading ? null : props.download}
      {props.panels}
    </>
  )
}

/**
 * On a desk the history stays at a fixed position as views and import counts change. On a tablet
 * the import stays beside the search, with the views and tools on a second line.
 *
 * @category constructors
 */
export function ReviewToolbar(props: ReviewToolbarProps) {
  const divider = <Separator orientation="vertical" className="mx-1 h-6" />
  const historyDivider = props.readOnly ? null : divider
  const views = props.loading ? <Skeleton className="h-8 w-72" /> : props.views
  const tools = <TableTools {...props} />
  return (
    <div className="flex flex-none flex-wrap items-center gap-2 border-b px-3 py-1">
      {props.loading ? <Skeleton className="h-8 w-56" /> : props.search}
      {props.wide ? (
        <>
          <div className="flex flex-none items-center gap-1">
            {historyDivider}
            {props.history}
            {divider}
            {tools}
          </div>
          <div className="ms-auto flex min-w-0 items-center gap-2">
            {views}
            {props.importAction && <span className="flex">{props.importAction}</span>}
          </div>
        </>
      ) : (
        <>
          <span className="ms-auto flex flex-none">{props.importAction}</span>
          <div className="flex w-full items-center gap-1">
            {views}
            <span className="flex-1" />
            {divider}
            {props.history}
            {historyDivider}
            {tools}
          </div>
        </>
      )}
    </div>
  )
}
