/**
 * A person's gestures on a view, in any order: moving, pinning, unpinning, hiding, showing and sizing columns never
 * lose or repeat a column, keep the columns grouped by where they are held, leave a column the definition holds where
 * it was, and keep every width whole and from 48 to 800 pixels; the address reads back every view they reach.
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { itemsAround, itemsLayout } from "../DataTable.data.tsx"
import { everyTypeAround, everyTypeLayout } from "../EveryType.data.tsx"
import { readView, writeView } from "./TableAddress.rules.ts"
import {
  drawnEdge,
  groupByPin,
  heldByDefinition,
  hideColumn,
  initialView,
  moveColumn,
  pinColumn,
  reorderColumns,
  resetWidth,
  resizeColumn,
  toggleColumn,
  unpinColumn,
  widthForEdge,
  widthLeast,
  widthMost
} from "./TableView.rules.ts"
import type { TableView } from "./TableView.ts"

const Gesture = S.Struct({
  kind: S.Literals(["Left", "Right", "Pin", "Unpin", "Hide", "Toggle", "Resize", "Reset", "Reorder"]),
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
  items: initialView(itemsLayout, Number.POSITIVE_INFINITY, itemsAround),
  everyType: initialView(everyTypeLayout, 1440, everyTypeAround)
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
    "reach views the address reads back as they were, and the opened view writes no key",
    [Gestures],
    ([gestures]) => {
      const view = A.reduce(gestures, base, apply(base))
      const options = { prefix: "", base }
      expect(writeView(base, options)).toEqual([])
      expect(readView(writeView(view, options), options)).toEqual({ value: view, refused: [] })
    },
    { arbitrary: { runs: 80 } }
  )
})

const Row = S.Struct({
  before: S.Int.check(S.isBetween({ minimum: 0, maximum: 2400 })),
  after: S.Int.check(S.isBetween({ minimum: 0, maximum: 2400 })),
  frame: S.Int.check(S.isBetween({ minimum: 600, maximum: 2600 })),
  reach: S.Int.check(S.isBetween({ minimum: 1, maximum: 900 }))
})

describe("a drag on a heading's edge", () => {
  it.prop(
    "sets the width that draws the edge within a pixel of the pointer, whatever the columns around it, unless held to 48 or 800",
    [Row],
    ([row]) => {
      // A table spread by more than half again is no table this screen draws: its columns are at least as wide as
      // the frame less the page's margins, or the cards are shown instead.
      if ((row.before + row.after + widthLeast) * 1.5 < row.frame) return
      const edge = drawnEdge({ before: row.before, after: row.after, frame: row.frame, own: 0 }) + row.reach
      const own = widthForEdge(edge, row, [widthLeast, widthMost])
      expect(Number.isInteger(own) && own >= widthLeast && own <= widthMost).toBe(true)
      if (own > widthLeast && own < widthMost) {
        expect(Math.abs(drawnEdge({ ...row, own }) - edge)).toBeLessThanOrEqual(1)
      }
    },
    { arbitrary: { runs: 400 } }
  )
})
