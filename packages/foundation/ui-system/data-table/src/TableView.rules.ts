/**
 * A table's view, pure: the view a table opens with (today's columns that fit the page, the rest stepped aside), a
 * column hidden or shown again, and each shown column's width in pixels.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { FormatChoiceId } from "@beep/table-schema/FormatChoice"
import type { GroupPath } from "@beep/table-schema/Group"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import type { ColumnLayout } from "@beep/table-schema/TableView"
import { ColumnPin, ColumnRun } from "@beep/table-schema/TableView"
import { ColumnView, TableView } from "@beep/table-schema/TableView"
import type { Calculation } from "@beep/table-schema/Totals"

import { leastFlexible, typeIconRoom, widthLeast, widthMost } from "./TableView.data.ts"
import type { MoveSide } from "./values/MoveSide.value.ts"

// A column's width added to `sum`: its own, else the least a flexible column gets.
const plusWidth: {
  (layout: ColumnLayout): (sum: number) => number
  (sum: number, layout: ColumnLayout): number
} = dual(2, (sum: number, layout: ColumnLayout): number =>
  O.match(layout.width, { onNone: () => sum + leastFlexible, onSome: (width) => sum + width })
)

/**
 * Which columns step aside when a table opens in `room` pixels, as today's Items table decides it (`fitting`): none
 * when they all fit beside `around` (the page's gutters and the frame), else the queue steps aside one by one, lowest
 * place first, each freeing its width, until the rest fit.
 *
 * @category getters
 */
export const steppedAside: {
  /**
   * Data-last: the room and what is around the table first, for a check asked of each layout.
   *
   * **Example** (Every column fits a wide frame)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnLayout } from "@beep/table-schema/TableView"
   * import { steppedAside } from "@inventory/data-table/TableView.rules"
   *
   * const layout = [
   *   ColumnLayout.make({ property: PropertyApiName.make("sku"), width: O.some(120) }),
   *   ColumnLayout.make({ property: PropertyApiName.make("note"), width: O.some(200), stepsAside: O.some(1) })
   * ]
   * steppedAside(1000, 40)(layout).length // => 0
   * ```
   */
  (room: number, around: number): (layout: ReadonlyArray<ColumnLayout>) => ReadonlyArray<PropertyApiName>
  /**
   * Data-first: the layout, the room and what is around the table.
   *
   * **Example** (The lowest place steps aside first)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnLayout } from "@beep/table-schema/TableView"
   * import { steppedAside } from "@inventory/data-table/TableView.rules"
   *
   * const note = PropertyApiName.make("note")
   * const layout = [
   *   ColumnLayout.make({ property: PropertyApiName.make("sku"), width: O.some(120) }),
   *   ColumnLayout.make({ property: PropertyApiName.make("name") }),
   *   ColumnLayout.make({ property: note, width: O.some(200), stepsAside: O.some(1) }),
   *   ColumnLayout.make({ property: PropertyApiName.make("price"), width: O.some(100), stepsAside: O.some(2) })
   * ]
   * steppedAside(layout, 500, 40) // => [note]
   * ```
   */
  (layout: ReadonlyArray<ColumnLayout>, room: number, around: number): ReadonlyArray<PropertyApiName>
} = dual(3, (layout: ReadonlyArray<ColumnLayout>, room: number, around: number): ReadonlyArray<PropertyApiName> => {
  const all = around + A.reduce(layout, 0, plusWidth)
  const queue = A.sort(
    A.filter(layout, (column) => O.isSome(column.stepsAside)),
    Order.mapInput(O.makeOrder(Num.Order), (column: ColumnLayout) => column.stepsAside)
  )
  // Each column in the queue shows while what is still needed fits; one that does not steps aside and frees its width.
  const [, aside] = A.mapAccum(queue, all, (needed, column) =>
    needed > room ? [needed - plusWidth(0, column), O.some(column.property)] : [needed, O.none<PropertyApiName>()]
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
  /**
   * Data-last: the room and what is around the table first, for a pipe from the layout.
   *
   * **Example** (A wide frame hides nothing)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnLayout } from "@beep/table-schema/TableView"
   * import { initialView } from "@inventory/data-table/TableView.rules"
   *
   * const layout = A.make(
   *   ColumnLayout.make({ property: PropertyApiName.make("sku"), width: O.some(120) }),
   *   ColumnLayout.make({ property: PropertyApiName.make("note"), width: O.some(200), stepsAside: O.some(1) })
   * )
   * A.map(initialView(1000, 40)(layout).columns, (column) => column.hidden) // => [false, false]
   * ```
   */
  (room: number, around: number): (layout: A.NonEmptyReadonlyArray<ColumnLayout>) => TableView
  /**
   * Data-first: the layout, the room and what is around the table.
   *
   * **Example** (A column that does not fit opens hidden)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnLayout } from "@beep/table-schema/TableView"
   * import { initialView } from "@inventory/data-table/TableView.rules"
   *
   * const layout = A.make(
   *   ColumnLayout.make({ property: PropertyApiName.make("sku"), width: O.some(120) }),
   *   ColumnLayout.make({ property: PropertyApiName.make("name") }),
   *   ColumnLayout.make({ property: PropertyApiName.make("note"), width: O.some(200), stepsAside: O.some(1) })
   * )
   * A.map(initialView(layout, 400, 40).columns, (column) => column.hidden) // => [false, false, true]
   * ```
   */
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

const changeColumn: {
  (property: PropertyApiName, change: (column: ColumnView) => ColumnView): (view: TableView) => TableView
  (view: TableView, property: PropertyApiName, change: (column: ColumnView) => ColumnView): TableView
} = dual(3, (view: TableView, property: PropertyApiName, change: (column: ColumnView) => ColumnView): TableView =>
  TableView.make(
    Struct.assign(view, {
      columns: A.map(view.columns, (column) => (column.property === property ? change(column) : column))
    })
  )
)

// A change of one column's hidden mark, worked out from the column as it was: one builder for Hide and the View list's
// tick.
const hiding = (
  hidden: (column: ColumnView) => boolean
): {
  (property: PropertyApiName): (view: TableView) => TableView
  (view: TableView, property: PropertyApiName): TableView
} =>
  dual(2, (view: TableView, property: PropertyApiName): TableView =>
    changeColumn(view, property, (column) => ColumnView.make(Struct.assign(column, { hidden: hidden(column) })))
  )

/**
 * Hides a column, as its heading's "Hide" does; a hidden one stays hidden.
 *
 * @category combinators
 */
export const hideColumn: {
  /**
   * Data-last: the column first, for a pipe from the view.
   *
   * **Example** (Hide a column)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { hideColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * A.map(pipe(view, hideColumn(name)).columns, (column) => column.hidden) // => [false, true]
   * ```
   */
  (property: PropertyApiName): (view: TableView) => TableView
  /**
   * Data-first: the view and the column.
   *
   * **Example** (A hidden column stays hidden)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { hideColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * A.map(hideColumn(hideColumn(view, name), name).columns, (column) => column.hidden) // => [false, true]
   * ```
   */
  (view: TableView, property: PropertyApiName): TableView
} = hiding(() => true)

/**
 * Chooses a column's format by its id, or Default (none), in its place, as the heading's Format submenu does.
 *
 * @category combinators
 */
export const chooseFormat: {
  /**
   * Data-last: the column and the format first, for a pipe from the view.
   *
   * **Example** (Back to the column's own format)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { chooseFormat } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * A.map(pipe(view, chooseFormat(name, O.none())).columns, (column) => column.format) // => [O.none(), O.none()]
   * ```
   */
  (property: PropertyApiName, format: O.Option<FormatChoiceId>): (view: TableView) => TableView
  /**
   * Data-first: the view, the column and the format.
   *
   * **Example** (Choose a format by its id)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { FormatChoiceId } from "@beep/table-schema/FormatChoice"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { chooseFormat } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * const upper = FormatChoiceId.make("upper")
   * A.map(chooseFormat(view, name, O.some(upper)).columns, (column) => column.format) // => [O.none(), O.some(upper)]
   * ```
   */
  (view: TableView, property: PropertyApiName, format: O.Option<FormatChoiceId>): TableView
} = dual(3, (view: TableView, property: PropertyApiName, format: O.Option<FormatChoiceId>): TableView =>
  changeColumn(view, property, (column) => ColumnView.make(Struct.assign(column, { format })))
)

/**
 * Chooses the calculation under a column in the totals row, or none ("None" in its menu), in its place.
 *
 * @category combinators
 */
export const chooseTotal: {
  /**
   * Data-last: the column and the calculation first, for a pipe from the view.
   *
   * **Example** (Total a column)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { chooseTotal } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * A.map(pipe(view, chooseTotal(sku, O.some("Count"))).columns, (column) => column.total) // => [O.some("Count"), O.none()]
   * ```
   */
  (property: PropertyApiName, total: O.Option<Calculation>): (view: TableView) => TableView
  /**
   * Data-first: the view, the column and the calculation.
   *
   * **Example** (None leaves the totals row empty under it)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { chooseTotal } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * const counted = chooseTotal(view, sku, O.some("Count"))
   * A.map(chooseTotal(counted, sku, O.none()).columns, (column) => column.total) // => [O.none(), O.none()]
   * ```
   */
  (view: TableView, property: PropertyApiName, total: O.Option<Calculation>): TableView
} = dual(3, (view: TableView, property: PropertyApiName, total: O.Option<Calculation>): TableView =>
  changeColumn(view, property, (column) => ColumnView.make(Struct.assign(column, { total })))
)

/**
 * Switches the coverage line under the headings on or off, as the View list's "Coverage" does.
 *
 * @category combinators
 */
export const switchCoverage = (view: TableView): TableView =>
  TableView.make(Struct.assign(view, { coverage: !view.coverage }))

/**
 * Switches the headings' type icons on or off, as the View list's "Type icons" does (decision
 * type-icons-are-off-until-switched-on-from-view).
 *
 * @category combinators
 */
export const switchTypeIcons = (view: TableView): TableView =>
  TableView.make(Struct.assign(view, { typeIcons: !view.typeIcons }))

/**
 * Groups the rows by these columns, outermost first, as the Group menu sets them; every group opens again, since a path
 * names a group only under the grouping it was closed in. None: the rows are not grouped.
 *
 * @category combinators
 */
export const groupRowsBy: {
  /**
   * Data-last: the grouping columns first, for a pipe from the view.
   *
   * **Example** (Group by one column)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { groupRowsBy } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * pipe(view, groupRowsBy([sku])).groupBy // => [sku]
   * ```
   */
  (groupBy: ReadonlyArray<PropertyApiName>): (view: TableView) => TableView
  /**
   * Data-first: the view and the grouping columns.
   *
   * **Example** (A new grouping opens every group)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { groupRowsBy, toggleGroup } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * groupRowsBy(toggleGroup(view, ["Each"]), [name]).closed // => []
   * ```
   */
  (view: TableView, groupBy: ReadonlyArray<PropertyApiName>): TableView
} = dual(2, (view: TableView, groupBy: ReadonlyArray<PropertyApiName>): TableView =>
  TableView.make(Struct.assign(view, { groupBy: A.dedupe(groupBy), closed: [] }))
)

/**
 * A heading's "Group by": the column is added as the innermost grouping, or, when the rows are grouped by it already,
 * taken out.
 *
 * @category combinators
 */
export const toggleGroupBy: {
  /**
   * Data-last: the column first, for a pipe from the view.
   *
   * **Example** (Group by a heading, then take it out)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { toggleGroupBy } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * pipe(view, toggleGroupBy(name), toggleGroupBy(name)).groupBy // => []
   * ```
   */
  (property: PropertyApiName): (view: TableView) => TableView
  /**
   * Data-first: the view and the column.
   *
   * **Example** (A column is added as the innermost grouping)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { toggleGroupBy } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * toggleGroupBy(toggleGroupBy(view, sku), name).groupBy // => [sku, name]
   * ```
   */
  (view: TableView, property: PropertyApiName): TableView
} = dual(2, (view: TableView, property: PropertyApiName): TableView =>
  groupRowsBy(
    view,
    A.contains(view.groupBy, property)
      ? A.filter(view.groupBy, (name) => name !== property)
      : A.append(view.groupBy, property)
  )
)

const samePath: {
  (b: GroupPath): (a: GroupPath) => boolean
  (a: GroupPath, b: GroupPath): boolean
} = dual(
  2,
  (a: GroupPath, b: GroupPath): boolean => a.length === b.length && A.every(a, (text, index) => text === b[index])
)

/**
 * Whether a group is closed.
 *
 * @category predicates
 */
export const isClosed: {
  /**
   * Data-last: the group's path first, for a check asked of each view.
   *
   * **Example** (Ask of a group's row)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { isClosed, toggleGroup } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * const eachClosed = isClosed(["Each"])
   * eachClosed(toggleGroup(view, ["Each"])) // => true
   * ```
   */
  (path: GroupPath): (view: TableView) => boolean
  /**
   * Data-first: the view and the group's path.
   *
   * **Example** (Every group starts open)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { isClosed } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * isClosed(view, ["Each"]) // => false
   * ```
   */
  (view: TableView, path: GroupPath): boolean
} = dual(2, (view: TableView, path: GroupPath): boolean => A.some(view.closed, (closed) => samePath(closed, path)))

/**
 * Opens a closed group or closes an open one, as its row's button does; the groups inside it keep their own state.
 *
 * @category combinators
 */
export const toggleGroup: {
  /**
   * Data-last: the group's path first, for a pipe from the view.
   *
   * **Example** (Close a group)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { toggleGroup } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * pipe(view, toggleGroup(["Each"])).closed // => [["Each"]]
   * ```
   */
  (path: GroupPath): (view: TableView) => TableView
  /**
   * Data-first: the view and the group's path.
   *
   * **Example** (Open it again)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { toggleGroup } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * toggleGroup(toggleGroup(view, ["Each"]), ["Each"]).closed // => []
   * ```
   */
  (view: TableView, path: GroupPath): TableView
} = dual(2, (view: TableView, path: GroupPath): TableView =>
  TableView.make(
    Struct.assign(view, {
      closed: isClosed(view, path)
        ? A.filter(view.closed, (closed) => !samePath(closed, path))
        : A.append(view.closed, path)
    })
  )
)

/**
 * Shows a hidden column or hides a shown one, in its place, as the View list's tick does.
 *
 * @category combinators
 */
export const toggleColumn: {
  /**
   * Data-last: the column first, for a pipe from the view.
   *
   * **Example** (Untick a column in the View list)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { toggleColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * A.map(pipe(view, toggleColumn(sku)).columns, (column) => column.hidden) // => [true, false]
   * ```
   */
  (property: PropertyApiName): (view: TableView) => TableView
  /**
   * Data-first: the view and the column.
   *
   * **Example** (Tick it again)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { toggleColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * A.map(toggleColumn(toggleColumn(view, sku), sku).columns, (column) => column.hidden) // => [false, false]
   * ```
   */
  (view: TableView, property: PropertyApiName): TableView
} = hiding((column) => !column.hidden)

/**
 * The columns shown, in display order.
 *
 * @category getters
 */
export const shownColumns = (view: TableView): ReadonlyArray<ColumnView> =>
  A.filter(view.columns, (column) => !column.hidden)

/**
 * What the view adds to every column it draws: {@link typeIconRoom} while the View list's "Type icons" is on, so a
 * label reads as whole beside its icon as it does without one (the rationale of decision
 * type-icons-are-off-until-switched-on-from-view: shown icons widen columns so their labels still read whole); nothing
 * at rest, so the table is drawn at its set widths.
 * A width the view holds is always the column's own, without it.
 *
 * @category getters
 */
export const iconRoom = (view: TableView): number => (view.typeIcons ? typeIconRoom : 0)

/**
 * Each shown column's width in pixels: its own, or, for a column with no width, the room the shown columns with a
 * width leave beside `around`, never less than {@link leastFlexible} (today's held list's flexible column); each with
 * the view's {@link iconRoom} added.
 *
 * @category getters
 */
export const shownWidths: {
  /**
   * Data-last: the room and what is around the table first, for a pipe from the view.
   *
   * **Example** (A narrow frame still gives the flexible column its least)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { shownWidths } from "@inventory/data-table/TableView.rules"
   *
   * const view = TableView.make({
   *   columns: [
   *     ColumnView.make({ property: PropertyApiName.make("sku"), width: O.some(120) }),
   *     ColumnView.make({ property: PropertyApiName.make("name") })
   *   ]
   * })
   * A.map(pipe(view, shownWidths(100, 40)), ([, width]) => width) // => [120, 160]
   * ```
   */
  (room: number, around: number): (view: TableView) => ReadonlyArray<readonly [PropertyApiName, number]>
  /**
   * Data-first: the view, the room and what is around the table.
   *
   * **Example** (The column with no width takes the room left)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { shownWidths } from "@inventory/data-table/TableView.rules"
   *
   * const view = TableView.make({
   *   columns: [
   *     ColumnView.make({ property: PropertyApiName.make("sku"), width: O.some(120) }),
   *     ColumnView.make({ property: PropertyApiName.make("name") })
   *   ]
   * })
   * A.map(shownWidths(view, 500, 40), ([, width]) => width) // => [120, 340]
   * ```
   */
  (view: TableView, room: number, around: number): ReadonlyArray<readonly [PropertyApiName, number]>
} = dual(3, (view: TableView, room: number, around: number): ReadonlyArray<readonly [PropertyApiName, number]> => {
  const shown = shownColumns(view)
  const added = iconRoom(view)
  const fixed = A.reduce(
    shown,
    0,
    (sum, column) => sum + O.match(column.width, { onNone: () => 0, onSome: (width) => width + added })
  )
  const flexible = Num.max(leastFlexible + added, room - around - fixed)
  return A.map(
    shown,
    (column) =>
      [column.property, O.match(column.width, { onNone: () => flexible, onSome: (width) => width + added })] as const
  )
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

const pinOrder: R.ReadonlyRecord<ColumnPin, number> = { Start: 0, None: 1, End: 2 }

/**
 * Columns placed as today's frame places them (TanStack's column pinning): the ones held at the start first, then the
 * rest, then the ones held at the end, each in its own order; a column held at the start sticks after the widths of
 * the held columns before it, one held at the end before the widths of the held columns after it. It also places
 * columns the view does not hold, such as a column of a row's buttons.
 *
 * @category getters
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
 * @category getters
 */
export const shownLayout: {
  /**
   * Data-last: the room and what is around the table first, for a pipe from the view.
   *
   * **Example** (A held column is drawn first)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { shownLayout } from "@inventory/data-table/TableView.rules"
   *
   * const view = TableView.make({
   *   columns: [
   *     ColumnView.make({ property: PropertyApiName.make("name"), width: O.some(200) }),
   *     ColumnView.make({ property: PropertyApiName.make("sku"), width: O.some(120), pin: "Start" })
   *   ]
   * })
   * A.map(pipe(view, shownLayout(1000, 40)), (column) => column.width) // => [120, 200]
   * ```
   */
  (room: number, around: number): (view: TableView) => ReadonlyArray<LaidOut>
  /**
   * Data-first: the view, the room and what is around the table.
   *
   * **Example** (The second held column sticks after the first)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { shownLayout } from "@inventory/data-table/TableView.rules"
   *
   * const view = TableView.make({
   *   columns: [
   *     ColumnView.make({ property: PropertyApiName.make("sku"), width: O.some(120), pin: "Start" }),
   *     ColumnView.make({ property: PropertyApiName.make("code"), width: O.some(80), pin: "Start" }),
   *     ColumnView.make({ property: PropertyApiName.make("name"), width: O.some(200) })
   *   ]
   * })
   * A.map(shownLayout(view, 1000, 40), (column) => column.offset) // => [0, 120, 0]
   * ```
   */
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

// -----------------------------------------------------------------------------
// Moving, pinning and sizing a column
// -----------------------------------------------------------------------------

// The view with these columns, in this order; a view always has a column, so an empty list leaves it as it was.
const withColumns: {
  (columns: ReadonlyArray<ColumnView>): (view: TableView) => TableView
  (view: TableView, columns: ReadonlyArray<ColumnView>): TableView
} = dual(2, (view: TableView, columns: ReadonlyArray<ColumnView>): TableView =>
  A.isReadonlyArrayNonEmpty(columns) ? TableView.make(Struct.assign(view, { columns })) : view
)

/**
 * The view with its columns grouped by where they are held: the ones held at the start first, then the rest, then the
 * ones held at the end, each group in its own order (a stable sort). Every rule below keeps a view grouped this way, so
 * the array's order is the drawn order and the View list, the heading row and the cards read one order. Idempotent.
 *
 * @category combinators
 */
export const groupByPin = (view: TableView): TableView =>
  withColumns(
    view,
    A.map(
      A.sort(
        A.map(view.columns, (column, index) => [column, index] as const),
        Order.combine(
          Order.mapInput(Num.Order, ([column]: readonly [ColumnView, number]) => pinOrder[column.pin]),
          Order.mapInput(Num.Order, ([, index]: readonly [ColumnView, number]) => index)
        )
      ),
      ([column]) => column
    )
  )

/**
 * Whether the table's definition holds a column (its pin in the view the table opened with is not None): it stays as
 * defined in the view, offering no Pin to start, no Unpin and no Move, and no column moves past it. A frame too narrow
 * to hold it draws it scrolling with the rest ({@link heldInRoom}), which changes only the drawing, never the view.
 *
 * **Details**
 *
 * A column the definition pins is part of the table's design, so a person neither unpins nor moves it, and no column
 * moves past it.
 *
 * @category predicates
 */
export const heldByDefinition: {
  /**
   * Data-last: the column first, for a check asked of the view the table opened with.
   *
   * **Example** (A column the definition holds at the start)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { heldByDefinition } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const base = TableView.make({ columns: [ColumnView.make({ property: sku, pin: "Start" })] })
   * heldByDefinition(sku)(base) // => true
   * ```
   */
  (property: PropertyApiName): (base: TableView) => boolean
  /**
   * Data-first: the view the table opened with and the column.
   *
   * **Example** (A column held nowhere)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { heldByDefinition } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * heldByDefinition(view, name) // => false
   * ```
   */
  (base: TableView, property: PropertyApiName): boolean
} = dual(2, (base: TableView, property: PropertyApiName): boolean =>
  A.some(base.columns, (column) => column.property === property && !ColumnPin.is.None(column.pin))
)

const indexOf: {
  (property: PropertyApiName): (view: TableView) => O.Option<number>
  (view: TableView, property: PropertyApiName): O.Option<number>
} = dual(2, (view: TableView, property: PropertyApiName): O.Option<number> =>
  A.findFirstIndex(view.columns, (column) => column.property === property)
)

/**
 * The shown column a move would swap a column with: the nearest shown one on that side held where it is held (a
 * hidden one keeps its slot), none at its group's edge or when either is held by the definition.
 *
 * @category getters
 */
export const moveTarget: {
  /**
   * Data-last: the view the table opened with, the column and the side first, for a pipe from the view.
   *
   * **Example** (The first column has nothing to its left)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { moveTarget } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * pipe(view, moveTarget(view, sku, "Left")) // => O.none()
   * ```
   */
  (base: TableView, property: PropertyApiName, side: MoveSide): (view: TableView) => O.Option<number>
  /**
   * Data-first: the view, the view the table opened with, the column and the side.
   *
   * **Example** (Swap with the column to the left)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { moveTarget } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * moveTarget(view, view, name, "Left") // => O.some(0)
   * ```
   */
  (view: TableView, base: TableView, property: PropertyApiName, side: MoveSide): O.Option<number>
} = dual(4, (view: TableView, base: TableView, property: PropertyApiName, side: MoveSide): O.Option<number> =>
  O.flatMap(indexOf(view, property), (at) => {
    const column = A.getUnsafe(view.columns, at)
    if (heldByDefinition(base, property)) return O.none()
    const sameGroup = A.filterMap(
      A.map(view.columns, (other, index) => [other, index] as const),
      ([other, index]) =>
        other.pin === column.pin && !other.hidden && (side === "Left" ? index < at : index > at)
          ? Result.succeed(index)
          : Result.failVoid
    )
    const nearest = side === "Left" ? A.last(sameGroup) : A.head(sameGroup)
    return O.filter(nearest, (index) => !heldByDefinition(base, A.getUnsafe(view.columns, index).property))
  })
)

/**
 * A heading's "Move left" or "Move right": the column moves past the nearest shown column on that side among the
 * columns held where it is held (start, none or end), never across that boundary; passed hidden columns keep their
 * order relative to the other columns. None where it cannot move (its heading then offers no entry).
 *
 * @category combinators
 */
export const moveColumn: {
  /**
   * Data-last: the view the table opened with, the column and the side first, for a pipe from the view.
   *
   * **Example** (Move a column right)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { moveColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * O.map(pipe(view, moveColumn(view, sku, "Right")), (moved) => A.map(moved.columns, (column) => column.property)) // => O.some([name, sku])
   * ```
   */
  (base: TableView, property: PropertyApiName, side: MoveSide): (view: TableView) => O.Option<TableView>
  /**
   * Data-first: the view, the view the table opened with, the column and the side.
   *
   * **Example** (The last column cannot move right)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { moveColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * moveColumn(view, view, name, "Right") // => O.none()
   * ```
   */
  (view: TableView, base: TableView, property: PropertyApiName, side: MoveSide): O.Option<TableView>
} = dual(4, (view: TableView, base: TableView, property: PropertyApiName, side: MoveSide): O.Option<TableView> =>
  O.flatMap(indexOf(view, property), (at) =>
    O.map(moveTarget(view, base, property, side), (other) => {
      const moved = A.getUnsafe(view.columns, at)
      const without = A.appendAll(A.take(view.columns, at), A.drop(view.columns, at + 1))
      return withColumns(view, A.flatten([A.take(without, other), [moved], A.drop(without, other)]))
    })
  )
)

/**
 * The View list's reorder: `order` is the columns the list shows, in their new order (a permutation of them); the
 * columns it does not list (the ones always shown) keep their slots. None when it is not a permutation, when a column
 * would leave the columns held where it is held, or when a column the definition holds would move.
 *
 * @category combinators
 */
export const reorderColumns: {
  /**
   * Data-last: the definition's view and the new order first, for a pipe from the view.
   *
   * **Example** (A move out of the held columns is refused)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { reorderColumns } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku, pin: "Start" }), ColumnView.make({ property: name })] })
   * pipe(view, reorderColumns(view, [name, sku])) // => O.none()
   * ```
   */
  (base: TableView, order: ReadonlyArray<PropertyApiName>): (view: TableView) => O.Option<TableView>
  /**
   * Data-first: the view, the definition's view and the new order.
   *
   * **Example** (Swap two columns)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { reorderColumns } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * O.map(reorderColumns(view, view, [name, sku]), (moved) => moved.columns[0].property) // => O.some(name)
   * ```
   */
  (view: TableView, base: TableView, order: ReadonlyArray<PropertyApiName>): O.Option<TableView>
} = dual(3, (view: TableView, base: TableView, order: ReadonlyArray<PropertyApiName>): O.Option<TableView> => {
  const slots = A.filterMap(
    A.map(view.columns, (column, index) => [column, index] as const),
    ([column, index]) => (A.contains(order, column.property) ? Result.succeed(index) : Result.failVoid)
  )
  if (slots.length !== order.length || A.dedupe(order).length !== order.length) return O.none()
  // The listed columns in their new order: a permutation of the slots, so the nth slot takes the nth of them.
  const ordered = A.filterMap(order, (name) =>
    Result.fromOption(
      A.findFirst(view.columns, (found) => found.property === name),
      () => undefined
    )
  )
  const placed = A.map(view.columns, (column, index) =>
    O.match(
      A.findFirstIndex(slots, (slot) => slot === index),
      { onNone: () => column, onSome: (n) => A.getUnsafe(ordered, n) }
    )
  )
  const moved = A.some(placed, (column, index) => column.property !== A.getUnsafe(view.columns, index).property)
  const keepsGroups = A.every(placed, (column, index) => column.pin === A.getUnsafe(view.columns, index).pin)
  const keepsHeld = A.every(
    placed,
    (column, index) =>
      !heldByDefinition(base, column.property) || column.property === A.getUnsafe(view.columns, index).property
  )
  return !moved ? O.some(view) : keepsGroups && keepsHeld ? O.some(withColumns(view, placed)) : O.none()
})

/**
 * The run a column moves within in the View list: where it is held, or `Held` for a column the definition holds, which
 * does not move. {@link reorderColumns} refuses a move out of it, so the list offers none.
 *
 * @category getters
 */
export const runOf: {
  /**
   * Data-last: the definition's view and the column first, for a pipe from the view.
   *
   * **Example** (A column the person held moves among the held)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { runOf } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const base = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * const view = TableView.make({ columns: [ColumnView.make({ property: name, pin: "Start" }), ColumnView.make({ property: sku })] })
   * pipe(view, runOf(base, name)) // => "Start"
   * ```
   */
  (base: TableView, property: PropertyApiName): (view: TableView) => ColumnRun
  /**
   * Data-first: the view, the definition's view and the column.
   *
   * **Example** (A column the definition holds does not move)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { runOf } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const view = TableView.make({
   *   columns: [ColumnView.make({ property: sku, pin: "Start" }), ColumnView.make({ property: PropertyApiName.make("name") })]
   * })
   * runOf(view, view, sku) // => "Held"
   * ```
   */
  (view: TableView, base: TableView, property: PropertyApiName): ColumnRun
} = dual(3, (view: TableView, base: TableView, property: PropertyApiName): ColumnRun =>
  heldByDefinition(base, property)
    ? "Held"
    : A.findFirst(view.columns, (column) => column.property === property).pipe(
        O.match({ onNone: (): ColumnRun => "None", onSome: (column): ColumnRun => column.pin })
      )
)

// A column as the View list holds it: its id and the run it moves within.
interface ListedColumn {
  readonly id: string
  readonly run: ColumnRun
}

/**
 * One step of a column in the View list's order, by key: the listed ids with the column swapped with its neighbour
 * above (-1) or below (1). None at the list's ends and where the neighbour is of another run, so a step never leaves
 * the column's run and never moves a held one.
 *
 * @category getters
 */
export const stepInList: {
  /**
   * Data-last: the column's id and the step first, for a check asked of the list.
   *
   * **Example** (A step never crosses into the held run)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { stepInList } from "@inventory/data-table/TableView.rules"
   *
   * stepInList("name", -1)([
   *   { id: "sku", run: "Held" },
   *   { id: "name", run: "None" }
   * ]) // => O.none()
   * ```
   */
  (id: string, by: -1 | 1): (listed: ReadonlyArray<ListedColumn>) => O.Option<ReadonlyArray<string>>
  /**
   * Data-first: the listed columns, the column's id and the step.
   *
   * **Example** (Step a column down past its neighbour)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { stepInList } from "@inventory/data-table/TableView.rules"
   *
   * stepInList(
   *   [
   *     { id: "sku", run: "Held" },
   *     { id: "name", run: "None" },
   *     { id: "note", run: "None" }
   *   ],
   *   "name",
   *   1
   * ) // => O.some(["sku", "note", "name"])
   * ```
   */
  (listed: ReadonlyArray<ListedColumn>, id: string, by: -1 | 1): O.Option<ReadonlyArray<string>>
} = dual(3, (listed: ReadonlyArray<ListedColumn>, id: string, by: -1 | 1): O.Option<ReadonlyArray<string>> =>
  O.flatMap(
    A.findFirstIndex(listed, (column) => column.id === id),
    (at) =>
      O.flatMap(O.all([A.get(listed, at), A.get(listed, at + by)]), ([column, neighbour]) =>
        ColumnRun.is.Held(column.run) || column.run !== neighbour.run
          ? O.none()
          : O.some(
              A.map(listed, (entry, index) => (index === at ? neighbour.id : index === at + by ? column.id : entry.id))
            )
      )
  )
)

// The width a column is drawn at in the rules below: its own, else the least a flexible column gets, with the view's
// icon room.
const setWidth: {
  (column: ColumnView): (view: TableView) => number
  (view: TableView, column: ColumnView): number
} = dual(2, (view: TableView, column: ColumnView): number =>
  O.match(column.width, {
    onNone: () => leastFlexible + iconRoom(view),
    onSome: (width) => width + iconRoom(view)
  })
)

const heldTotal = (view: TableView): number =>
  A.reduce(
    A.filter(shownColumns(view), (column) => !ColumnPin.is.None(column.pin)),
    0,
    (sum, column) => sum + setWidth(view, column)
  )

const widestFree = (view: TableView): number =>
  A.reduce(
    A.filter(shownColumns(view), (column) => ColumnPin.is.None(column.pin)),
    0,
    (widest, column) => Num.max(widest, setWidth(view, column))
  )

/**
 * Whether every value can still be scrolled clear of the held columns in `room` pixels (the frame's width less what
 * the table cannot use): the held columns at both edges and the widest column that is not held fit in it together.
 *
 * **Details**
 *
 * Decided (Pin to start is offered while the pins and the widest column fit): checked when a column is pinned and when
 * a column is sized, and, for a frame narrower than the one the view was made in, by {@link heldInRoom} as the frame is
 * drawn. A value is taken to be no wider than its column.
 *
 * @category predicates
 */
export const leavesRoom: {
  /**
   * Data-last: the room first, for a check asked of each view.
   *
   * **Example** (A view that holds no column)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { leavesRoom } from "@inventory/data-table/TableView.rules"
   *
   * const view = TableView.make({ columns: [ColumnView.make({ property: PropertyApiName.make("sku") })] })
   * pipe(view, leavesRoom(100)) // => true
   * ```
   */
  (room: number): (view: TableView) => boolean
  /**
   * Data-first: the view and the room.
   *
   * **Example** (Nothing held leaves room even in none)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { leavesRoom } from "@inventory/data-table/TableView.rules"
   *
   * const view = TableView.make({ columns: [ColumnView.make({ property: PropertyApiName.make("sku") })] })
   * leavesRoom(view, 0) // => true
   * ```
   */
  (view: TableView, room: number): boolean
} = dual(
  2,
  (view: TableView, room: number): boolean =>
    A.every(view.columns, (column) => ColumnPin.is.None(column.pin)) || heldTotal(view) + widestFree(view) <= room
)

/**
 * The view as a frame of `room` pixels draws it: its held columns let go one at a time until {@link leavesRoom} holds,
 * first the ones a person held at the start, from the last one back, then the ones the definition holds, the last
 * drawn first (one held at the end before those at the start); and the ones let go, in the order they were let go. The
 * view itself (and so the address) keeps them held; only the drawing scrolls them with the rest, and the screen says
 * which. With every column let go nothing is held, so the view drawn always leaves room.
 *
 * **Details**
 *
 * Decided (pins a narrower screen cannot hold scroll with the rest; a column the definition pins scrolls too where a
 * screen cannot hold it): a view held where it was made can open in a narrower frame (a shared link, a phone turned, a
 * window made smaller), and a column can be sized wider than a narrower frame holds, where its held columns would cover
 * every other one. No value is ever covered and nothing the person chose is changed or dropped: the pins the frame
 * cannot keep are drawn as not held, stay in the view and the link, are said by name, and hold again once the frame is
 * wide enough. A column the definition holds still offers no Pin, Unpin or Move while it is drawn as not held: the view
 * has not changed, only its drawing.
 *
 * @category getters
 */
export const heldInRoom: {
  /**
   * Data-last: the definition's view and the room first, for a pipe from the view.
   *
   * **Example** (A wide frame lets nothing go)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { heldInRoom } from "@inventory/data-table/TableView.rules"
   *
   * const view = TableView.make({
   *   columns: [
   *     ColumnView.make({ property: PropertyApiName.make("sku"), width: O.some(200), pin: "Start" }),
   *     ColumnView.make({ property: PropertyApiName.make("note"), width: O.some(400) })
   *   ]
   * })
   * pipe(view, heldInRoom(view, 2000)).released.length // => 0
   * ```
   */
  (
    base: TableView,
    room: number
  ): (view: TableView) => {
    readonly view: TableView
    readonly released: ReadonlyArray<PropertyApiName>
  }
  /**
   * Data-first: the view, the definition's view and the room.
   *
   * **Example** (The person's pin goes before the definition's)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { heldInRoom } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const note = PropertyApiName.make("note")
   * const base = TableView.make({
   *   columns: [
   *     ColumnView.make({ property: sku, width: O.some(200), pin: "Start" }),
   *     ColumnView.make({ property: name, width: O.some(300) }),
   *     ColumnView.make({ property: note, width: O.some(400) })
   *   ]
   * })
   * const view = TableView.make({
   *   columns: [
   *     ColumnView.make({ property: sku, width: O.some(200), pin: "Start" }),
   *     ColumnView.make({ property: name, width: O.some(300), pin: "Start" }),
   *     ColumnView.make({ property: note, width: O.some(400) })
   *   ]
   * })
   * heldInRoom(view, base, 600).released // => [name]
   * ```
   */
  (
    view: TableView,
    base: TableView,
    room: number
  ): {
    readonly view: TableView
    readonly released: ReadonlyArray<PropertyApiName>
  }
} = dual(3, (view: TableView, base: TableView, room: number) => {
  const releases = Iterable.unfold(view, (drawn) => {
    if (leavesRoom(drawn, room)) return O.none()
    const last = O.orElse(
      A.findLast(
        drawn.columns,
        (column) => !column.hidden && ColumnPin.is.Start(column.pin) && !heldByDefinition(base, column.property)
      ),
      () => A.findLast(drawn.columns, (column) => !column.hidden && !ColumnPin.is.None(column.pin))
    )
    return O.map(last, ({ property }) => {
      const next = withColumns(
        drawn,
        A.map(drawn.columns, (column) =>
          column.property === property ? ColumnView.make(Struct.assign(column, { pin: "None" } as const)) : column
        )
      )
      return [{ view: next, property }, next] as const
    })
  })
  const drawn = Iterable.reduce(releases, { view, released: Chunk.empty<PropertyApiName>() }, (state, next) => ({
    view: next.view,
    released: Chunk.append(state.released, next.property)
  }))
  return { view: drawn.view, released: A.fromIterable(drawn.released) }
})

/**
 * A heading's "Pin to start": the column is held at the start, after the columns held there already. None when the
 * definition holds it, it is held already, it is hidden, or holding it would leave no room ({@link leavesRoom}). A
 * person never holds a column at the end: the end is the definition's place for a row's actions.
 *
 * @category combinators
 */
export const pinColumn: {
  /**
   * Data-last: the definition's view, the column and the room first, for a pipe from the view.
   *
   * **Example** (A column held already is not pinned again)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { pinColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const base = TableView.make({ columns: [ColumnView.make({ property: sku })] })
   * const held = TableView.make({ columns: [ColumnView.make({ property: sku, pin: "Start" })] })
   * pipe(held, pinColumn(base, sku, 10000)) // => O.none()
   * ```
   */
  (base: TableView, property: PropertyApiName, room: number): (view: TableView) => O.Option<TableView>
  /**
   * Data-first: the view, the definition's view, the column and the room.
   *
   * **Example** (Pin a column with room to spare)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { pinColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * O.isSome(pinColumn(view, view, name, 10000)) // => true
   * ```
   */
  (view: TableView, base: TableView, property: PropertyApiName, room: number): O.Option<TableView>
} = dual(4, (view: TableView, base: TableView, property: PropertyApiName, room: number): O.Option<TableView> =>
  A.findFirst(view.columns, (column) => column.property === property).pipe(
    O.filter((column) => !column.hidden && ColumnPin.is.None(column.pin) && !heldByDefinition(base, property)),
    O.flatMap((column) => {
      const others = A.filter(view.columns, (other) => other.property !== property)
      const starts = A.filter(others, (other) => ColumnPin.is.Start(other.pin))
      const rest = A.filter(others, (other) => !ColumnPin.is.Start(other.pin))
      const pinned = withColumns(
        view,
        A.appendAll(A.append(starts, ColumnView.make(Struct.assign(column, { pin: "Start" } as const))), rest)
      )
      return leavesRoom(pinned, room) ? O.some(pinned) : O.none()
    })
  )
)

/**
 * A heading's "Unpin": a column a person held at the start is held nowhere again, back in its place among the columns
 * held nowhere as the definition orders them (before the first of them the definition puts after it), so pinning and
 * unpinning with nothing else changed gives the view back. None for a column the definition holds or one not held.
 *
 * **Details**
 *
 * Decided (an unpinned column returns to its defined place).
 *
 * @category combinators
 */
export const unpinColumn: {
  /**
   * Data-last: the definition's view and the column first, for a pipe from the view.
   *
   * **Example** (A column held nowhere has nothing to unpin)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { unpinColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku })] })
   * pipe(view, unpinColumn(view, sku)) // => O.none()
   * ```
   */
  (base: TableView, property: PropertyApiName): (view: TableView) => O.Option<TableView>
  /**
   * Data-first: the view, the definition's view and the column.
   *
   * **Example** (A column the person pinned goes back to its place)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { unpinColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const base = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * const pinned = TableView.make({
   *   columns: [ColumnView.make({ property: sku, pin: "Start" }), ColumnView.make({ property: name })]
   * })
   * O.map(unpinColumn(pinned, base, sku), (view) => A.map(view.columns, (column) => column.pin)) // => O.some(["None", "None"])
   * ```
   */
  (view: TableView, base: TableView, property: PropertyApiName): O.Option<TableView>
} = dual(3, (view: TableView, base: TableView, property: PropertyApiName): O.Option<TableView> =>
  A.findFirst(view.columns, (column) => column.property === property).pipe(
    O.filter((column) => ColumnPin.is.Start(column.pin) && !heldByDefinition(base, property)),
    O.map((column) => {
      // A place in the definition's order, a column it does not name after every one it does.
      const after = Order.isGreaterThan(placeLast)
      const own = indexOf(base, property)
      const others = A.filter(view.columns, (other) => other.property !== property)
      // Before the first column held nowhere that the definition puts after it, else before the first held at the end,
      // else last.
      const before = A.findFirstIndex(
        others,
        (other) => ColumnPin.is.None(other.pin) && after(indexOf(base, other.property), own)
      ).pipe(O.orElse(() => A.findFirstIndex(others, (other) => ColumnPin.is.End(other.pin))))
      const unpinned = ColumnView.make(Struct.assign(column, { pin: "None" } as const))
      return before.pipe(
        O.flatMap((at) => A.insertAt(others, at, unpinned)),
        O.match({
          onNone: () => withColumns(view, A.append(others, unpinned)),
          onSome: (columns) => withColumns(view, columns)
        })
      )
    })
  )
)

/**
 * The least and the most a column may be sized to in `room` pixels: 48 to 800 (`ColumnWidth`), and, while a
 * column is held, no wider than keeps every value clear of the held columns ({@link leavesRoom}), never below 48. The
 * range is of the column's own width; the view's {@link iconRoom} is drawn beside it.
 *
 * @category getters
 */
export const widthRange: {
  /**
   * Data-last: the column and the room first, for a pipe from the view.
   *
   * **Example** (A held column leaves the others less)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { widthRange } from "@inventory/data-table/TableView.rules"
   *
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({
   *   columns: [
   *     ColumnView.make({ property: PropertyApiName.make("sku"), width: O.some(100), pin: "Start" }),
   *     ColumnView.make({ property: name, width: O.some(200) })
   *   ]
   * })
   * pipe(view, widthRange(name, 500)) // => [48, 400]
   * ```
   */
  (property: PropertyApiName, room: number): (view: TableView) => readonly [number, number]
  /**
   * Data-first: the view, the column and the room.
   *
   * **Example** (With nothing held the range is the whole of it)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { widthRange } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: PropertyApiName.make("name") })] })
   * widthRange(view, sku, 500) // => [48, 800]
   * ```
   */
  (view: TableView, property: PropertyApiName, room: number): readonly [number, number]
} = dual(3, (view: TableView, property: PropertyApiName, room: number): readonly [number, number] => {
  const without = withColumns(
    view,
    A.map(view.columns, (column) =>
      column.property === property ? ColumnView.make(Struct.assign(column, { width: O.some(widthLeast) })) : column
    )
  )
  const held = A.some(view.columns, (column) => !ColumnPin.is.None(column.pin))
  const column = A.findFirst(view.columns, (found) => found.property === property)
  const pinned = O.exists(column, (found) => !ColumnPin.is.None(found.pin))
  // The room the column may take: what the others need beside it, held or not, taken off the frame; the column's own
  // width is that room less its icon room, which is drawn beside it.
  const added = iconRoom(view)
  const others = pinned ? heldTotal(without) - (widthLeast + added) + widestFree(without) : heldTotal(without)
  const most = held
    ? Num.clamp(Math.floor(room - others) - added, { minimum: widthLeast, maximum: widthMost })
    : widthMost
  return [widthLeast, most] as const
})

/**
 * A width held to a range and made whole.
 *
 * @category combinators
 */
export const clampWidth: {
  /**
   * Data-last: the range first, for a pipe from a dragged width.
   *
   * **Example** (Make a dragged width whole)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { clampWidth } from "@inventory/data-table/TableView.rules"
   *
   * pipe(120.6, clampWidth([48, 800])) // => 121
   * ```
   */
  (range: readonly [number, number]): (pixels: number) => number
  /**
   * Data-first: the width and the range.
   *
   * **Example** (A width below the least)
   *
   * ```ts
   * import { clampWidth } from "@inventory/data-table/TableView.rules"
   *
   * clampWidth(30, [48, 800]) // => 48
   * ```
   */
  (pixels: number, range: readonly [number, number]): number
} = dual(2, (pixels: number, [least, most]: readonly [number, number]): number =>
  Num.clamp(Math.round(pixels), { minimum: least, maximum: Num.max(least, most) })
)

/**
 * A resize handle's drag or arrow key: the column takes `pixels`, held to {@link widthRange}. A column that had no
 * width (it took the room the others leave) has one from here on.
 *
 * @category combinators
 */
export const resizeColumn: {
  /**
   * Data-last: the column, the width and the room first, for a pipe from the view.
   *
   * **Example** (Size a column)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { resizeColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * A.map(pipe(view, resizeColumn(name, 200, 1200)).columns, (column) => column.width) // => [O.none(), O.some(200)]
   * ```
   */
  (property: PropertyApiName, pixels: number, room: number): (view: TableView) => TableView
  /**
   * Data-first: the view, the column, the width and the room.
   *
   * **Example** (A width past the most is held to 800)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { resizeColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * A.map(resizeColumn(view, name, 900, 2000).columns, (column) => column.width) // => [O.none(), O.some(800)]
   * ```
   */
  (view: TableView, property: PropertyApiName, pixels: number, room: number): TableView
} = dual(4, (view: TableView, property: PropertyApiName, pixels: number, room: number): TableView =>
  changeColumn(view, property, (column) =>
    ColumnView.make(Struct.assign(column, { width: O.some(clampWidth(pixels, widthRange(view, property, room))) }))
  )
)

/**
 * A resize handle's drag or arrow key in a frame whose room may have let pins go: clamps the column's width against
 * {@link widthRange} of the drawn view (`heldInRoom(view, base, room).view`) while keeping the view's stored pins.
 *
 * @category combinators
 */
export const resizeInRoom: {
  /**
   * Data-last: the view the table opened with, the column, the width and the room first, for a pipe from the view.
   *
   * **Example** (Size a let-go column without clamping to the pinned range)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { resizeInRoom } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({
   *   columns: [
   *     ColumnView.make({ property: sku, width: O.some(800), pin: "Start" }),
   *     ColumnView.make({ property: name, width: O.some(200) })
   *   ]
   * })
   * A.map(pipe(view, resizeInRoom(view, sku, 792, 900)).columns, (column) => column.width) // => [O.some(792), O.some(200)]
   * ```
   */
  (base: TableView, property: PropertyApiName, pixels: number, room: number): (view: TableView) => TableView
  /**
   * Data-first: the view, the view the table opened with, the column, the width and the room.
   *
   * **Example** (Keep the stored pin while resizing a let-go column)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { resizeInRoom } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({
   *   columns: [
   *     ColumnView.make({ property: sku, width: O.some(800), pin: "Start" }),
   *     ColumnView.make({ property: name, width: O.some(200) })
   *   ]
   * })
   * A.map(resizeInRoom(view, view, sku, 792, 900).columns, (column) => column.pin) // => ["Start", "None"]
   * ```
   */
  (view: TableView, base: TableView, property: PropertyApiName, pixels: number, room: number): TableView
} = dual(5, (view: TableView, base: TableView, property: PropertyApiName, pixels: number, room: number): TableView => {
  const drawn = heldInRoom(view, base, room).view
  return changeColumn(view, property, (column) =>
    ColumnView.make(Struct.assign(column, { width: O.some(clampWidth(pixels, widthRange(drawn, property, room))) }))
  )
})

/**
 * A resize handle's reset (a double click, or Enter): the column's width as the table opened with it (none for a
 * column that takes the room the others leave).
 *
 * @category combinators
 */
export const resetWidth: {
  /**
   * Data-last: the view the table opened with and the column first, for a pipe from the view.
   *
   * **Example** (Reset a sized column)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { resetWidth, resizeColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * const sized = resizeColumn(view, name, 200, 1200)
   * A.map(pipe(sized, resetWidth(view, name)).columns, (column) => column.width) // => [O.none(), O.none()]
   * ```
   */
  (base: TableView, property: PropertyApiName): (view: TableView) => TableView
  /**
   * Data-first: the view, the view the table opened with and the column.
   *
   * **Example** (Another column's width is kept)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { resetWidth, resizeColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * const sized = resizeColumn(view, name, 200, 1200)
   * A.map(resetWidth(sized, view, sku).columns, (column) => column.width) // => [O.none(), O.some(200)]
   * ```
   */
  (view: TableView, base: TableView, property: PropertyApiName): TableView
} = dual(3, (view: TableView, base: TableView, property: PropertyApiName): TableView =>
  changeColumn(view, property, (column) =>
    ColumnView.make(
      Struct.assign(column, {
        width: O.flatMap(
          A.findFirst(base.columns, (found) => found.property === property),
          (found) => found.width
        )
      })
    )
  )
)

// One column's place, width and pin, compared by value: what "Reset columns" puts back.
const layoutOf = (column: ColumnView): string =>
  O.match(column.width, {
    onNone: () => `${column.property}|${column.pin}|0`,
    onSome: (width) => `${column.property}|${column.pin}|${width}`
  })

/**
 * Whether the view's columns are laid out apart from the definition's: a column moved, pinned or unpinned, or sized,
 * against the view the table opened with. Which columns are shown, their formats and calculations, the coverage line,
 * the type icons and the grouping are not the layout. While it holds, View offers "Reset columns" (decided: View offers Reset columns
 * after a change); at rest it does not, and the View list is as it was.
 *
 * @category predicates
 */
export const laidOutApart: {
  /**
   * Data-last: the view the table opened with first, for a check asked of each view.
   *
   * **Example** (A sized column lays the view out apart)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { laidOutApart, resizeColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * const apart = laidOutApart(view)
   * apart(resizeColumn(view, name, 200, 1200)) // => true
   * ```
   */
  (base: TableView): (view: TableView) => boolean
  /**
   * Data-first: the view and the view the table opened with.
   *
   * **Example** (Hiding a column is not the layout)
   *
   * ```ts
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { hideColumn, laidOutApart } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * laidOutApart(hideColumn(view, name), view) // => false
   * ```
   */
  (view: TableView, base: TableView): boolean
} = dual(
  2,
  (view: TableView, base: TableView): boolean =>
    !A.makeEquivalence(Str.Equivalence)(A.map(view.columns, layoutOf), A.map(base.columns, layoutOf))
)

/**
 * "Reset columns": the definition's order, widths and pins, each column keeping whether it is shown, its format and
 * its calculation; the coverage line, the type icons and the grouping stay. A column the view holds that the definition does not
 * (none today) keeps its place after them.
 *
 * @category combinators
 */
export const resetColumns: {
  /**
   * Data-last: the view the table opened with first, for a pipe from the view.
   *
   * **Example** (Reset the order and the widths)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { moveColumn, resetColumns, resizeColumn } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * const moved = O.getOrElse(moveColumn(resizeColumn(view, name, 200, 1200), view, name, "Left"), () => view)
   * A.map(pipe(moved, resetColumns(view)).columns, (column) => column.property) // => [sku, name]
   * ```
   */
  (base: TableView): (view: TableView) => TableView
  /**
   * Data-first: the view and the view the table opened with.
   *
   * **Example** (A hidden column stays hidden)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { hideColumn, resetColumns } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * A.map(resetColumns(hideColumn(view, name), view).columns, (column) => column.hidden) // => [false, true]
   * ```
   */
  (view: TableView, base: TableView): TableView
} = dual(2, (view: TableView, base: TableView): TableView =>
  TableView.make(
    Struct.assign(view, {
      columns: A.appendAll(
        A.map(base.columns, (defined) =>
          O.match(
            A.findFirst(view.columns, (column) => column.property === defined.property),
            {
              onNone: () => defined,
              onSome: (column) => ColumnView.make(Struct.assign(column, { pin: defined.pin, width: defined.width }))
            }
          )
        ),
        A.filter(view.columns, (column) => !A.some(base.columns, (defined) => defined.property === column.property))
      )
    })
  )
)

/**
 * What a drag works from: the set widths of the shown columns drawn before the dragged one (`before`), its own set
 * width (`own`) and the set widths of the shown columns after it (`after`), and the frame's inner width (`frame`).
 *
 * @category models
 */
export interface DragFrame {
  readonly before: number
  readonly own: number
  readonly after: number
  readonly frame: number
}

/**
 * Where a column's trailing edge is drawn, from the table's start edge, when it is set to `own` pixels: a table
 * narrower than its frame is spread to fill it, each column in proportion to its set width (the browser's fixed
 * layout), else drawn at the set widths.
 *
 * @category getters
 */
export const drawnEdge = (frame: DragFrame): number => {
  const total = frame.before + frame.own + frame.after
  return total >= frame.frame ? frame.before + frame.own : ((frame.before + frame.own) * frame.frame) / total
}

/**
 * The width a column must be set to so that its trailing edge is drawn at `edge` pixels from the table's start: the
 * pointer's place during a drag. Where the table is spread to fill its frame, every column before it widens or
 * narrows with it, so the set width is worked back through {@link drawnEdge}; held to `range`, and of the whole widths
 * either side of it, the one whose drawn edge is nearer the pointer.
 *
 * @category getters
 */
export const widthForEdge: {
  /**
   * Data-last: the frame and the range first, for a pipe from the pointer's place.
   *
   * **Example** (A width under the least is held to it)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { widthForEdge } from "@inventory/data-table/TableView.rules"
   *
   * pipe(120, widthForEdge({ before: 100, after: 300, frame: 400 }, [48, 800])) // => 48
   * ```
   */
  (frame: Omit<DragFrame, "own">, range: readonly [number, number]): (edge: number) => number
  /**
   * Data-first: the pointer's place, the frame and the range.
   *
   * **Example** (A table wider than its frame is drawn at its set widths)
   *
   * ```ts
   * import { widthForEdge } from "@inventory/data-table/TableView.rules"
   *
   * widthForEdge(250, { before: 100, after: 300, frame: 400 }, [48, 800]) // => 150
   * ```
   */
  (edge: number, frame: Omit<DragFrame, "own">, range: readonly [number, number]): number
} = dual(3, (edge: number, frame: Omit<DragFrame, "own">, range: readonly [number, number]): number => {
  const plain = edge - frame.before
  const others = frame.before + frame.after
  // Drawn at the set widths once the row fills the frame; else spread, and the edge solves
  // edge = (before + own) * frame / (others + own) for own.
  const own =
    others + plain >= frame.frame || edge >= frame.frame
      ? plain
      : (edge * frame.after - frame.before * (frame.frame - edge)) / (frame.frame - edge)
  // The drawn edge does not move in step with the width where the table is spread, so rounding the solved width can
  // pick the farther of the two whole widths either side of it: each is drawn, and the nearer edge wins (the wider on
  // a tie). The drawn edge grows with the width, so no other whole width in range is nearer.
  const missBy = (width: number) => Math.abs(drawnEdge({ ...frame, own: width }) - edge)
  const narrower = clampWidth(Math.floor(own), range)
  const wider = clampWidth(Math.ceil(own), range)
  return missBy(narrower) < missBy(wider) ? narrower : wider
})

// A place in the view's order, an item the view does not name after every one it does.
const placeLast = Order.make<O.Option<number>>((self, that) =>
  O.match(self, {
    onNone: () => (O.isNone(that) ? 0 : 1),
    onSome: (place) => O.match(that, { onNone: () => -1, onSome: (other) => Num.Order(place, other) })
  })
)

/**
 * Things named by a column, in the view's order of their columns: the View list's entries and the field pickers of the
 * Sort, Filter and Group menus, so each reads the columns as the table draws them. A thing whose column the view does
 * not hold comes after, in its own order. With nothing moved it is the definition's order.
 *
 * @category combinators
 */
export const inViewOrder: {
  /**
   * Data-last: the view and how each thing names its column first, for a pipe from the things.
   *
   * **Example** (Order a menu's fields as the table draws them)
   *
   * ```ts
   * import { identity, pipe } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { inViewOrder } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * pipe(["name", "sku"], inViewOrder(view, identity)) // => ["sku", "name"]
   * ```
   */
  <A>(view: TableView, nameOf: (item: A) => string): (items: ReadonlyArray<A>) => ReadonlyArray<A>
  /**
   * Data-first: the things, the view and how each thing names its column.
   *
   * **Example** (A thing with no column comes last)
   *
   * ```ts
   * import { identity } from "effect/Function"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnView, TableView } from "@beep/table-schema/TableView"
   * import { inViewOrder } from "@inventory/data-table/TableView.rules"
   *
   * const sku = PropertyApiName.make("sku")
   * const name = PropertyApiName.make("name")
   * const view = TableView.make({ columns: [ColumnView.make({ property: sku }), ColumnView.make({ property: name })] })
   * inViewOrder(["cost", "name", "sku"], view, identity) // => ["sku", "name", "cost"]
   * ```
   */
  <A>(items: ReadonlyArray<A>, view: TableView, nameOf: (item: A) => string): ReadonlyArray<A>
} = dual(3, <A>(items: ReadonlyArray<A>, view: TableView, nameOf: (item: A) => string): ReadonlyArray<A> =>
  A.map(
    A.sort(
      A.map(items, (item, index) => [item, index] as const),
      Order.combine(
        Order.mapInput(placeLast, ([item]: readonly [A, number]) =>
          A.findFirstIndex(view.columns, (column) => column.property === nameOf(item))
        ),
        Order.mapInput(Num.Order, ([, index]: readonly [A, number]) => index)
      )
    ),
    ([item]) => item
  )
)
