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
  groupByPin,
  heldByDefinition,
  hideColumn,
  initialView,
  moveColumn,
  pinColumn,
  resetWidth,
  resizeColumn,
  toggleColumn,
  unpinColumn
} from "./TableView.rules.ts"
import type { TableView } from "./TableView.ts"

const Gesture = S.Struct({
  kind: S.Literals(["Left", "Right", "Pin", "Unpin", "Hide", "Toggle", "Resize", "Reset"]),
  column: S.Int.check(S.isBetween({ minimum: 0, maximum: 14 })),
  pixels: S.Int.check(S.isBetween({ minimum: -100, maximum: 1200 })),
  room: S.Int.check(S.isBetween({ minimum: 300, maximum: 2600 }))
})
type Gesture = typeof Gesture.Type

const Gestures = S.Array(Gesture).check(S.isMaxLength(14))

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
  }
}

const bases = {
  items: initialView(itemsLayout, Number.POSITIVE_INFINITY, itemsAround),
  everyType: initialView(everyTypeLayout, 1440, everyTypeAround)
} as const

const names = (view: TableView) => A.map(view.columns, (column) => column.property)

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
