/**
 * A table's view, pure: the view a table opens with (today's columns that fit the page, the rest stepped aside), a
 * column hidden or shown again, and each shown column's width in pixels.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"

import type { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import type { FormatChoiceId } from "./FormatChoice.ts"
import type { GroupPath } from "./Group.ts"
import type { Calculation } from "./Totals.ts"
import type { ColumnLayout } from "./TableView.ts"
import { ColumnPin } from "./TableView.ts"
import { ColumnView, TableView } from "./TableView.ts"

/**
 * The least a column with no width gets when the others take the room: a sentence still shows a few words (today's
 * held lists, `ListTable.data.ts`).
 *
 * @category constants
 */
export const leastFlexible = 160

const widthOf = (layout: ColumnLayout): number => O.getOrElse(layout.width, () => leastFlexible)

/**
 * Which columns step aside when a table opens in `room` pixels, as today's Items table decides it (`fitting`): none
 * when they all fit beside `around` (the page's gutters and the frame), else the queue steps aside one by one, lowest
 * place first, each freeing its width, until the rest fit.
 *
 * @category rules
 */
export const steppedAside: {
  (room: number, around: number): (layout: ReadonlyArray<ColumnLayout>) => ReadonlyArray<PropertyApiName>
  (layout: ReadonlyArray<ColumnLayout>, room: number, around: number): ReadonlyArray<PropertyApiName>
} = dual(3, (layout: ReadonlyArray<ColumnLayout>, room: number, around: number): ReadonlyArray<PropertyApiName> => {
  const all = around + A.reduce(layout, 0, (sum, column) => sum + widthOf(column))
  const queue = A.sort(
    A.filter(layout, (column) => O.isSome(column.stepsAside)),
    Order.mapInput(O.makeOrder(Num.Order), (column: ColumnLayout) => column.stepsAside)
  )
  // Each column in the queue shows while what is still needed fits; one that does not steps aside and frees its width.
  const [, aside] = A.mapAccum(queue, all, (needed, column) =>
    needed > room ? [needed - widthOf(column), O.some(column.property)] : [needed, O.none<PropertyApiName>()]
  )
  return A.getSomes(aside)
})

/**
 * The view a table opens with: its columns in the layout's order, at their widths, the ones that do not fit `room`
 * hidden ({@link steppedAside}).
 *
 * @category constructors
 */
export const initialView: {
  (room: number, around: number): (layout: A.NonEmptyReadonlyArray<ColumnLayout>) => TableView
  (layout: A.NonEmptyReadonlyArray<ColumnLayout>, room: number, around: number): TableView
} = dual(3, (layout: A.NonEmptyReadonlyArray<ColumnLayout>, room: number, around: number): TableView => {
  const aside = steppedAside(layout, room, around)
  return TableView.make({
    columns: A.map(layout, (column) =>
      ColumnView.make({
        property: column.property,
        width: column.width,
        pin: column.pin,
        hidden: A.contains(aside, column.property)
      })
    )
  })
})

const changeColumn = (
  view: TableView,
  property: PropertyApiName,
  change: (column: ColumnView) => ColumnView
): TableView =>
  TableView.make({
    ...view,
    columns: A.map(view.columns, (column) => (column.property === property ? change(column) : column))
  })

/**
 * Hides a column, as its heading's "Hide" does; a hidden one stays hidden.
 *
 * @category rules
 */
export const hideColumn: {
  (property: PropertyApiName): (view: TableView) => TableView
  (view: TableView, property: PropertyApiName): TableView
} = dual(2, (view: TableView, property: PropertyApiName): TableView =>
  changeColumn(view, property, (column) => ColumnView.make({ ...column, hidden: true }))
)

/**
 * Chooses a column's format by its id, or Default (none), in its place, as the heading's Format submenu does.
 *
 * @category rules
 */
export const chooseFormat: {
  (property: PropertyApiName, format: O.Option<FormatChoiceId>): (view: TableView) => TableView
  (view: TableView, property: PropertyApiName, format: O.Option<FormatChoiceId>): TableView
} = dual(3, (view: TableView, property: PropertyApiName, format: O.Option<FormatChoiceId>): TableView =>
  changeColumn(view, property, (column) => ColumnView.make({ ...column, format }))
)

/**
 * Chooses the calculation under a column in the totals row, or none ("None" in its menu), in its place.
 *
 * @category rules
 */
export const chooseTotal: {
  (property: PropertyApiName, total: O.Option<Calculation>): (view: TableView) => TableView
  (view: TableView, property: PropertyApiName, total: O.Option<Calculation>): TableView
} = dual(3, (view: TableView, property: PropertyApiName, total: O.Option<Calculation>): TableView =>
  changeColumn(view, property, (column) => ColumnView.make({ ...column, total }))
)

/**
 * Switches the coverage line under the headings on or off, as the View list's "Coverage" does.
 *
 * @category rules
 */
export const switchCoverage = (view: TableView): TableView => TableView.make({ ...view, coverage: !view.coverage })

/**
 * Groups the rows by these columns, outermost first, as the Group menu sets them; every group opens again, since a path
 * names a group only under the grouping it was closed in. None: the rows are not grouped.
 *
 * @category rules
 */
export const groupRowsBy: {
  (groupBy: ReadonlyArray<PropertyApiName>): (view: TableView) => TableView
  (view: TableView, groupBy: ReadonlyArray<PropertyApiName>): TableView
} = dual(2, (view: TableView, groupBy: ReadonlyArray<PropertyApiName>): TableView =>
  TableView.make({ ...view, groupBy: A.dedupe(groupBy), closed: [] })
)

/**
 * A heading's "Group by": the column is added as the innermost grouping, or, when the rows are grouped by it already,
 * taken out.
 *
 * @category rules
 */
export const toggleGroupBy: {
  (property: PropertyApiName): (view: TableView) => TableView
  (view: TableView, property: PropertyApiName): TableView
} = dual(2, (view: TableView, property: PropertyApiName): TableView =>
  groupRowsBy(
    view,
    A.contains(view.groupBy, property)
      ? A.filter(view.groupBy, (name) => name !== property)
      : A.append(view.groupBy, property)
  )
)

const samePath = (a: GroupPath, b: GroupPath): boolean =>
  a.length === b.length && A.every(a, (text, index) => text === b[index])

/**
 * Whether a group is closed.
 *
 * @category predicates
 */
export const isClosed: {
  (path: GroupPath): (view: TableView) => boolean
  (view: TableView, path: GroupPath): boolean
} = dual(2, (view: TableView, path: GroupPath): boolean => A.some(view.closed, (closed) => samePath(closed, path)))

/**
 * Opens a closed group or closes an open one, as its row's button does; the groups inside it keep their own state.
 *
 * @category rules
 */
export const toggleGroup: {
  (path: GroupPath): (view: TableView) => TableView
  (view: TableView, path: GroupPath): TableView
} = dual(2, (view: TableView, path: GroupPath): TableView =>
  TableView.make({
    ...view,
    closed: isClosed(view, path)
      ? A.filter(view.closed, (closed) => !samePath(closed, path))
      : A.append(view.closed, path)
  })
)

/**
 * Shows a hidden column or hides a shown one, in its place, as the View list's tick does.
 *
 * @category rules
 */
export const toggleColumn: {
  (property: PropertyApiName): (view: TableView) => TableView
  (view: TableView, property: PropertyApiName): TableView
} = dual(2, (view: TableView, property: PropertyApiName): TableView =>
  changeColumn(view, property, (column) => ColumnView.make({ ...column, hidden: !column.hidden }))
)

/**
 * The columns shown, in display order.
 *
 * @category getters
 */
export const shownColumns = (view: TableView): ReadonlyArray<ColumnView> =>
  A.filter(view.columns, (column) => !column.hidden)

/**
 * Each shown column's width in pixels: its own, or, for a column with no width, the room the shown columns with a
 * width leave beside `around`, never less than {@link leastFlexible} (today's held list's flexible column).
 *
 * @category rules
 */
export const shownWidths: {
  (room: number, around: number): (view: TableView) => ReadonlyArray<readonly [PropertyApiName, number]>
  (view: TableView, room: number, around: number): ReadonlyArray<readonly [PropertyApiName, number]>
} = dual(3, (view: TableView, room: number, around: number): ReadonlyArray<readonly [PropertyApiName, number]> => {
  const shown = shownColumns(view)
  const fixed = A.reduce(shown, 0, (sum, column) => sum + O.getOrElse(column.width, () => 0))
  const flexible = Num.max(leastFlexible, room - around - fixed)
  return A.map(shown, (column) => [column.property, O.getOrElse(column.width, () => flexible)] as const)
})

/**
 * A shown column as the frame lays it out: its width in pixels, where it is held, and how far from its edge it sticks
 * (the widths of the columns held before it at the start, or after it at the end).
 *
 * @category models
 */
export interface LaidOut {
  readonly property: PropertyApiName
  readonly width: number
  readonly pin: ColumnPin
  readonly offset: number
}

const pinOrder: { readonly [K in ColumnPin]: number } = { Start: 0, None: 1, End: 2 }

/**
 * Columns placed as today's frame places them (TanStack's column pinning): the ones held at the start first, then the
 * rest, then the ones held at the end, each in its own order; a column held at the start sticks after the widths of
 * the held columns before it, one held at the end before the widths of the held columns after it. It also places
 * columns the view does not hold, such as a column of a row's buttons.
 *
 * @category rules
 */
export const placeHeld = <C extends { readonly width: number; readonly pin: ColumnPin }>(
  columns: ReadonlyArray<C>
): ReadonlyArray<C & { readonly offset: number }> => {
  const placed = A.map(
    A.sort(
      A.map(columns, (column, index) => [column, index] as const),
      Order.combine(
        Order.mapInput(Num.Order, ([column]: readonly [C, number]) => pinOrder[column.pin]),
        Order.mapInput(Num.Order, ([, index]: readonly [C, number]) => index)
      )
    ),
    ([column]) => column
  )
  const sumOf = (some: ReadonlyArray<C>) => A.reduce(some, 0, (sum, column) => sum + column.width)
  return A.map(placed, (column, at) => ({
    ...column,
    offset: ColumnPin.match(column.pin, {
      Start: () => sumOf(A.filter(A.take(placed, at), (before) => ColumnPin.is.Start(before.pin))),
      End: () => sumOf(A.filter(A.drop(placed, at + 1), (after) => ColumnPin.is.End(after.pin))),
      None: () => 0
    })
  }))
}

/**
 * The shown columns as today's frame lays them out, by {@link placeHeld}.
 *
 * @category rules
 */
export const shownLayout: {
  (room: number, around: number): (view: TableView) => ReadonlyArray<LaidOut>
  (view: TableView, room: number, around: number): ReadonlyArray<LaidOut>
} = dual(3, (view: TableView, room: number, around: number): ReadonlyArray<LaidOut> =>
  placeHeld(
    A.map(A.zip(shownWidths(view, room, around), shownColumns(view)), ([[property, width], column]) => ({
      property,
      width,
      pin: column.pin
    }))
  )
)
