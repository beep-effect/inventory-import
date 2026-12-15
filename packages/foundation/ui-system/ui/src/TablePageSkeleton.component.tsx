/**
 * A page that is a header and a table, while its code or its rows are on their way, in the page's own boxes.
 *
 * @packageDocumentation
 */

import { PageHeaderSkeleton } from "./PageHeader.component.tsx"
import { screenParts } from "./ScreenParts.data.ts"
import { TableSkeleton } from "./TableSkeleton.component.tsx"
import { ViewsSkeleton } from "./Views.component.tsx"
import type { SkeletonColumn } from "./values/SkeletonColumn.value.ts"

/**
 * What `TablePageSkeleton` takes: the page's title, its table's caption and columns, and what its header holds.
 *
 * @category models
 */
export type TablePageSkeletonProps = {
  readonly title?: string
  readonly caption: string
  readonly columns: ReadonlyArray<SkeletonColumn.Encoded>
  readonly line?: boolean
  readonly action?: boolean
  readonly views?: number
}

/**
 * A page that is a header and a table, while its code or its rows are on their way.
 *
 * @category constructors
 */
export function TablePageSkeleton(props: TablePageSkeletonProps) {
  return (
    <div className={screenParts.TablePageSkeleton.className} aria-busy="true">
      <PageHeaderSkeleton
        {...(props.title === undefined ? {} : { title: props.title })}
        {...(props.line === undefined ? {} : { line: props.line })}
        {...(props.action === undefined ? {} : { action: props.action })}
      />
      {props.views === undefined ? null : <ViewsSkeleton count={props.views} />}
      <TableSkeleton caption={props.caption} columns={props.columns} />
    </div>
  )
}
