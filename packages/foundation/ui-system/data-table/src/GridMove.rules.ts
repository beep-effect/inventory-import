/**
 * What a key does in the table's grid, pure: which keys the grid reads, where each moves the focused cell over the
 * headings, the groups, the rows and the totals, which cell holds the tab stop when the one that held it is no longer
 * drawn, how many lines a screen holds, and how far the region scrolls so a focused cell is never under a held heading,
 * a held column or the totals.
 *
 * **Details**
 *
 * The keys follow the ARIA grid pattern on the table's own semantics: one tab stop for the whole grid, the arrows move
 * a cell at a time, Home and End go to the row's first and last cell, Ctrl+Home and Ctrl+End to the grid's first and
 * last, Page Up and Page Down a screen of rows. A group's row is one stop: Left closes it and Right opens it. Enter and
 * Space are the focused control's own (a heading's or a total's menu opens, a group's button toggles). Every key the
 * grid reads is kept from the browser and the control while it moves nothing, so an arrow at an edge never scrolls the
 * region under a cell that stayed, nor opens the menu it is on.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { headingLine, totalsLine } from "./GridMove.data.ts"
import type { GridAt, GridBox, GridLine, GridOutline } from "./values/GridState.value.ts"
import { GridFocus, GridIntent, GridKey, GridLine as Line } from "./values/GridState.value.ts"

/**
 * An item's line key, from the row's key.
 *
 * @category converting
 */
export const itemLine = (rowKey: string): string => `item:${rowKey}`

const itemPrefix = "item:"

/**
 * The row's key of an item's line key; none for any other line.
 *
 * @category converting
 */
export const rowKeyOfLine = (line: string): O.Option<string> =>
  Str.startsWith(line, itemPrefix) && line.length > itemPrefix.length
    ? O.some(Str.slice(itemPrefix.length)(line))
    : O.none()

/**
 * A group's line key, from its path (each level's key, outermost first).
 *
 * @category converting
 */
export const groupLine = (path: ReadonlyArray<string>): string => `group:${A.join(path, "\u001f")}`

/**
 * A line's key.
 *
 * @category converting
 */
export const lineKey = (line: GridLine): string =>
  Line.match(line, {
    Heading: () => headingLine,
    Group: ({ key }) => key,
    Item: ({ key }) => key,
    Totals: () => totalsLine
  })

const isBody = (line: GridLine): boolean => Line.guards.Group(line) || Line.guards.Item(line)

// The keys read with no modifier, by the browser's name for them.
const plainKeys: Record<string, GridKey> = {
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  Home: "Home",
  End: "End",
  PageUp: "PageUp",
  PageDown: "PageDown",
  Enter: "Enter",
  " ": "Space",
  Escape: "Escape"
}

// The keys read with Ctrl (Cmd on a Mac), by the browser's name for them.
const commandKeys: Record<string, GridKey> = {
  Home: "GridHome",
  End: "GridEnd"
}

/**
 * The grid's key for a key press: the arrows, Home, End, Page Up, Page Down, Enter, Space and Escape with no modifier,
 * and Ctrl+Home and Ctrl+End (Cmd on a Mac); none for any other press, so "/" (the search), Ctrl+Shift+S and
 * Ctrl+Shift+F (the Sort and Filter menus), Tab, F2 (the resize handle's) and Backspace or Delete never reach the
 * grid.
 *
 * @category getters
 */
export const gridKeyOf = (event: {
  readonly key: string
  readonly ctrlKey: boolean
  readonly metaKey: boolean
  readonly altKey: boolean
  readonly shiftKey: boolean
}): O.Option<GridKey> =>
  event.altKey || event.shiftKey ? O.none() : R.get(event.ctrlKey || event.metaKey ? commandKeys : plainKeys, event.key)

const placeOf: {
  (line: number, column: number): (outline: GridOutline) => GridFocus
  (outline: GridOutline, line: number, column: number): GridFocus
} = dual(3, (outline: GridOutline, line: number, column: number): GridFocus =>
  GridFocus.make({
    cell: { line: lineKey(A.getUnsafe(outline.lines, line)), column: A.getUnsafe(outline.columns, column) },
    line,
    column
  })
)

/**
 * The cell that holds the tab stop in `outline`: the one that held it while its line and its column are drawn; when
 * its column went, the column now at its place (the nearest that is drawn) on the same line; when its line went (a
 * filter, a search or a closed group took it), the body line now at its place, the same column; the heading only when
 * no body line is left. With none yet, the heading's first cell.
 *
 * @category getters
 */
export const settle: {
  /**
   * Data-last: the stop held first, for a pipe from each new outline.
   *
   * **Example** (A grid that never held the stop starts at its first cell)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { settle } from "@inventory/data-table/GridMove.rules"
   * import { GridFocus, GridOutline } from "@inventory/data-table/values/GridState.value"
   *
   * const outline = GridOutline.make({ lines: [{ _tag: "Heading" }], columns: ["sku", "name"], page: 10 })
   * pipe(outline, settle(O.none())) // => GridFocus.make({ cell: { line: "heading", column: "sku" }, line: 0, column: 0 })
   * ```
   */
  (stop: O.Option<GridFocus>): (outline: GridOutline) => GridFocus
  /**
   * Data-first: the outline and the stop held.
   *
   * **Example** (A stop whose cell is still drawn stays)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { settle } from "@inventory/data-table/GridMove.rules"
   * import { GridFocus, GridOutline } from "@inventory/data-table/values/GridState.value"
   *
   * const outline = GridOutline.make({ lines: [{ _tag: "Heading" }], columns: ["sku", "name"], page: 10 })
   * const stop = GridFocus.make({ cell: { line: "heading", column: "name" }, line: 0, column: 1 })
   * settle(outline, O.some(stop)) // => stop
   * ```
   */
  (outline: GridOutline, stop: O.Option<GridFocus>): GridFocus
} = dual(2, (outline: GridOutline, stop: O.Option<GridFocus>): GridFocus =>
  O.match(stop, {
    onNone: () => placeOf(outline, 0, 0),
    onSome: (focus) => {
      const lastColumn = outline.columns.length - 1
      const firstBody = A.findFirstIndex(outline.lines, isBody)
      const lastBody = A.findLastIndex(outline.lines, isBody)
      // The focus's own column, else its place held inside the columns there are.
      const atColumn = (line: number): GridFocus =>
        O.match(
          A.findFirstIndex(outline.columns, (column) => column === focus.cell.column),
          {
            onNone: () => placeOf(outline, line, Num.clamp(focus.column, { minimum: 0, maximum: lastColumn })),
            onSome: (column) => placeOf(outline, line, column)
          }
        )
      // The focus's own line, else its place held inside the body's lines, else the first line.
      return O.match(
        A.findFirstIndex(outline.lines, (line) => lineKey(line) === focus.cell.line),
        {
          onNone: () =>
            O.match(O.all([firstBody, lastBody]), {
              onNone: () => atColumn(0),
              onSome: ([first, last]) => atColumn(Num.clamp(focus.line, { minimum: first, maximum: last }))
            }),
          onSome: atColumn
        }
      )
    }
  })
)

/**
 * The lines one screen of the region holds: the room between the held heading and the held totals over a line's
 * height, at least one.
 *
 * @category getters
 */
export const pageLines: {
  /**
   * Data-last: a line's height first, for a pipe from the room measured.
   *
   * **Example** (No room still pages by one line)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { pageLines } from "@inventory/data-table/GridMove.rules"
   *
   * pipe(0, pageLines(33)) // => 1
   * ```
   */
  (lineHeight: number): (room: number) => number
  /**
   * Data-first: the room and a line's height.
   *
   * **Example** (Lines on one screen)
   *
   * ```ts
   * import { pageLines } from "@inventory/data-table/GridMove.rules"
   *
   * pageLines(400, 33) // => 12
   * ```
   */
  (room: number, lineHeight: number): number
} = dual(2, (room: number, lineHeight: number): number =>
  lineHeight > 0 && Number.isFinite(room) ? Num.max(1, Math.floor(room / lineHeight)) : 1
)

/**
 * What `key` does with focus at `at` in `outline`.
 *
 * **Details**
 *
 * - On a heading's resize handle, Left, Right, Enter and Escape are the handle's own (it sizes, resets and leaves);
 *   any other key the grid reads stays.
 * - Up and Down: the line above or below, the same column; Up from the first row reaches its heading and Down from
 *   the last row the totals.
 * - Left and Right: the cell before or after on the line. On a group's row, Left closes it and Right opens it.
 * - Home and End: the line's first and last cell; a group's row is one stop and stays.
 * - Ctrl+Home: the heading's first cell. Ctrl+End: the totals' last cell, the grid's last. Both move focus and leave the
 *   rows where they are, since the heading and the totals are held in view (decided: Ctrl+Home and Ctrl+End move focus
 *   and leave the rows).
 * - Page Up and Page Down: a screen of lines up or down, never past the first or the last body line.
 * - Enter and Space: the control's own where focus is on one (a menu opens, a group toggles); else they stay.
 * - Escape: the browser's and the control's.
 *
 * Whatever moves nothing stays.
 *
 * @category getters
 */
export const gridIntent: {
  /**
   * Data-last: where focus is and the key first, for a pipe from the outline.
   *
   * **Example** (A key the resize handle does not own stays put)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { gridIntent } from "@inventory/data-table/GridMove.rules"
   * import { GridAt, GridIntent, GridOutline } from "@inventory/data-table/values/GridState.value"
   *
   * const outline = GridOutline.make({ lines: [{ _tag: "Heading" }], columns: ["sku"], page: 10 })
   * const onHandle = GridAt.make({
   *   focus: { cell: { line: "heading", column: "sku" }, line: 0, column: 0 },
   *   control: false,
   *   handle: true
   * })
   * pipe(outline, gridIntent(onHandle, "Up")) // => GridIntent.cases.Stay.make({})
   * ```
   */
  (at: GridAt, key: GridKey): (outline: GridOutline) => GridIntent
  /**
   * Data-first: the outline, where focus is and the key.
   *
   * **Example** (The resize handle's own keys pass to it)
   *
   * ```ts
   * import { gridIntent } from "@inventory/data-table/GridMove.rules"
   * import { GridAt, GridIntent, GridOutline } from "@inventory/data-table/values/GridState.value"
   *
   * const outline = GridOutline.make({ lines: [{ _tag: "Heading" }], columns: ["sku"], page: 10 })
   * const onHandle = GridAt.make({
   *   focus: { cell: { line: "heading", column: "sku" }, line: 0, column: 0 },
   *   control: false,
   *   handle: true
   * })
   * gridIntent(outline, onHandle, "Left") // => GridIntent.cases.Pass.make({})
   * ```
   */
  (outline: GridOutline, at: GridAt, key: GridKey): GridIntent
} = dual(3, (outline: GridOutline, at: GridAt, key: GridKey): GridIntent => {
  const stay = GridIntent.cases.Stay.make({})
  const pass = GridIntent.cases.Pass.make({})
  if (at.handle) return key === "Left" || key === "Right" || key === "Enter" || key === "Escape" ? pass : stay
  const here = settle(outline, O.some(at.focus))
  const line = A.getUnsafe(outline.lines, here.line)
  const lastLine = outline.lines.length - 1
  const lastColumn = outline.columns.length - 1
  const to: {
    (columnAt: number): (lineAt: number) => GridIntent
    (lineAt: number, columnAt: number): GridIntent
  } = dual(2, (lineAt: number, columnAt: number): GridIntent =>
    lineAt === here.line && columnAt === here.column
      ? stay
      : GridIntent.cases.Focus.make({ cell: placeOf(outline, lineAt, columnAt).cell })
  )
  const group = Line.guards.Group(line) ? O.some(line) : O.none()
  const page = (direction: -1 | 1): GridIntent => {
    const firstBody = A.findFirstIndex(outline.lines, isBody)
    const lastBody = A.findLastIndex(outline.lines, isBody)
    return O.match(O.all([firstBody, lastBody]), {
      onNone: () => stay,
      onSome: ([first, last]) => {
        const target = Num.clamp(here.line + direction * outline.page, { minimum: first, maximum: last })
        return (direction === 1 ? target > here.line : target < here.line) ? to(target, here.column) : stay
      }
    })
  }
  return GridKey.match(key, {
    Up: () => to(Num.max(0, here.line - 1), here.column),
    Down: () => to(Num.min(lastLine, here.line + 1), here.column),
    Left: () =>
      O.match(group, {
        onNone: () => to(here.line, Num.max(0, here.column - 1)),
        onSome: (found) => (found.open ? GridIntent.cases.Close.make({ line: found.key }) : stay)
      }),
    Right: () =>
      O.match(group, {
        onNone: () => to(here.line, Num.min(lastColumn, here.column + 1)),
        onSome: (found) => (found.open ? stay : GridIntent.cases.Open.make({ line: found.key }))
      }),
    Home: () => (O.isSome(group) ? stay : to(here.line, 0)),
    End: () => (O.isSome(group) ? stay : to(here.line, lastColumn)),
    GridHome: () => to(0, 0),
    GridEnd: () => to(lastLine, lastColumn),
    PageUp: () => page(-1),
    PageDown: () => page(1),
    Enter: () => (at.control ? pass : stay),
    Space: () => (at.control ? pass : stay),
    Escape: () => pass
  })
})

// How far one axis scrolls so the span from `low` to `high` shows between `portLow` and `portHigh`: none when it
// shows, else to its nearer edge; a span longer than the room is brought to its start.
const reveal: {
  (high: number, portLow: number, portHigh: number): (low: number) => number
  (low: number, high: number, portLow: number, portHigh: number): number
} = dual(4, (low: number, high: number, portLow: number, portHigh: number): number =>
  high - low >= portHigh - portLow
    ? low - portLow
    : low < portLow
      ? low - portLow
      : high > portHigh
        ? high - portHigh
        : 0
)

/**
 * How far the region scrolls (added to its scroll offsets) so a focused cell shows in `port`, the part of the region
 * that shows rows: inside its border, under the held headings, above the held totals and between the held columns. A
 * held axis does not scroll: a heading or a total is held at the top or the foot, a pinned column at its edge, and
 * scrolling for them would only move the rows behind them.
 *
 * @category getters
 */
export const revealDelta = (input: {
  readonly cell: GridBox
  readonly port: GridBox
  readonly held: { readonly x: boolean; readonly y: boolean }
}): { readonly x: number; readonly y: number } => ({
  x: input.held.x ? 0 : reveal(input.cell.left, input.cell.right, input.port.left, input.port.right),
  y: input.held.y ? 0 : reveal(input.cell.top, input.cell.bottom, input.port.top, input.port.bottom)
})
