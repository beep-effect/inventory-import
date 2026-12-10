/**
 * A person's gestures on a view, in any order: moving, pinning, unpinning, hiding, showing and sizing columns never
 * lose or repeat a column, keep the columns grouped by where they are held, leave a column the definition holds where
 * it was, and keep every width whole and from 48 to 800 pixels; the address reads back every view they reach. "Reset
 * columns" after any of them gives the definition's layout with the columns shown as they were. The View list's "Type
 * icons" is one of the gestures: written only while on, read back, and kept by a reset.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { TableView } from "@beep/table-schema/TableView"
import { ColumnPin, ColumnView } from "@beep/table-schema/TableView"

import { readView, writeView } from "@inventory/data-table/TableAddress.rules"
import { widthLeast, widthMost } from "@inventory/data-table/TableView.data"
import {
  groupByPin,
  heldByDefinition,
  heldInRoom,
  hideColumn,
  initialView,
  laidOutApart,
  leavesRoom,
  moveColumn,
  pinColumn,
  reorderColumns,
  resetColumns,
  resetWidth,
  resizeColumn,
  shownColumns,
  switchTypeIcons,
  toggleColumn,
  unpinColumn,
  widthForEdge
} from "@inventory/data-table/TableView.rules"

import { itemsAround, itemsLayout } from "../../DataTable.data.tsx"
import { everyTypeAround, everyTypeLayout } from "../../EveryType.data.tsx"
import { $I } from "../../internal/identity.ts"

class Gesture extends S.Opaque<Gesture, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.Literals(["Left", "Right", "Pin", "Unpin", "Hide", "Toggle", "Resize", "Reset", "Reorder", "Icons"]),
    column: S.Int.check(S.isBetween({ minimum: 0, maximum: 14 })),
    pixels: S.Int.check(S.isBetween({ minimum: -100, maximum: 1200 })),
    room: S.Int.check(S.isBetween({ minimum: 300, maximum: 2600 }))
  }).pipe($I.annotate("Gesture", { description: "A generated change to a table view" }))
) {}

const Gestures = S.Array(Gesture).check(S.isMaxLength(14))

const names = (view: TableView) => A.map(view.columns, (column) => column.property)

// One gesture on a view, as the screen runs it: a gesture its column cannot take leaves the view as it was.
const apply =
  (base: TableView) =>
  (view: TableView, gesture: Gesture): TableView => {
    const column = O.getOrThrow(A.get(view.columns, gesture.column % view.columns.length)).property
    const kept = (next: O.Option<TableView>) =>
      next.pipe(
        O.orElse(() => O.some(view)),
        O.getOrThrow
      )
    return Match.value(gesture.kind).pipe(
      Match.when("Left", () => kept(moveColumn(view, base, column, "Left"))),
      Match.when("Right", () => kept(moveColumn(view, base, column, "Right"))),
      Match.when("Pin", () => kept(pinColumn(view, base, column, gesture.room))),
      Match.when("Unpin", () => kept(unpinColumn(view, base, column))),
      Match.when("Hide", () => hideColumn(view, column)),
      Match.when("Toggle", () => toggleColumn(view, column)),
      Match.when("Resize", () => resizeColumn(view, column, gesture.pixels, gesture.room)),
      Match.when("Reset", () => resetWidth(view, base, column)),
      Match.when("Icons", () => switchTypeIcons(view)),
      Match.when("Reorder", () => {
        const listed = names(view)
        const from = gesture.column % listed.length
        const to = Math.abs(gesture.pixels) % listed.length
        const order = O.getOrThrow(A.insertAt(A.remove(listed, from), to, O.getOrThrow(A.get(listed, from))))
        return kept(reorderColumns(view, base, order))
      }),
      Match.exhaustive
    )
  }

const bases = {
  items: itemsLayout.pipe(Result.getOrThrow, initialView(Number.POSITIVE_INFINITY, itemsAround)),
  everyType: everyTypeLayout.pipe(Result.getOrThrow, initialView(1440, everyTypeAround))
} as const

describe.each(R.toEntries(bases))("gestures on the %s view", (_table, base) => {
  it.prop(
    "never lose or repeat a column, keep them grouped, and keep the definition's held column in place",
    [Gestures],
    ([gestures]) => {
      const view = A.reduce(gestures, base, apply(base))
      expect(A.sort(names(view), (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0))).toEqual(
        A.sort(names(base), (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0))
      )
      expect(groupByPin(view)).toEqual(view)
      A.forEach(base.columns, (column, index) => {
        if (heldByDefinition(base, column.property)) {
          expect(O.getOrThrow(A.get(view.columns, index)).property).toBe(column.property)
          expect(O.getOrThrow(A.get(view.columns, index)).pin).toBe(column.pin)
        }
      })
      A.forEach(view.columns, (column) =>
        O.map(column.width, (width) => {
          expect(Number.isInteger(width) && width >= 48 && width <= 800).toBe(true)
        })
      )
    },
    { arbitrary: { runs: 80 } }
  )

  it.prop(
    "Move left then Move right gives the shown order back wherever both can act",
    [Gestures, S.Int.check(S.isBetween({ minimum: 0, maximum: 14 }))],
    ([gestures, at]) => {
      const view = A.reduce(gestures, base, apply(base))
      const column = O.getOrThrow(A.get(view.columns, at % view.columns.length)).property
      O.map(moveColumn(view, base, column, "Left"), (left) =>
        O.map(moveColumn(left, base, column, "Right"), (back) => {
          expect(shownColumns(back)).toEqual(shownColumns(view))
        })
      )
    },
    { arbitrary: { runs: 60 } }
  )

  it.prop(
    "Pin to start then Unpin changes only the column's place, and pinning it again gives the same view",
    [Gestures, S.Int.check(S.isBetween({ minimum: 0, maximum: 14 }))],
    ([gestures, at]) => {
      const view = A.reduce(gestures, base, apply(base))
      const column = O.getOrThrow(A.get(view.columns, at % view.columns.length)).property
      const without = (some: TableView) => A.filter(some.columns, (other) => other.property !== column)
      const own = (some: TableView) => A.findFirst(some.columns, (other) => other.property === column)
      O.map(pinColumn(view, base, column, Number.POSITIVE_INFINITY), (pinned) => {
        const back = O.getOrThrow(unpinColumn(pinned, base, column))
        expect(without(back)).toEqual(without(view))
        expect(own(back)).toEqual(own(view))
        expect(pinColumn(back, base, column, Number.POSITIVE_INFINITY)).toEqual(O.some(pinned))
      })
    },
    { arbitrary: { runs: 60 } }
  )

  it.prop(
    "reset to the definition's order, widths and pins, keeping which columns are shown, and write no layout key",
    [Gestures],
    ([gestures]) => {
      const view = A.reduce(gestures, base, apply(base))
      const reset = resetColumns(view, base)
      const shown: {
        (property: string): (some: TableView) => O.Option<boolean>
        (some: TableView, property: string): O.Option<boolean>
      } = dual(2, (some: TableView, property: string) =>
        O.map(
          A.findFirst(some.columns, (column) => column.property === property),
          (column) => column.hidden
        )
      )
      expect(A.map(reset.columns, (column) => [column.property, column.pin, column.width])).toEqual(
        A.map(base.columns, (column) => [column.property, column.pin, column.width])
      )
      A.forEach(base.columns, (column) => expect(shown(reset, column.property)).toEqual(shown(view, column.property)))
      expect([reset.groupBy, reset.closed, reset.coverage, reset.typeIcons]).toEqual([
        view.groupBy,
        view.closed,
        view.coverage,
        view.typeIcons
      ])
      expect(laidOutApart(reset, base)).toBe(false)
      expect(resetColumns(reset, base)).toEqual(reset)
      // Offered exactly while the order, a width or a pin differs from the definition's.
      const same =
        view.columns.length === base.columns.length &&
        A.every(view.columns, (column, index) => {
          const defined = O.getOrThrow(A.get(base.columns, index))
          return (
            column.property === defined.property && column.pin === defined.pin && Eq.equals(column.width, defined.width)
          )
        })
      expect(laidOutApart(view, base)).toBe(!same)
      const keys = A.map(writeView(reset, { prefix: "", base }), ([key]) => key)
      A.forEach(["order", "width", "pin"], (key) => expect(keys).not.toContain(key))
    },
    { arbitrary: { runs: 80 } }
  )

  it.prop(
    "drawn in any room, leave room or hold nothing, and let go exactly the held columns drawn as not held, a person's first",
    [Gestures, S.Int.check(S.isBetween({ minimum: 0, maximum: 2600 }))],
    ([gestures, room]) => {
      const view = A.reduce(gestures, base, apply(base))
      const drawn = heldInRoom(view, base, room)
      const held = (column: TableView["columns"][number]) => !ColumnPin.is.None(column.pin)
      expect(leavesRoom(drawn.view, room) || !A.some(shownColumns(drawn.view), held)).toBe(true)
      // Released: exactly the columns the view holds that are drawn as not held, each once.
      const letGo = A.filterMap(view.columns, (column, index) =>
        held(column) && !A.get(drawn.view.columns, index).pipe(O.getOrThrow, held)
          ? Result.succeed(column.property)
          : Result.failVoid
      )
      expect(A.dedupe(drawn.released)).toEqual(drawn.released)
      expect(A.sort(drawn.released, Str.Order)).toEqual(A.sort(letGo, Str.Order))
      // The view drawn differs from the one given only in those pins.
      expect(drawn.view.columns.length).toBe(view.columns.length)
      A.forEach(view.columns, (column, index) => {
        const shown = O.getOrThrow(A.get(drawn.view.columns, index))
        expect(shown).toEqual(
          A.contains(drawn.released, column.property)
            ? ColumnView.make(Struct.assign(column, { pin: "None" } as const))
            : column
        )
      })
      expect(Struct.assign(drawn.view, { columns: [] })).toEqual(Struct.assign(view, { columns: [] }))
      // A person's pins go before the definition's.
      const firstDefined = A.findFirstIndex(drawn.released, (property) => heldByDefinition(base, property))
      O.map(firstDefined, (at) =>
        A.forEach(A.drop(drawn.released, at), (property) => expect(heldByDefinition(base, property)).toBe(true))
      )
    },
    { arbitrary: { runs: 80 } }
  )

  it.prop(
    "reach views the address reads back as they were, and the opened view writes no key",
    [Gestures],
    ([gestures]) => {
      const view = A.reduce(gestures, base, apply(base))
      const options = { prefix: "", base }
      expect(writeView(base, options)).toEqual([])
      expect(readView(writeView(view, options), options)).toEqual({ value: view, refused: [] })
      // The type icons write their key only while on, and the key reads back as on.
      expect(A.some(writeView(view, options), ([key, value]) => key === "icons" && value === "on")).toBe(view.typeIcons)
    },
    { arbitrary: { runs: 80 } }
  )
})

// A table as the screen draws one: the set widths of the columns before the dragged one, after it, and the display
// columns the screen draws beside the view's (Every type's Blanks), in a frame of some width; and where the pointer is.
class DragRow extends S.Opaque<DragRow, { readonly brand: unique symbol }>()(
  S.Struct({
    before: S.Array(S.Int.check(S.isBetween({ minimum: 48, maximum: 800 }))).check(S.isMaxLength(8)),
    after: S.Array(S.Int.check(S.isBetween({ minimum: 48, maximum: 800 }))).check(S.isMaxLength(12)),
    display: S.Array(S.Int.check(S.isBetween({ minimum: 48, maximum: 200 }))).check(S.isMaxLength(2)),
    frame: S.Int.check(S.isBetween({ minimum: 300, maximum: 2600 })),
    pointer: S.Int.check(S.isBetween({ minimum: 0, maximum: 3200 }))
  }).pipe($I.annotate("DragRow", { description: "Generated widths and pointer coordinates for a column drag" }))
) {}

// The browser's fixed table layout at the table's full width, written apart from the rules: each column is drawn at
// its set width, and a table whose set widths add up to less than its frame is spread to fill it, each column widened
// in proportion to its set width. Returns each column's drawn trailing edge from the table's start. The browser
// measure (an edge within 0.2 px of the pointer at 30, 60 and -20 px) is the proof that Chrome draws it so.
const drawnEdges: {
  (frame: number): (widths: ReadonlyArray<number>) => ReadonlyArray<number>
  (widths: ReadonlyArray<number>, frame: number): ReadonlyArray<number>
} = dual(2, (widths: ReadonlyArray<number>, frame: number): ReadonlyArray<number> => {
  const total = Num.sumAll(widths)
  const scale = total < frame ? frame / total : 1
  return A.map(widths, (_, index) => A.reduce(A.take(widths, index + 1), 0, (sum, width) => sum + width * scale))
})

/** Whether a width is whole and within the range a column may be set to. */
const isWholeInRange = (width: number): boolean => Number.isInteger(width) && width >= widthLeast && width <= widthMost

/** The least of the misses, or no bound at all when there are none. */
const nearestOf = (misses: ReadonlyArray<number>): number =>
  A.isReadonlyArrayNonEmpty(misses) ? A.min(misses, Num.Order) : Infinity

/** Whether a width is held at neither end and its table is spread by at most twice, so it lands within a pixel. */
const isFreeAndSpreadLittle = (input: {
  readonly own: number
  readonly total: number
  readonly frame: number
}): boolean => input.own > widthLeast && input.own < widthMost && input.total * 2 >= input.frame

// What a drag must set for a row: a whole width in range whose edge is drawn nearest the pointer among the widths
// in range. The layout draws a column's edge further along as its width grows, so the nearest is the one no
// neighbour in range beats; at an end of the range that also holds when the nearest whole width is the end itself,
// not only when the pointer is past it.
const dragSets = (row: DragRow) => {
  const sum = (widths: ReadonlyArray<number>) => Num.sumAll(widths)
  const own = widthForEdge(
    row.pointer,
    { before: sum(row.before), after: sum(row.after) + sum(row.display), frame: row.frame },
    [widthLeast, widthMost]
  )
  expect(isWholeInRange(own)).toBe(true)
  // The dragged column's edge as the layout draws the table with that width.
  const edgeAt = (width: number) =>
    O.getOrThrow(
      A.get(
        drawnEdges(A.appendAll(A.append(row.before, width), A.appendAll(row.after, row.display)), row.frame),
        row.before.length
      )
    )
  const missBy = (width: number) => Math.abs(edgeAt(width) - row.pointer)
  const neighbours = A.filter([own - 1, own + 1], (width) =>
    Num.between(width, { minimum: widthLeast, maximum: widthMost })
  )
  // A width is whole, so a table spread k times draws its edge in steps of k px: the width is the whole one nearest
  // the pointer, and within a pixel wherever the table is spread by at most twice and the width is not held.
  const misses = A.map(neighbours, missBy)
  expect(missBy(own)).toBeLessThanOrEqual(nearestOf(misses) + 0.01)
  const total = sum(row.before) + own + sum(row.after) + sum(row.display)
  if (isFreeAndSpreadLittle({ own, total, frame: row.frame })) expect(missBy(own)).toBeLessThanOrEqual(1)
  // Held at the least, the pointer is before the edge the next width draws; held at the most, past the one before.
  if (own === widthLeast) expect(row.pointer).toBeLessThanOrEqual(edgeAt(widthLeast + 1))
  if (own === widthMost) expect(row.pointer).toBeGreaterThanOrEqual(edgeAt(widthMost - 1))
}

describe("a drag on a heading's edge", () => {
  it.prop(
    "sets the whole width the browser's layout draws nearest the pointer, or the nearest end of the range",
    [DragRow],
    ([row]) => dragSets(DragRow.make(row)),
    { arbitrary: { runs: 600 } }
  )

  // A case the property once failed on: the solved width, 48.26, is whole at the least, and the pointer (285) is past
  // the least's edge (283.66) by more than a pixel; 48 is still the nearest, as 49 draws at 288.88.
  it("sets the least where the least is the nearest whole width, though the pointer is past its edge", () => {
    dragSets(DragRow.make({ before: [], after: [169], display: [73, 130], frame: 2482, pointer: 285 }))
  })

  // A case the property once failed on: the solved width, 48.50, rounds to the least, whose edge (1255.5) misses the
  // pointer (1262) by 6.5 px, while 49 draws at 1268.44 and misses by 6.44: the edge does not move in step with the
  // width, so the nearer of the two whole widths either side is chosen by its drawn edge, not by rounding.
  it("sets the width either side of the solved one whose drawn edge is the nearer, not the rounded one", () => {
    dragSets(DragRow.make({ before: [], after: [48], display: [], frame: 2511, pointer: 1262 }))
    expect(widthForEdge(1262, { before: 0, after: 48, frame: 2511 }, [widthLeast, widthMost])).toBe(49)
  })
})
