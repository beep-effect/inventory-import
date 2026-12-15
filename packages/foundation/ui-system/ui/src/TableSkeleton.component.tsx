/**
 * A table while its rows are on their way, drawn in the same boxes as the real thing (the same frame, header row and
 * 36px rows), so nothing on the screen moves when the data arrives. Kept free of the table and review code, so a page
 * whose code is still loading can show one.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"

import { isNarrow } from "./ContentWidth.atoms.ts"
import { screenParts } from "./ScreenParts.data.ts"
import { frameColumnOf } from "./TableSkeleton.rules.ts"
import { DataTableFrameSkeleton } from "./components/data-table/data-table-frame-skeleton.tsx"
import { Skeleton } from "./components/skeleton.tsx"
import {
  StickyTable,
  StickyTableBody,
  StickyTableCell,
  StickyTableColumn,
  StickyTableFrame,
  StickyTableHeader,
  StickyTableRow,
  StickyTableRowHeader
} from "./components/sticky-table.tsx"
import { SkeletonColumn } from "./values/SkeletonColumn.value.ts"

/** One grey bar of a cell, in one of three widths so the rows do not look stamped; at the right in a number column. */
function Bar(props: { readonly seed: number; readonly right?: boolean | undefined }) {
  const n = props.seed % 3
  if (props.right === true) {
    return (
      <Skeleton className={n === 0 ? "ml-auto h-3.5 w-2/3" : n === 1 ? "ml-auto h-3.5 w-1/2" : "ml-auto h-3.5 w-4/5"} />
    )
  }
  return <Skeleton className={n === 0 ? "h-3.5 w-2/3" : n === 1 ? "h-3.5 w-1/2" : "h-3.5 w-4/5"} />
}

/** Phone cards while their rows are on their way, the shape a data table's cards (`DataTableCards`) draw on a phone. */
function CardsSkeleton(props: { readonly lines: number }) {
  return (
    <div aria-hidden className={screenParts.CardsSkeleton.className}>
      {A.makeBy(6, (card) => (
        <div key={card} className="flex flex-col gap-1 border-b px-4 py-3">
          <div className="flex h-6 items-center">
            <Skeleton className={card % 2 === 0 ? "h-4 w-2/3" : "h-4 w-1/2"} />
          </div>
          <div className="grid grid-cols-label-value items-center gap-x-3 gap-y-1">
            {props.lines >= 1
              ? A.makeBy(props.lines, (line) => (
                  <div key={line} className="contents">
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-3 w-16" />
                    </div>
                    <div className="flex h-5 items-center">
                      <Bar seed={card + line} />
                    </div>
                  </div>
                ))
              : null}
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * What `TableSkeleton` takes: the table's caption, its columns as the page writes them, and how many rows.
 *
 * @category models
 */
export type TableSkeletonProps = {
  readonly caption: string
  readonly columns: ReadonlyArray<SkeletonColumn.Encoded>
  readonly rows?: number
}

/**
 * A data table while its rows are on their way: the data table's own frame and header row (with the column names when
 * the page knows them), then rows of grey bars, enough to fill the screen. On a phone, the cards it draws there.
 *
 * @category constructors
 */
export function TableSkeleton(props: TableSkeletonProps) {
  const narrow = useAtomValue(isNarrow)
  if (narrow) return <CardsSkeleton lines={Num.clamp(props.columns.length - 1, { minimum: 1, maximum: 4 })} />
  return (
    <DataTableFrameSkeleton
      caption={props.caption}
      columns={A.map(props.columns, frameColumnOf)}
      {...(props.rows === undefined ? {} : { rows: props.rows })}
    />
  )
}

/**
 * What `TableSkeletonGrid` takes: the grid's caption, its columns read, and how many rows.
 *
 * @category models
 */
export type TableSkeletonGridProps = {
  readonly caption: string
  readonly loadingLabel?: string
  readonly columns: ReadonlyArray<SkeletonColumn>
  readonly rows?: number
}

/**
 * The review's grid while its rows are on their way: the review region's own frame (the sticky table it draws, with
 * its pinned first column), so the review does not move when it arrives.
 *
 * @category constructors
 */
export function TableSkeletonGrid({
  caption,
  loadingLabel = `${caption}, loading`,
  columns,
  rows = 24
}: TableSkeletonGridProps) {
  const minWidth = A.reduce(columns, 0, (total, column) => total + SkeletonColumn.minimumWidth(column))
  return (
    <StickyTableFrame label={loadingLabel} aria-busy="true">
      <StickyTable
        caption={caption}
        widths={A.map(columns, (column) => O.match(column.width, { onNone: () => undefined, onSome: identity }))}
        minWidth={minWidth}
        rowCount={rows + 1}
      >
        <StickyTableHeader>
          <StickyTableRow>
            {A.map(columns, (column, index) => (
              <StickyTableColumn
                key={index}
                pin={index === 0 ? "start" : undefined}
                align={O.match(column.align, { onNone: () => undefined, onSome: identity })}
              >
                {O.match(column.label, {
                  onNone: () => (
                    <Skeleton className={O.contains(column.align, "right") ? "ml-auto h-3 w-16" : "h-3 w-16"} />
                  ),
                  onSome: (label) => label
                })}
              </StickyTableColumn>
            ))}
          </StickyTableRow>
        </StickyTableHeader>
        <StickyTableBody>
          {rows >= 1
            ? A.makeBy(rows, (row) => (
                <StickyTableRow key={row} aria-hidden>
                  {A.map(columns, (column, index) =>
                    index === 0 ? (
                      <StickyTableRowHeader key={index}>
                        <Bar seed={row + index} />
                      </StickyTableRowHeader>
                    ) : (
                      <StickyTableCell
                        key={index}
                        align={O.match(column.align, { onNone: () => undefined, onSome: identity })}
                      >
                        <Bar seed={row + index} right={O.contains(column.align, "right")} />
                      </StickyTableCell>
                    )
                  )}
                </StickyTableRow>
              ))
            : null}
        </StickyTableBody>
      </StickyTable>
    </StickyTableFrame>
  )
}
