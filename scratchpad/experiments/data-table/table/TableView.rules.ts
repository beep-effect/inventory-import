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
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import type { FormatChoiceId } from "@beep/table-schema/FormatChoice"
import type { GroupPath } from "@beep/table-schema/Group"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import type { ColumnLayout } from "@beep/table-schema/TableView"
import { ColumnPin, ColumnRun } from "@beep/table-schema/TableView"
import { ColumnView, TableView } from "@beep/table-schema/TableView"
import type { Calculation } from "@beep/table-schema/Totals"

import { $I } from "../internal/identity.ts"

/**
 * The least a column with no width gets when the others take the room: a sentence still shows a few words (today's
 * held lists, `ListTable.data.ts`).
 *
 * @category constants
 */
export const leastFlexible = 160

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
  const all = A.reduce(layout, around, (sum, column) =>
    O.match(column.width, {
      onNone: () => sum + leastFlexible,
      onSome: (width) => sum + width
    })
  )
  const queue = A.sort(
    A.filter(layout, (column) => O.isSome(column.stepsAside)),
    Order.mapInput(O.makeOrder(Num.Order), (column: ColumnLayout) => column.stepsAside)
  )
  // Each column in the queue shows while what is still needed fits; one that does not steps aside and frees its width.
  const [, aside] = A.mapAccum(queue, all, (needed, column) =>
    needed > room
      ? [
          O.match(column.width, {
            onNone: () => needed - leastFlexible,
            onSome: (width) => needed - width
          }),
          O.some(column.property)
        ]
      : [needed, O.none<PropertyApiName>()]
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

// A change of one column's hidden mark, worked out from the column as it was.
type ColumnHiding = {
  (property: PropertyApiName): (view: TableView) => TableView
  (view: TableView, property: PropertyApiName): TableView
}

const hiding = (hidden: (column: ColumnView) => boolean): ColumnHiding =>
  dual(2, (view: TableView, property: PropertyApiName): TableView =>
    changeColumn(view, property, (column) => ColumnView.make(Struct.assign(column, { hidden: hidden(column) })))
  )

/**
 * Hides a column, as its heading's "Hide" does; a hidden one stays hidden.
 *
 * @category rules
 */
export const hideColumn: ColumnHiding = hiding(() => true)

/**
 * Chooses a column's format by its id, or Default (none), in its place, as the heading's Format submenu does.
 *
 * @category rules
 */
export const chooseFormat: {
  (property: PropertyApiName, format: O.Option<FormatChoiceId>): (view: TableView) => TableView
  (view: TableView, property: PropertyApiName, format: O.Option<FormatChoiceId>): TableView
} = dual(3, (view: TableView, property: PropertyApiName, format: O.Option<FormatChoiceId>): TableView =>
  changeColumn(view, property, (column) => ColumnView.make(Struct.assign(column, { format })))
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
  changeColumn(view, property, (column) => ColumnView.make(Struct.assign(column, { total })))
)

/**
 * Switches the coverage line under the headings on or off, as the View list's "Coverage" does.
 *
 * @category rules
 */
export const switchCoverage = (view: TableView): TableView =>
  TableView.make(Struct.assign(view, { coverage: !view.coverage }))

/**
 * Switches the headings' type icons on or off, as the View list's "Type icons" does (decision
 * type-icons-are-off-until-switched-on-from-view).
 *
 * @category rules
 */
export const switchTypeIcons = (view: TableView): TableView =>
  TableView.make(Struct.assign(view, { typeIcons: !view.typeIcons }))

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
  TableView.make(Struct.assign(view, { groupBy: A.dedupe(groupBy), closed: [] }))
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
 * @category rules
 */
export const toggleColumn: ColumnHiding = hiding((column) => !column.hidden)

/**
 * The columns shown, in display order.
 *
 * @category getters
 */
export const shownColumns = (view: TableView): ReadonlyArray<ColumnView> =>
  A.filter(view.columns, (column) => !column.hidden)

/**
 * The room a heading's type icon takes beside its label, in pixels: the icon (16) and the gap after it (6).
 *
 * @category constants
 */
export const typeIconRoom = 22

/**
 * What the view adds to every column it draws: {@link typeIconRoom} while the View list's "Type icons" is on, so a
 * label reads as whole beside its icon as it does without one (the rationale of decision
 * type-icons-are-off-until-switched-on-from-view: shown icons widen columns so their labels still read whole); nothing
 * at rest, so the table is drawn at its set widths.
 * A width the view holds is always the column's own, without it.
 *
 * @category rules
 */
export const iconRoom = (view: TableView): number => (view.typeIcons ? typeIconRoom : 0)

/**
 * Each shown column's width in pixels: its own, or, for a column with no width, the room the shown columns with a
 * width leave beside `around`, never less than {@link leastFlexible} (today's held list's flexible column); each with
 * the view's {@link iconRoom} added.
 *
 * @category rules
 */
export const shownWidths: {
  (room: number, around: number): (view: TableView) => ReadonlyArray<readonly [PropertyApiName, number]>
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
 * @category rules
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
 * PROVISIONAL (build 3's rule 2): a column the definition pins is part of the table's design, as the end's row actions
 * are, so a person neither unpins nor moves it. Assumes a definition pins only what must stay (Every type's String).
 * That a definition may hold a column at the end, though a link may not, is decided (a link cannot pin a column to the
 * end); that a person cannot unpin or move such a column is not.
 *
 * @category predicates
 */
export const heldByDefinition: {
  (property: PropertyApiName): (base: TableView) => boolean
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
 * Where a column goes in a gesture: towards the start of the row (`Left`, the menu's "Move left") or its end.
 *
 * @category models
 */
export const MoveSide = LiteralKit(["Left", "Right"]).pipe(
  $I.annotate("MoveSide", { description: "The side of a column where a move looks for its neighbor." })
)
export type MoveSide = typeof MoveSide.Type
export declare namespace MoveSide {
  export type Encoded = "Left" | "Right"
}

/**
 * The shown column a move would swap a column with: the nearest shown one on that side held where it is held (a
 * hidden one keeps its slot), none at its group's edge or when either is held by the definition.
 *
 * @category rules
 */
export const moveTarget: {
  (base: TableView, property: PropertyApiName, side: MoveSide): (view: TableView) => O.Option<number>
  (view: TableView, base: TableView, property: PropertyApiName, side: MoveSide): O.Option<number>
} = dual(4, (view: TableView, base: TableView, property: PropertyApiName, side: MoveSide): O.Option<number> =>
  O.flatMap(
    A.findFirstWithIndex(view.columns, (column) => column.property === property),
    ([column, at]) => {
      if (heldByDefinition(base, property)) return O.none()
      const sameGroup = A.filter(
        A.map(view.columns, (other, index) => [other, index] as const),
        ([other, index]) => other.pin === column.pin && !other.hidden && (side === "Left" ? index < at : index > at)
      )
      const nearest = side === "Left" ? A.last(sameGroup) : A.head(sameGroup)
      return nearest.pipe(
        O.filter(([candidate]) => !heldByDefinition(base, candidate.property)),
        O.map(([, index]) => index)
      )
    }
  )
)

/**
 * A heading's "Move left" or "Move right": the column swaps places with the nearest shown column on that side among
 * the columns held where it is held (start, none or end), never across that boundary; hidden columns keep their slots.
 * None where it cannot move (its heading then offers no entry).
 *
 * @category rules
 */
export const moveColumn: {
  (base: TableView, property: PropertyApiName, side: MoveSide): (view: TableView) => O.Option<TableView>
  (view: TableView, base: TableView, property: PropertyApiName, side: MoveSide): O.Option<TableView>
} = dual(4, (view: TableView, base: TableView, property: PropertyApiName, side: MoveSide): O.Option<TableView> =>
  O.flatMap(
    A.findFirstWithIndex(view.columns, (column) => column.property === property),
    ([moving, at]) =>
      O.flatMap(moveTarget(view, base, property, side), (other) =>
        O.map(A.get(view.columns, other), (neighbor) =>
          withColumns(
            view,
            A.map(view.columns, (column, index) => (index === at ? neighbor : index === other ? moving : column))
          )
        )
      )
  )
)

/**
 * The View list's reorder: `order` is the columns the list shows, in their new order (a permutation of them); the
 * columns it does not list (the ones always shown) keep their slots. None when it is not a permutation, when a column
 * would leave the columns held where it is held, or when a column the definition holds would move.
 *
 * @category rules
 */
export const reorderColumns: {
  (base: TableView, order: ReadonlyArray<PropertyApiName>): (view: TableView) => O.Option<TableView>
  (view: TableView, base: TableView, order: ReadonlyArray<PropertyApiName>): O.Option<TableView>
} = dual(3, (view: TableView, base: TableView, order: ReadonlyArray<PropertyApiName>): O.Option<TableView> => {
  const slots = A.filterMap(
    A.map(view.columns, (column, index) => [column, index] as const),
    ([column, index]) => (A.contains(order, column.property) ? Result.succeed(index) : Result.failVoid)
  )
  if (slots.length !== order.length || A.dedupe(order).length !== order.length) return O.none()
  const placed = A.getSomes(
    A.map(view.columns, (column, index) =>
      A.findFirstIndex(slots, (slot) => slot === index).pipe(
        O.flatMap((position) => A.findFirst(view.columns, (found) => found.property === order[position])),
        O.orElse(() => O.some(column))
      )
    )
  )
  const paired = A.zip(view.columns, placed)
  const moved = A.some(paired, ([before, after]) => before.property !== after.property)
  const keepsGroups = A.every(paired, ([before, after]) => before.pin === after.pin)
  const keepsHeld = A.every(
    paired,
    ([before, after]) => !heldByDefinition(base, after.property) || before.property === after.property
  )
  return !moved ? O.some(view) : keepsGroups && keepsHeld ? O.some(withColumns(view, placed)) : O.none()
})

/**
 * The run a column moves within in the View list: where it is held, or `Held` for a column the definition holds, which
 * does not move. {@link reorderColumns} refuses a move out of it, so the list offers none.
 *
 * @category rules
 */
export const runOf: {
  (base: TableView, property: PropertyApiName): (view: TableView) => ColumnRun
  (view: TableView, base: TableView, property: PropertyApiName): ColumnRun
} = dual(3, (view: TableView, base: TableView, property: PropertyApiName): ColumnRun =>
  heldByDefinition(base, property)
    ? "Held"
    : O.match(
        A.findFirst(view.columns, (column) => column.property === property),
        {
          onNone: (): ColumnRun => "None",
          onSome: (column) => column.pin
        }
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
 * @category rules
 */
export const stepInList: {
  (id: string, by: -1 | 1): (listed: ReadonlyArray<ListedColumn>) => O.Option<ReadonlyArray<string>>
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
 * Decided (Pin to start is offered while the pins and the widest column fit): checked when a column is pinned and when
 * a column is sized, and, for a frame narrower than the one the view was made in, by {@link heldInRoom} as the frame is
 * drawn. A value is taken to be no wider than its column.
 *
 * @category predicates
 */
export const leavesRoom: {
  (room: number): (view: TableView) => boolean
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
 * Decided (pins a narrower screen cannot hold scroll with the rest; a column the definition pins scrolls too where a
 * screen cannot hold it): a view held where it was made can open in a narrower frame (a shared link, a phone turned, a
 * window made smaller), and a column can be sized wider than a narrower frame holds, where its held columns would cover
 * every other one. No value is ever covered and nothing the person chose is changed or dropped: the pins the frame
 * cannot keep are drawn as not held, stay in the view and the link, are said by name, and hold again once the frame is
 * wide enough. A column the definition holds still offers no Pin, Unpin or Move while it is drawn as not held: the view
 * has not changed, only its drawing.
 *
 * @category rules
 */
export const heldInRoom: {
  (
    base: TableView,
    room: number
  ): (view: TableView) => {
    readonly view: TableView
    readonly released: ReadonlyArray<PropertyApiName>
  }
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
      A.findLast(drawn.columns, (column) => ColumnPin.is.Start(column.pin) && !heldByDefinition(base, column.property)),
      () => A.findLast(drawn.columns, (column) => !ColumnPin.is.None(column.pin))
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
 * @category rules
 */
export const pinColumn: {
  (base: TableView, property: PropertyApiName, room: number): (view: TableView) => O.Option<TableView>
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
 * Decided (an unpinned column returns to its defined place).
 *
 * @category rules
 */
export const unpinColumn: {
  (base: TableView, property: PropertyApiName): (view: TableView) => O.Option<TableView>
  (view: TableView, base: TableView, property: PropertyApiName): O.Option<TableView>
} = dual(3, (view: TableView, base: TableView, property: PropertyApiName): O.Option<TableView> =>
  A.findFirst(view.columns, (column) => column.property === property).pipe(
    O.filter((column) => ColumnPin.is.Start(column.pin) && !heldByDefinition(base, property)),
    O.map((column) => {
      const own = indexOf(base, property)
      const others = A.filter(view.columns, (other) => other.property !== property)
      const comesLater = (other: ColumnView): boolean =>
        ColumnPin.is.None(other.pin) &&
        O.exists(own, (position) =>
          O.match(indexOf(base, other.property), {
            onNone: () => true,
            onSome: (at) => at > position
          })
        )
      const before = O.orElse(A.findFirstIndex(others, comesLater), () =>
        A.findFirstIndex(others, (other) => ColumnPin.is.End(other.pin))
      )
      const unpinned = ColumnView.make(Struct.assign(column, { pin: "None" } as const))
      return before.pipe(
        O.flatMap((position) => A.insertAt(others, position, unpinned)),
        O.match({
          onNone: () => withColumns(view, A.append(others, unpinned)),
          onSome: (placed) => withColumns(view, placed)
        })
      )
    })
  )
)

/**
 * The least and the most a column may be sized to in `room` pixels: 48 to 800 ({@link ColumnWidth}), and, while a
 * column is held, no wider than keeps every value clear of the held columns ({@link leavesRoom}), never below 48. The
 * range is of the column's own width; the view's {@link iconRoom} is drawn beside it.
 *
 * @category rules
 */
export const widthRange: {
  (property: PropertyApiName, room: number): (view: TableView) => readonly [number, number]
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
 * The least width a person may give a column, in pixels.
 *
 * @category constants
 */
export const widthLeast = 48

/**
 * The most width a person may give a column, in pixels.
 *
 * @category constants
 */
export const widthMost = 800

/**
 * The step a resize handle's arrow keys size a column by, in pixels.
 *
 * Decided (F2 reaches a column's resize handle, and a key press is 8 px): 8 pixels a press.
 *
 * @category constants
 */
export const widthStep = 8

/**
 * A width held to a range and made whole.
 *
 * @category rules
 */
export const clampWidth: {
  (range: readonly [number, number]): (pixels: number) => number
  (pixels: number, range: readonly [number, number]): number
} = dual(2, (pixels: number, [least, most]: readonly [number, number]): number =>
  Num.clamp(Math.round(pixels), { minimum: least, maximum: Num.max(least, most) })
)

/**
 * A resize handle's drag or arrow key: the column takes `pixels`, held to {@link widthRange}. A column that had no
 * width (it took the room the others leave) has one from here on.
 *
 * @category rules
 */
export const resizeColumn: {
  (property: PropertyApiName, pixels: number, room: number): (view: TableView) => TableView
  (view: TableView, property: PropertyApiName, pixels: number, room: number): TableView
} = dual(4, (view: TableView, property: PropertyApiName, pixels: number, room: number): TableView =>
  changeColumn(view, property, (column) =>
    ColumnView.make(Struct.assign(column, { width: O.some(clampWidth(pixels, widthRange(view, property, room))) }))
  )
)

/**
 * A resize handle's reset (a double click, or Enter): the column's width as the table opened with it (none for a
 * column that takes the room the others leave).
 *
 * @category rules
 */
export const resetWidth: {
  (base: TableView, property: PropertyApiName): (view: TableView) => TableView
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
const layoutOf = (column: ColumnView) =>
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
  (base: TableView): (view: TableView) => boolean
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
 * @category rules
 */
export const resetColumns: {
  (base: TableView): (view: TableView) => TableView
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
 * @category rules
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
 * @category rules
 */
export const widthForEdge: {
  (frame: Omit<DragFrame, "own">, range: readonly [number, number]): (edge: number) => number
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

/**
 * Things named by a column, in the view's order of their columns: the View list's entries and the field pickers of the
 * Sort, Filter and Group menus, so each reads the columns as the table draws them. A thing whose column the view does
 * not hold comes after, in its own order. With nothing moved it is the definition's order.
 *
 * @category rules
 */
export const inViewOrder: {
  <A>(view: TableView, nameOf: (item: A) => string): (items: ReadonlyArray<A>) => ReadonlyArray<A>
  <A>(items: ReadonlyArray<A>, view: TableView, nameOf: (item: A) => string): ReadonlyArray<A>
} = dual(3, <A>(items: ReadonlyArray<A>, view: TableView, nameOf: (item: A) => string): ReadonlyArray<A> =>
  A.map(
    A.sort(
      A.map(items, (item, index) => [item, index] as const),
      Order.combine(
        Order.mapInput(Order.flip(O.makeOrder(Order.flip(Num.Order))), ([item]: readonly [A, number]) =>
          A.findFirstIndex(view.columns, (column) => column.property === nameOf(item))
        ),
        Order.mapInput(Num.Order, ([, index]: readonly [A, number]) => index)
      )
    ),
    ([item]) => item
  )
)
