/**
 * The grid's keys over any table: whatever the lines (groups open or closed, rows, none) and the columns, every cell a
 * key moves to exists, the tab stop always names a cell that exists, a step and its opposite come back, the page keys
 * never leave the body, and a cell scrolled into view lies inside the room that shows rows.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { gridIntent, groupLine, itemLine, lineKey, revealDelta, settle } from "@inventory/data-table/GridMove.rules"
import {
  GridAt,
  GridBox,
  GridCell,
  GridFocus,
  GridIntent,
  GridKey,
  GridLine,
  GridOutline
} from "@inventory/data-table/values/GridState.value"

describe("the grid's moves as schemas", () => {
  it.each([
    ["GridLine", GridLine],
    ["GridCell", GridCell],
    ["GridFocus", GridFocus],
    ["GridOutline", GridOutline],
    ["GridKey", GridKey],
    ["GridAt", GridAt],
    ["GridIntent", GridIntent],
    ["GridBox", GridBox]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 40 })
  })

  it.effect("encodes and decodes a focus and an intent back to themselves", () =>
    new TestSchema.Asserts(GridIntent).verifyRoundTripEffect({ runs: 40 })
  )
})

// A table as the keys see it: its body lines (a group's row, open or closed, or an item's row), its columns, a page.
class Shape extends S.Opaque<Shape, { readonly brand: unique symbol }>()(
  S.Struct({
    body: S.Array(S.Struct({ group: S.Boolean, open: S.Boolean })).check(S.isMaxLength(12)),
    columns: S.Int.check(S.isBetween({ minimum: 1, maximum: 6 })),
    page: S.Int.check(S.isBetween({ minimum: 1, maximum: 20 })),
    line: S.Int.check(S.isBetween({ minimum: 0, maximum: 40 })),
    column: S.Int.check(S.isBetween({ minimum: 0, maximum: 10 })),
    key: GridKey,
    control: S.Boolean,
    handle: S.Boolean
  })
) {}

declare namespace Shape {
  interface Encoded {
    readonly body: ReadonlyArray<{ readonly group: boolean; readonly open: boolean }>
    readonly columns: number
    readonly page: number
    readonly line: number
    readonly column: number
    readonly key: GridKey.Encoded
    readonly control: boolean
    readonly handle: boolean
  }
}

const outlineOf = (shape: Shape.Encoded): GridOutline =>
  GridOutline.make({
    lines: [
      GridLine.cases.Heading.make({}),
      ...A.map(shape.body, (line, index) =>
        line.group
          ? GridLine.cases.Group.make({ key: groupLine([String(index)]), open: line.open })
          : GridLine.cases.Item.make({ key: itemLine(String(index)) })
      ),
      GridLine.cases.Totals.make({})
    ],
    columns: A.map(A.range(0, shape.columns - 1), (index) => `c${index}`),
    page: shape.page
  })

const atOf: {
  (shape: Shape.Encoded): (outline: GridOutline) => GridAt
  (outline: GridOutline, shape: Shape.Encoded): GridAt
} = dual(2, (outline: GridOutline, shape: Shape.Encoded): GridAt => {
  const line = shape.line % outline.lines.length
  const column = shape.column % outline.columns.length
  return GridAt.make({
    focus: GridFocus.make({
      cell: { line: lineKey(A.getUnsafe(outline.lines, line)), column: A.getUnsafe(outline.columns, column) },
      line,
      column
    }),
    control: shape.control,
    handle: shape.handle
  })
})

const exists: {
  (cell: GridCell): (outline: GridOutline) => boolean
  (outline: GridOutline, cell: GridCell): boolean
} = dual(
  2,
  (outline: GridOutline, cell: GridCell): boolean =>
    A.some(outline.lines, (line) => lineKey(line) === cell.line) && A.contains(outline.columns, cell.column)
)

const lineIndex: {
  (key: string): (outline: GridOutline) => number
  (outline: GridOutline, key: string): number
} = dual(2, (outline: GridOutline, key: string): number =>
  O.getOrThrow(A.findFirstIndex(outline.lines, (line) => lineKey(line) === key))
)

const isBody = (line: GridLine) => GridLine.guards.Group(line) || GridLine.guards.Item(line)

describe("a key press over any grid", () => {
  it.prop(
    "always lands on a cell that exists, and the tab stop always names one",
    [Shape],
    ([shape]) => {
      const outline = outlineOf(shape)
      const at = atOf(outline, shape)
      const intent = gridIntent(outline, at, shape.key)
      if (GridIntent.guards.Focus(intent)) expect(exists(outline, intent.cell)).toBe(true)
      if (GridIntent.guards.Open(intent) || GridIntent.guards.Close(intent))
        expect(GridLine.guards.Group(A.getUnsafe(outline.lines, lineIndex(outline, intent.line)))).toBe(true)
      // The stop over a table that lost lines and columns since it was taken.
      const fewer: GridOutline = GridOutline.make({
        page: outline.page,
        lines: A.append(
          A.prepend(
            A.filter(A.dropRight(A.drop(outline.lines, 1), 1), (_, index) => index % 2 === 0),
            A.getUnsafe(outline.lines, 0)
          ),
          A.getUnsafe(outline.lines, outline.lines.length - 1)
        ),
        columns: A.of(A.getUnsafe(outline.columns, outline.columns.length - 1))
      })
      expect(exists(fewer, settle(fewer, O.some(at.focus)).cell)).toBe(true)
    },
    { arbitrary: { runs: 150 } }
  )

  it.prop(
    "Down then Up, and Right then Left, come back to the cell they left",
    [Shape],
    ([shape]) => {
      const outline = outlineOf(shape)
      const at = GridAt.make(Struct.assign(atOf(outline, shape), { handle: false }))
      const back: {
        (backward: "Up" | "Left"): (forward: "Down" | "Right") => void
        (forward: "Down" | "Right", backward: "Up" | "Left"): void
      } = dual(2, (forward: "Down" | "Right", backward: "Up" | "Left"): void => {
        const moved = gridIntent(outline, at, forward)
        if (!GridIntent.guards.Focus(moved)) return
        const there = GridAt.make({
          focus: settle(outline, O.some(GridFocus.make({ cell: moved.cell, line: 0, column: 0 }))),
          control: false,
          handle: false
        })
        const returned = gridIntent(outline, there, backward)
        // On a group's row Left closes the group; it is one stop and does not move.
        if (GridLine.guards.Group(A.getUnsafe(outline.lines, there.focus.line))) return
        expect(returned).toEqual(GridIntent.cases.Focus.make({ cell: at.focus.cell }))
      })
      back("Down", "Up")
      back("Right", "Left")
    },
    { arbitrary: { runs: 150 } }
  )

  it.prop(
    "Page Down and Page Up never leave the body's first and last lines; Ctrl+Home and Ctrl+End stay where they lead",
    [Shape],
    ([shape]) => {
      const outline = outlineOf(shape)
      const at = GridAt.make(Struct.assign(atOf(outline, shape), { handle: false }))
      const first = A.findFirstIndex(outline.lines, isBody)
      const last = A.findLastIndex(outline.lines, isBody)
      A.forEach(["PageUp", "PageDown"] as const, (key) => {
        const intent = gridIntent(outline, at, key)
        if (GridIntent.guards.Focus(intent)) {
          const to = lineIndex(outline, intent.cell.line)
          expect(Num.between(to, { minimum: O.getOrThrow(first), maximum: O.getOrThrow(last) })).toBe(true)
          expect(key === "PageDown" ? to > at.focus.line : to < at.focus.line).toBe(true)
        }
      })
      A.forEach(["GridHome", "GridEnd"] as const, (key) => {
        const intent = gridIntent(outline, at, key)
        if (GridIntent.guards.Focus(intent)) {
          const there = GridAt.make({
            focus: settle(outline, O.some(GridFocus.make({ cell: intent.cell, line: 0, column: 0 }))),
            control: false,
            handle: false
          })
          expect(gridIntent(outline, there, key)).toEqual(GridIntent.cases.Stay.make({}))
        }
      })
    },
    { arbitrary: { runs: 150 } }
  )
})

class Span extends S.Opaque<Span, { readonly brand: unique symbol }>()(
  S.Struct({
    start: S.Int.check(S.isBetween({ minimum: -2000, maximum: 4000 })),
    length: S.Int.check(S.isBetween({ minimum: 1, maximum: 400 }))
  })
) {}

/**
 * Checks one axis of a reveal: a held axis never moves; any other lands the cell inside the room that shows rows, and
 * moves nothing when the cell already shows there.
 */
const expectAxis = (axis: {
  readonly held: boolean
  readonly delta: number
  readonly cell: { readonly start: number; readonly end: number }
  readonly port: { readonly start: number; readonly end: number }
}): void => {
  const { held, delta, cell, port } = axis
  if (held) {
    expect(delta).toBe(0)
    return
  }
  expect(cell.start - delta >= port.start && cell.end - delta <= port.end).toBe(true)
  if (cell.start >= port.start && cell.end <= port.end) expect(delta).toBe(0)
}

describe("a cell scrolled into view", () => {
  it.prop(
    "lies inside the room that shows rows when it fits, moves nothing when it shows, and never moves a held axis",
    [Span, Span, Span, Span, S.Boolean, S.Boolean],
    ([cellX, cellY, portX, portY, heldX, heldY]) => {
      const cell = GridBox.make({
        left: cellX.start,
        right: cellX.start + cellX.length,
        top: cellY.start,
        bottom: cellY.start + cellY.length
      })
      const port = GridBox.make({
        left: portX.start,
        right: portX.start + portX.length + 400,
        top: portY.start,
        bottom: portY.start + portY.length + 400
      })
      const delta = revealDelta({ cell, port, held: { x: heldX, y: heldY } })
      expectAxis({
        held: heldX,
        delta: delta.x,
        cell: { start: cell.left, end: cell.right },
        port: { start: port.left, end: port.right }
      })
      expectAxis({
        held: heldY,
        delta: delta.y,
        cell: { start: cell.top, end: cell.bottom },
        port: { start: port.top, end: port.bottom }
      })
    },
    { arbitrary: { runs: 150 } }
  )
})
