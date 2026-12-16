/**
 * The table's layout rules: the room its scroll keeps clear for the held heading and totals.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"

import type * as React from "react"

import type { ColumnPin } from "@beep/table-schema/TableView"

import type { FrameColumn } from "./DataTable.component.tsx"

// How wide the held columns are at each edge.
const heldWidth: {
  (pin: ColumnPin): (columns: ReadonlyArray<FrameColumn>) => number
  (columns: ReadonlyArray<FrameColumn>, pin: ColumnPin): number
} = dual(2, (columns: ReadonlyArray<FrameColumn>, pin: ColumnPin): number =>
  A.reduce(
    A.filter(columns, (column) => column.pin === pin),
    0,
    (sum, column) => Num.sum(sum, column.width)
  )
)

/**
 * The scrolling region's inline padding: the held columns' widths at each edge, as today's `scroll-pt-10` keeps the
 * held heading row clear. A cell the browser scrolls into view (a heading's menu reached with Tab, a focused cell) is
 * brought to the held columns' inner edge, never left under them.
 *
 * @category getters
 */
export const scrollPadding = (columns: ReadonlyArray<FrameColumn>): React.CSSProperties => ({
  scrollPaddingInlineStart: `${heldWidth(columns, "Start")}px`,
  scrollPaddingInlineEnd: `${heldWidth(columns, "End")}px`
})
