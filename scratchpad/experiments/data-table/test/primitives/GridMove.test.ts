import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import {
  gridIntent,
  gridKeyOf,
  groupLine,
  headingLine,
  itemLine,
  pageLines,
  revealDelta,
  settle,
  totalsLine
} from "../../primitives/GridMove.rules.ts"
import type { GridKey } from "../../primitives/GridMove.ts"
import { GridAt, GridBox, GridCell, GridFocus, GridIntent, GridLine, GridOutline } from "../../primitives/GridMove.ts"

const columns = ["name", "sku", "unitCost"] as const

// The headings, two rows and the totals, as an ungrouped table draws them.
const plain: GridOutline = GridOutline.make({
  lines: [
    GridLine.cases.Heading.make({}),
    GridLine.cases.Item.make({ key: itemLine("a") }),
    GridLine.cases.Item.make({ key: itemLine("b") }),
    GridLine.cases.Totals.make({})
  ],
  columns: [...columns],
  page: 2
})

// Grouped: an open group with two rows, then a closed group.
const grouped: GridOutline = GridOutline.make({
  lines: [
    GridLine.cases.Heading.make({}),
    GridLine.cases.Group.make({ key: groupLine(["components"]), open: true }),
    GridLine.cases.Item.make({ key: itemLine("a") }),
    GridLine.cases.Item.make({ key: itemLine("b") }),
    GridLine.cases.Group.make({ key: groupLine(["supplies"]), open: false }),
    GridLine.cases.Totals.make({})
  ],
  columns: [...columns],
  page: 2
})

const at: {
  (
    line: string,
    column: string,
    more: { readonly control?: boolean; readonly handle?: boolean }
  ): (outline: GridOutline) => GridAt
  (
    outline: GridOutline,
    line: string,
    column: string,
    more: { readonly control?: boolean; readonly handle?: boolean }
  ): GridAt
} = dual(
  4,
  (
    outline: GridOutline,
    line: string,
    column: string,
    more: { readonly control?: boolean; readonly handle?: boolean }
  ) =>
    GridAt.make({
      focus: settle(outline, O.some(GridFocus.make({ cell: GridCell.make({ line, column }), line: 0, column: 0 }))),
      control: false,
      handle: false,
      ...more
    })
)

const focus: {
  (column: string): (line: string) => GridIntent.Focus
  (line: string, column: string): GridIntent.Focus
} = dual(2, (line: string, column: string) => GridIntent.cases.Focus.make({ cell: GridCell.make({ line, column }) }))
const stay = GridIntent.cases.Stay.make({})
const pass = GridIntent.cases.Pass.make({})

const press: {
  (from: GridAt, key: GridKey): (outline: GridOutline) => GridIntent
  (outline: GridOutline, from: GridAt, key: GridKey): GridIntent
} = dual(3, (outline: GridOutline, from: GridAt, key: GridKey) => gridIntent(outline, from, key))

describe("the keys the grid reads", () => {
  const event: {
    (mods: Partial<Record<"ctrlKey" | "metaKey" | "altKey" | "shiftKey", boolean>>): (key: string) => {
      readonly key: string
      readonly ctrlKey: boolean
      readonly metaKey: boolean
      readonly altKey: boolean
      readonly shiftKey: boolean
    }
    (
      key: string,
      mods: Partial<Record<"ctrlKey" | "metaKey" | "altKey" | "shiftKey", boolean>>
    ): {
      readonly key: string
      readonly ctrlKey: boolean
      readonly metaKey: boolean
      readonly altKey: boolean
      readonly shiftKey: boolean
    }
  } = dual(2, (key: string, mods: Partial<Record<"ctrlKey" | "metaKey" | "altKey" | "shiftKey", boolean>>) => ({
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...mods
  }))

  it("reads the arrows, Home, End, the page keys, Enter, Space and Escape, and Ctrl or Cmd with Home and End", () => {
    expect(
      pipe(
        [
          event("ArrowDown", {}),
          event(" ", {}),
          event("PageDown", {}),
          event("Home", { ctrlKey: true }),
          event("End", { metaKey: true })
        ],
        A.map(gridKeyOf)
      )
    ).toEqual([O.some("Down"), O.some("Space"), O.some("PageDown"), O.some("GridHome"), O.some("GridEnd")])
  })

  it("leaves the search's /, the menus' shortcuts, Tab, F2 and any modified arrow alone", () => {
    expect(
      pipe(
        [
          event("/", {}),
          event("s", { ctrlKey: true, shiftKey: true }),
          event("f", { ctrlKey: true, shiftKey: true }),
          event("Tab", {}),
          event("Tab", { shiftKey: true }),
          event("F2", {}),
          event("ArrowDown", { shiftKey: true }),
          event("ArrowLeft", { altKey: true }),
          event("ArrowDown", { ctrlKey: true }),
          event("Backspace", {})
        ],
        A.map(gridKeyOf)
      )
    ).toEqual(A.replicate(O.none(), 10))
  })
})

describe("a key press in the grid", () => {
  it("Up from the first row lands on its heading; Down from the heading on the first row", () => {
    expect(press(plain, at(plain, itemLine("a"), "sku", {}), "Up")).toEqual(focus(headingLine, "sku"))
    expect(press(plain, at(plain, headingLine, "sku", {}), "Down")).toEqual(focus(itemLine("a"), "sku"))
  })

  it("Down from the last row reaches the totals, and Down on the totals stays", () => {
    expect(press(plain, at(plain, itemLine("b"), "unitCost", {}), "Down")).toEqual(focus(totalsLine, "unitCost"))
    expect(press(plain, at(plain, totalsLine, "unitCost", {}), "Down")).toEqual(stay)
    expect(press(plain, at(plain, headingLine, "name", {}), "Up")).toEqual(stay)
  })

  it("Left and Right move a cell along the line and stay at its ends", () => {
    expect(press(plain, at(plain, itemLine("a"), "name", {}), "Right")).toEqual(focus(itemLine("a"), "sku"))
    expect(press(plain, at(plain, itemLine("a"), "unitCost", {}), "Right")).toEqual(stay)
    expect(press(plain, at(plain, itemLine("a"), "name", {}), "Left")).toEqual(stay)
  })

  it("Home and End reach the line's first and last cell; Ctrl+Home the heading's first, Ctrl+End the totals' last", () => {
    expect(press(plain, at(plain, itemLine("b"), "sku", {}), "Home")).toEqual(focus(itemLine("b"), "name"))
    expect(press(plain, at(plain, itemLine("b"), "sku", {}), "End")).toEqual(focus(itemLine("b"), "unitCost"))
    expect(press(plain, at(plain, itemLine("b"), "sku", {}), "GridHome")).toEqual(focus(headingLine, "name"))
    expect(press(plain, at(plain, itemLine("b"), "sku", {}), "GridEnd")).toEqual(focus(totalsLine, "unitCost"))
  })

  it("a group's row is one stop: Left closes an open one, Right opens a closed one, else they stay", () => {
    const open = at(grouped, groupLine(["components"]), "sku", {})
    const closed = at(grouped, groupLine(["supplies"]), "sku", {})
    expect(press(grouped, open, "Left")).toEqual(GridIntent.cases.Close.make({ line: groupLine(["components"]) }))
    expect(press(grouped, open, "Right")).toEqual(stay)
    expect(press(grouped, closed, "Right")).toEqual(GridIntent.cases.Open.make({ line: groupLine(["supplies"]) }))
    expect(press(grouped, closed, "Left")).toEqual(stay)
    expect([press(grouped, open, "Home"), press(grouped, open, "End")]).toEqual([stay, stay])
  })

  it("a group's row keeps the column it was entered from, so Down goes on in that column", () => {
    const entered = press(grouped, at(grouped, headingLine, "unitCost", {}), "Down")
    expect(entered).toEqual(focus(groupLine(["components"]), "unitCost"))
    expect(press(grouped, at(grouped, groupLine(["components"]), "unitCost", {}), "Down")).toEqual(
      focus(itemLine("a"), "unitCost")
    )
  })

  it("Page Down and Page Up move a screen of lines and never past the first or the last body line", () => {
    expect(press(grouped, at(grouped, headingLine, "name", {}), "PageDown")).toEqual(focus(itemLine("a"), "name"))
    expect(press(grouped, at(grouped, itemLine("a"), "name", {}), "PageDown")).toEqual(
      focus(groupLine(["supplies"]), "name")
    )
    expect(press(grouped, at(grouped, groupLine(["supplies"]), "name", {}), "PageDown")).toEqual(stay)
    expect(press(grouped, at(grouped, totalsLine, "name", {}), "PageDown")).toEqual(stay)
    expect(press(grouped, at(grouped, totalsLine, "name", {}), "PageUp")).toEqual(focus(itemLine("b"), "name"))
    expect(press(grouped, at(grouped, itemLine("a"), "name", {}), "PageUp")).toEqual(
      focus(groupLine(["components"]), "name")
    )
    expect(press(grouped, at(grouped, headingLine, "name", {}), "PageUp")).toEqual(stay)
  })

  it("Enter and Space are a control's own and stay on a cell without one; Escape passes", () => {
    expect(press(plain, at(plain, headingLine, "sku", { control: true }), "Enter")).toEqual(pass)
    expect(press(plain, at(plain, totalsLine, "sku", { control: true }), "Space")).toEqual(pass)
    expect(press(plain, at(plain, itemLine("a"), "sku", {}), "Enter")).toEqual(stay)
    expect(press(plain, at(plain, itemLine("a"), "sku", {}), "Space")).toEqual(stay)
    expect(press(plain, at(plain, itemLine("a"), "sku", {}), "Escape")).toEqual(pass)
  })

  it("on a resize handle, Left, Right, Enter and Escape are the handle's own and the other keys stay", () => {
    const handle = at(plain, headingLine, "sku", { handle: true })
    expect(A.map(["Left", "Right", "Enter", "Escape"] as const, (key) => press(plain, handle, key))).toEqual([
      pass,
      pass,
      pass,
      pass
    ])
    expect(
      A.map(["Up", "Down", "Home", "PageDown", "GridEnd", "Space"] as const, (key) => press(plain, handle, key))
    ).toEqual([stay, stay, stay, stay, stay, stay])
  })
})

describe("the cell that holds the tab stop", () => {
  const stopAt: {
    (column: string, lineAt: number, columnAt: number): (line: string) => O.Option<GridFocus>
    (line: string, column: string, lineAt: number, columnAt: number): O.Option<GridFocus>
  } = dual(4, (line: string, column: string, lineAt: number, columnAt: number) =>
    O.some(GridFocus.make({ cell: GridCell.make({ line, column }), line: lineAt, column: columnAt }))
  )

  it("is the heading's first cell before any cell held it", () => {
    expect(settle(plain, O.none()).cell).toEqual({ line: headingLine, column: "name" })
  })

  it("stays on its cell while the cell is drawn, wherever it now stands", () => {
    expect(settle(plain, stopAt(itemLine("b"), "sku", 5, 0))).toEqual(
      GridFocus.make({ cell: GridCell.make({ line: itemLine("b"), column: "sku" }), line: 2, column: 1 })
    )
  })

  it("moves to the column now at its place when its column went, on the same line", () => {
    const hidden: GridOutline = GridOutline.make(Struct.assign(plain, { columns: ["name", "unitCost"] } as const))
    expect(settle(hidden, stopAt(headingLine, "sku", 0, 1)).cell).toEqual({ line: headingLine, column: "unitCost" })
    expect(settle(hidden, stopAt(headingLine, "gone", 0, 7)).cell).toEqual({ line: headingLine, column: "unitCost" })
  })

  it("moves to the body line now at its place when its line went, and to the heading when no row is left", () => {
    expect(settle(plain, stopAt(itemLine("gone"), "sku", 2, 1)).cell).toEqual({ line: itemLine("b"), column: "sku" })
    expect(settle(plain, stopAt(itemLine("gone"), "sku", 9, 1)).cell).toEqual({ line: itemLine("b"), column: "sku" })
    const empty: GridOutline = GridOutline.make(
      Struct.assign(plain, {
        lines: [GridLine.cases.Heading.make({}), GridLine.cases.Totals.make({})]
      } as const)
    )
    expect(settle(empty, stopAt(itemLine("a"), "sku", 1, 1)).cell).toEqual({ line: headingLine, column: "sku" })
  })
})

describe("a screen of lines and a cell scrolled into view", () => {
  it("holds the room between the held heading and totals over a line's height, at least one", () => {
    expect([pageLines(702 - 36 - 36, 37), pageLines(10, 37), pageLines(400, 0)]).toEqual([17, 1, 1])
  })

  it("scrolls up for a cell under the held heading, down for one under the totals, and not at all for a held axis", () => {
    const port = GridBox.make({ top: 136, bottom: 800, left: 200, right: 1300 })
    expect(
      revealDelta({
        cell: GridBox.make({ top: 110, bottom: 147, left: 300, right: 400 }),
        port,
        held: { x: false, y: false }
      })
    ).toEqual({ x: 0, y: -26 })
    expect(
      revealDelta({
        cell: GridBox.make({ top: 790, bottom: 827, left: 300, right: 400 }),
        port,
        held: { x: false, y: false }
      })
    ).toEqual({ x: 0, y: 27 })
    expect(
      revealDelta({
        cell: GridBox.make({ top: 300, bottom: 337, left: 150, right: 254 }),
        port,
        held: { x: false, y: false }
      })
    ).toEqual({ x: -50, y: 0 })
    expect(
      revealDelta({
        cell: GridBox.make({ top: 110, bottom: 147, left: 0, right: 200 }),
        port,
        held: { x: true, y: true }
      })
    ).toEqual({
      x: 0,
      y: 0
    })
  })
})
