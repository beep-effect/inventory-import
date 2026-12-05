/**
 * A person's gestures on a view, in any order: moving, pinning, unpinning, hiding, showing and sizing columns never
 * lose or repeat a column, keep the columns grouped by where they are held, leave a column the definition holds where
 * it was, and keep every width whole and from 48 to 800 pixels; the address reads back every view they reach. "Reset
 * columns" after any of them gives the definition's layout with the columns shown as they were. The View list's "Type
 * icons" is one of the gestures: written only while on, read back, and kept by a reset.
 */
import * as Num from "effect/Number";
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { itemsAround, itemsLayout } from "../DataTable.data.tsx"
import { everyTypeAround, everyTypeLayout } from "../EveryType.data.tsx"
import { readView, writeView } from "./TableAddress.rules.ts"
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
  switchTypeIcons,
  toggleColumn,
  unpinColumn,
  widthForEdge,
  widthLeast,
  widthMost
} from "./TableView.rules.ts"
import { ColumnPin, ColumnView } from "./TableView.ts"
import type { TableView } from "./TableView.ts"

const Gesture = S.Struct({
  kind: S.Literals(["Left", "Right", "Pin", "Unpin", "Hide", "Toggle", "Resize", "Reset", "Reorder", "Icons"]),
  column: S.Int.check(S.isBetween({ minimum: 0, maximum: 14 })),
  pixels: S.Int.check(S.isBetween({ minimum: -100, maximum: 1200 })),
  room: S.Int.check(S.isBetween({ minimum: 300, maximum: 2600 }))
})
type Gesture = typeof Gesture.Type

const Gestures = S.Array(Gesture).check(S.isMaxLength(14))

const names = (view: TableView) => A.map(view.columns, (column) => column.property)

// One gesture on a view, as the screen runs it: a gesture its column cannot take leaves the view as it was.
const apply = (base: TableView) => (view: TableView, gesture: Gesture): TableView => {
  const column = view.columns[gesture.column % view.columns.length]!.property
  const kept = (next: O.Option<TableView>) => O.getOrElse(next, () => view)
  switch (gesture.kind) {
    case "Left":
    case "Right":
      return kept(moveColumn(view, base, column, gesture.kind))
    case "Pin":
      return kept(pinColumn(view, base, column, gesture.room))
    case "Unpin":
      return kept(unpinColumn(view, base, column))
    case "Hide":
      return hideColumn(view, column)
    case "Toggle":
      return toggleColumn(view, column)
    case "Resize":
      return resizeColumn(view, column, gesture.pixels, gesture.room)
    case "Reset":
      return resetWidth(view, base, column)
    case "Icons":
      // The View list's "Type icons": not the layout, so it is kept by a reset and written as `icons=on`.
      return switchTypeIcons(view)
    case "Reorder": {
      // The View list's drag: the column taken to another column's place, the rest closing up behind it.
      const listed = names(view)
      const from = gesture.column % listed.length
      const to = Math.abs(gesture.pixels) % listed.length
      const order = O.getOrElse(A.insertAt(A.remove(listed, from), to, listed[from]!), () => listed)
      return kept(reorderColumns(view, base, order))
    }
  }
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
          expect(view.columns[index]!.property).toBe(column.property)
          expect(view.columns[index]!.pin).toBe(column.pin)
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
    "Move left then Move right gives the view back wherever both can act",
    [Gestures, S.Int.check(S.isBetween({ minimum: 0, maximum: 14 }))],
    ([gestures, at]) => {
      const view = A.reduce(gestures, base, apply(base))
      const column = view.columns[at % view.columns.length]!.property
      O.map(moveColumn(view, base, column, "Left"), (left) =>
        O.map(moveColumn(left, base, column, "Right"), (back) => {
          expect(back).toEqual(view)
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
      const column = view.columns[at % view.columns.length]!.property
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
      const shown = (some: TableView, property: string) =>
        O.map(A.findFirst(some.columns, (column) => column.property === property), (column) => column.hidden)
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
          const defined = base.columns[index]!
          return (
            column.property === defined.property &&
            column.pin === defined.pin &&
            O.getOrUndefined(column.width) === O.getOrUndefined(defined.width)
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
      expect(leavesRoom(drawn.view, room) || !A.some(drawn.view.columns, held)).toBe(true)
      // Released: exactly the columns the view holds that are drawn as not held, each once.
      const letGo = A.filterMap(view.columns, (column, index) =>
        held(column) && !held(drawn.view.columns[index]!) ? Result.succeed(column.property) : Result.failVoid
      )
      expect(A.dedupe(drawn.released)).toEqual(drawn.released)
      expect(A.sort(drawn.released, Str.Order)).toEqual(A.sort(letGo, Str.Order))
      // The view drawn differs from the one given only in those pins.
      expect(drawn.view.columns.length).toBe(view.columns.length)
      A.forEach(view.columns, (column, index) => {
        const shown = drawn.view.columns[index]!
        expect(shown).toEqual(
          A.contains(drawn.released, column.property) ? ColumnView.make(Struct.assign(column, { pin: "None" } as const)) : column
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
const Row = S.Struct({
  before: S.Array(S.Int.check(S.isBetween({ minimum: 48, maximum: 800 }))).check(S.isMaxLength(8)),
  after: S.Array(S.Int.check(S.isBetween({ minimum: 48, maximum: 800 }))).check(S.isMaxLength(12)),
  display: S.Array(S.Int.check(S.isBetween({ minimum: 48, maximum: 200 }))).check(S.isMaxLength(2)),
  frame: S.Int.check(S.isBetween({ minimum: 300, maximum: 2600 })),
  pointer: S.Int.check(S.isBetween({ minimum: 0, maximum: 3200 }))
})

// The browser's fixed table layout at the table's full width, written apart from the rules: each column is drawn at
// its set width, and a table whose set widths add up to less than its frame is spread to fill it, each column widened
// in proportion to its set width. Returns each column's drawn trailing edge from the table's start. The browser
// measure (an edge within 0.2 px of the pointer at 30, 60 and -20 px) is the proof that Chrome draws it so.
const drawnEdges = (widths: ReadonlyArray<number>, frame: number): ReadonlyArray<number> => {
  const total = Num.sumAll(widths)
  const scale = total < frame ? frame / total : 1
  return A.map(widths, (_, index) => A.reduce(A.take(widths, index + 1), 0, (sum, width) => sum + width * scale))
}

// What a drag must set for a row: a whole width in range whose edge is drawn nearest the pointer among the widths
// in range. The layout draws a column's edge further along as its width grows, so the nearest is the one no
// neighbour in range beats; at an end of the range that also holds when the nearest whole width is the end itself,
// not only when the pointer is past it.
const dragSets = (row: typeof Row.Type) => {
  const sum = (widths: ReadonlyArray<number>) => Num.sumAll(widths)
  const own = widthForEdge(
    row.pointer,
    { before: sum(row.before), after: sum(row.after) + sum(row.display), frame: row.frame },
    [widthLeast, widthMost]
  )
  expect(Number.isInteger(own) && own >= widthLeast && own <= widthMost).toBe(true)
  // The dragged column's edge as the layout draws the table with that width.
  const edgeAt = (width: number) =>
    drawnEdges(A.appendAll(A.append(row.before, width), A.appendAll(row.after, row.display)), row.frame)[
      row.before.length
    ]!
  const missBy = (width: number) => Math.abs(edgeAt(width) - row.pointer)
  const neighbours = A.filter([own - 1, own + 1], (width) => Num.between(width, { minimum: widthLeast, maximum: widthMost }))
  // A width is whole, so a table spread k times draws its edge in steps of k px: the width is the whole one nearest
  // the pointer, and within a pixel wherever the table is spread by at most twice and the width is not held.
  const misses = A.map(neighbours, missBy)
  const nearest = A.isReadonlyArrayNonEmpty(misses) ? A.min(misses, Num.Order) : Infinity
  expect(missBy(own)).toBeLessThanOrEqual(nearest + 0.01)
  const total = sum(row.before) + own + sum(row.after) + sum(row.display)
  if (own > widthLeast && own < widthMost && total * 2 >= row.frame) expect(missBy(own)).toBeLessThanOrEqual(1)
  // Held at the least, the pointer is before the edge the next width draws; held at the most, past the one before.
  if (own === widthLeast) expect(row.pointer).toBeLessThanOrEqual(edgeAt(widthLeast + 1))
  if (own === widthMost) expect(row.pointer).toBeGreaterThanOrEqual(edgeAt(widthMost - 1))
}

describe("a drag on a heading's edge", () => {
  it.prop(
    "sets the whole width the browser's layout draws nearest the pointer, or the nearest end of the range",
    [Row],
    ([row]) => dragSets(row),
    { arbitrary: { runs: 600 } }
  )

  // A case the property once failed on: the solved width, 48.26, is whole at the least, and the pointer (285) is past
  // the least's edge (283.66) by more than a pixel; 48 is still the nearest, as 49 draws at 288.88.
  it("sets the least where the least is the nearest whole width, though the pointer is past its edge", () => {
    dragSets({ before: [], after: [169], display: [73, 130], frame: 2482, pointer: 285 })
  })

  // A case the property once failed on: the solved width, 48.50, rounds to the least, whose edge (1255.5) misses the
  // pointer (1262) by 6.5 px, while 49 draws at 1268.44 and misses by 6.44: the edge does not move in step with the
  // width, so the nearer of the two whole widths either side is chosen by its drawn edge, not by rounding.
  it("sets the width either side of the solved one whose drawn edge is the nearer, not the rounded one", () => {
    dragSets({ before: [], after: [48], display: [], frame: 2511, pointer: 1262 })
    expect(widthForEdge(1262, { before: 0, after: 48, frame: 2511 }, [widthLeast, widthMost])).toBe(49)
  })
})
