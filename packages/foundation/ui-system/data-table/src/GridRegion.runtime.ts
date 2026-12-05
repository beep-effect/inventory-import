/**
 * The table's scrolling region as a grid a person moves through with the keys: what it reads from the drawn table
 * (its lines and columns, in order, from the `data-grid-*` marks the frame puts on rows and cells), what it hands to
 * the pure rules (`GridMove.rules.ts`), and what it does with their answer: focus a cell and scroll it clear of the held
 * heading, columns and totals, open or close a group, or keep a key from the browser. The cell with the tab stop lives
 * in the grid's atom; the one element with `tabindex="0"` is that cell's control (a heading's or a total's menu, a
 * group's button) or the cell itself. Each draw that adds or removes rows or cells settles the stop again, and hands
 * focus on when the focused cell went while focus was in the grid.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import type * as React from "react"

import { doubleClickIntent, editIntent, editKeyOf } from "./EditKeys.rules.ts"
import { pageLines, revealDelta, settle } from "./GridMove.rules.ts"
import { getIsEditableTarget } from "./MenuKeys.rules.ts"
import { EditAccess, EditIntent } from "./values/EditKeys.value.ts"
import type { GridCell, GridFocus, GridLine, GridOutline } from "./values/GridMove.value.ts"
import { GridAt, GridIntent, GridLine as Line, GridState } from "./values/GridMove.value.ts"
import type { BodyLineKind } from "./values/RowWindow.value.ts"

/**
 * The marks the frame puts on the drawn table, read here.
 *
 * - `line`, `kind` and `open` on a row: its line key, its kind (`Heading`, `Group`, `Item`, `Totals`) and, on a group's
 *   row, whether it is open.
 * - `column` on a cell: its column's id.
 * - `target` on a cell's control: what focus goes to in that cell (on a group's row, its button).
 *
 * @category constants
 */
export const gridMarks = {
  line: "data-grid-line",
  kind: "data-grid-kind",
  open: "data-grid-open",
  column: "data-grid-column",
  target: "data-grid-target"
} as const

const handleSelector = "[data-slot=column-resize-handle]"
const lineSelector = `tr[${gridMarks.line}]`
const targetSelector = `[${gridMarks.target}]`

// The height a row is drawn at until one is measured (36 px of cell and the row's 1 px line).
const estimatedLine = 37

const lineOf = (row: Element): O.Option<GridLine> => {
  const key = row.getAttribute(gridMarks.line) ?? ""
  switch (row.getAttribute(gridMarks.kind)) {
    case "Heading":
      return O.some(Line.cases.Heading.make({}))
    case "Totals":
      return O.some(Line.cases.Totals.make({}))
    case "Group":
      return O.some(Line.cases.Group.make({ key, open: row.getAttribute(gridMarks.open) === "true" }))
    case "Item":
      return O.some(Line.cases.Item.make({ key }))
    default:
      return O.none()
  }
}

const heightOf = (element: Element | null): number => (element === null ? 0 : element.getBoundingClientRect().height)

const rows = (region: Element): ReadonlyArray<Element> => A.fromIterable(region.querySelectorAll(lineSelector))

/**
 * A body's lines as the screen holds them, drawn or not: how many, and each one's kind, line key and, for a group's
 * row, whether it is open. A long body draws only a window of them, so the keys read its lines from here.
 *
 * @category models
 */
export interface BodyLines {
  readonly count: number
  readonly kindOf: (index: number) => BodyLineKind
  readonly keyOf: (index: number) => string
  readonly openOf: (index: number) => boolean
}

const bodyLine = (body: BodyLines, index: number): GridLine =>
  body.kindOf(index) === "Group"
    ? Line.cases.Group.make({ key: body.keyOf(index), open: body.openOf(index) })
    : Line.cases.Item.make({ key: body.keyOf(index) })

const isBodyRow = (row: Element): boolean => {
  const kind = row.getAttribute(gridMarks.kind)
  return kind === "Item" || kind === "Group"
}

/**
 * The grid in `region`: its lines in order (the heading, the body's groups and rows, the totals), the heading row's
 * columns in order, and the lines one screen holds; none while no heading row is drawn. The body's lines are the drawn
 * rows, or, for a long body that draws a window of them, every line of `body`.
 *
 * @category effects
 */
export const readOutline: {
  (body: O.Option<BodyLines>): (region: Element) => O.Option<GridOutline>
  (region: Element, body: O.Option<BodyLines>): O.Option<GridOutline>
} = dual(2, (region: Element, body: O.Option<BodyLines>): O.Option<GridOutline> => {
  const drawn = rows(region)
  const lines = O.match(body, {
    onNone: () => A.getSomes(A.map(drawn, lineOf)),
    onSome: (all) => [
      ...A.getSomes(
        A.map(
          A.filter(drawn, (row) => row.getAttribute(gridMarks.kind) === "Heading"),
          lineOf
        )
      ),
      ...(all.count > 0 ? A.makeBy(all.count, (index) => bodyLine(all, index)) : []),
      ...A.getSomes(
        A.map(
          A.filter(drawn, (row) => row.getAttribute(gridMarks.kind) === "Totals"),
          lineOf
        )
      )
    ]
  })
  const heading = A.findFirst(drawn, (row) => row.getAttribute(gridMarks.kind) === "Heading")
  const columns = heading.pipe(
    O.map((row) =>
      A.getSomes(A.map(A.fromIterable(row.children), (cell) => O.fromNullishOr(cell.getAttribute(gridMarks.column))))
    ),
    O.getOrElse(() => [])
  )
  const first = A.findFirst(drawn, isBodyRow)
  const room = region.clientHeight - heightOf(region.querySelector("thead")) - heightOf(region.querySelector("tfoot"))
  const line = first.pipe(
    O.map(heightOf),
    O.filter((height) => height > 0),
    O.getOrElse(() => estimatedLine)
  )
  return A.isReadonlyArrayNonEmpty(lines) && A.isReadonlyArrayNonEmpty(columns)
    ? O.some({ lines, columns, page: pageLines(room, line) })
    : O.none()
})

const escape = (value: string): string => CSS.escape(value)

const rowOf = (region: Element, line: string): O.Option<Element> =>
  O.fromNullishOr(region.querySelector(`tr[${gridMarks.line}="${escape(line)}"]`))

const cellIn = (row: Element, column: string): O.Option<HTMLElement> =>
  O.fromNullishOr(row.querySelector<HTMLElement>(`:scope > [${gridMarks.column}="${escape(column)}"]`))

// The element that takes focus for `cell`: a group's button on a group's row, else the cell's control where it has one
// (a heading's or a total's menu), else the cell itself.
const targetOf = (region: Element, cell: GridCell): O.Option<HTMLElement> =>
  O.flatMap(rowOf(region, cell.line), (row) =>
    row.getAttribute(gridMarks.kind) === "Group"
      ? O.fromNullishOr(row.querySelector<HTMLElement>(targetSelector))
      : O.map(cellIn(row, cell.column), (found) => found.querySelector<HTMLElement>(targetSelector) ?? found)
  )

// The cell a focused element is in, and that cell's element; none outside the grid's cells.
const cellAt = (
  region: Element,
  target: Element
): O.Option<{ readonly cell: GridCell; readonly element: HTMLElement; readonly group: boolean }> =>
  O.flatMap(O.fromNullishOr(target.closest<HTMLElement>(`[${gridMarks.column}]`)), (element) =>
    O.flatMap(O.fromNullishOr(element.closest(lineSelector)), (row) =>
      region.contains(row)
        ? O.some({
            cell: {
              line: row.getAttribute(gridMarks.line) ?? "",
              column: element.getAttribute(gridMarks.column) ?? ""
            },
            element,
            group: row.getAttribute(gridMarks.kind) === "Group"
          })
        : O.none()
    )
  )

// The one element with tabindex 0: the stop's; every other cell and control keeps the -1 it is drawn with.
const markStop = (region: Element, target: HTMLElement): void => {
  A.forEach(A.fromIterable(region.querySelectorAll<HTMLElement>('[tabindex="0"]')), (element) => {
    if (element !== target && (element.hasAttribute(gridMarks.column) || element.hasAttribute(gridMarks.target)))
      element.tabIndex = -1
  })
  target.tabIndex = 0
}

const px = (value: string): number => {
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : 0
}

// Scrolls `region` so the cell `target` is in shows clear of the held heading row (and the coverage line under it), the
// held totals row and the held columns; a held heading, total or column is not scrolled for.
const reveal = (region: HTMLElement, target: HTMLElement): void =>
  O.match(O.fromNullishOr(target.closest<HTMLElement>("td,th")), {
    onNone: () => undefined,
    onSome: (cell) => {
      const box = region.getBoundingClientRect()
      const rtl = getComputedStyle(region).direction === "rtl"
      const start = px(region.style.scrollPaddingInlineStart)
      const end = px(region.style.scrollPaddingInlineEnd)
      const top = box.top + region.clientTop
      const left = box.left + region.clientLeft
      const port = {
        top: top + heightOf(region.querySelector("thead")),
        bottom: top + region.clientHeight - heightOf(region.querySelector("tfoot")),
        left: left + (rtl ? end : start),
        right: left + region.clientWidth - (rtl ? start : end)
      }
      const drawn = cell.getBoundingClientRect()
      const delta = revealDelta({
        cell: { top: drawn.top, bottom: drawn.bottom, left: drawn.left, right: drawn.right },
        port,
        held: { x: cell.style.position === "sticky", y: cell.closest("thead,tfoot") !== null }
      })
      if (delta.x !== 0 || delta.y !== 0) region.scrollBy({ left: delta.x, top: delta.y })
    }
  })

const focusCell = (region: HTMLElement, cell: GridCell): void =>
  O.match(targetOf(region, cell), {
    onNone: () => undefined,
    onSome: (target) => {
      target.focus({ preventScroll: true })
      reveal(region, target)
    }
  })

// How long a cell a key moved to may take to be drawn before it is given up: a long body's window draws its line on
// the next draw, which a busy page (a sort of 15,000 rows) can hold back by most of a second.
const pendingFor = 3000

const sameFocus = (a: O.Option<GridFocus>, b: GridFocus): boolean =>
  O.exists(
    a,
    (found) =>
      found.line === b.line &&
      found.column === b.column &&
      found.cell.line === b.cell.line &&
      found.cell.column === b.cell.column
  )

const isLost = (): boolean => document.activeElement === null || document.activeElement === document.body

/**
 * What a table that edits gives its grid: who is looking (a viewer's keys are the grid's alone), and what is done with
 * an Edit, an Explain or an Undo.
 *
 * @category models
 */
export interface GridEdit {
  readonly access: EditAccess
  readonly act: (intent: EditIntent) => void
  /** Told the line focus moved to in the grid, or none when focus left it (an editor's own parts are still in it). */
  readonly focusLine: (line: O.Option<string>) => void
}

const viewer = EditAccess.cases.Viewer.make({})

/**
 * What the frame's scrolling region takes from the grid: its DOM ref (which settles the stop on each draw that adds or
 * removes rows or cells), and its key and focus listeners.
 *
 * @category models
 */
export interface GridRegionKit {
  /** The line key of the cell holding the tab stop: a long body keeps that line drawn wherever it scrolls. */
  readonly stopLine: Atom.Atom<O.Option<string>>
  /** The cell focus is in, while it is in the grid or in a menu or an editor opened from it. */
  readonly focused: Atom.Atom<O.Option<GridCell>>
  readonly ref: (region: HTMLDivElement | null) => (() => void) | undefined
  /**
   * The key listener; `body` is a long body's every line, which the window does not all draw, and `edit` what a table
   * that edits does with Enter, F2 and Ctrl+Z.
   */
  readonly onKeyDownCapture: (
    event: React.KeyboardEvent<HTMLDivElement>,
    body: O.Option<BodyLines>,
    edit: O.Option<GridEdit>
  ) => void
  /** A double-click on a cell: what F2 does there, for a table that edits; nothing for one that reads. */
  readonly onDoubleClick: (
    event: React.MouseEvent<HTMLDivElement>,
    body: O.Option<BodyLines>,
    edit: O.Option<GridEdit>
  ) => void
  readonly onFocus: (event: React.FocusEvent<HTMLDivElement>, edit: O.Option<GridEdit>) => void
  readonly onBlur: (event: React.FocusEvent<HTMLDivElement>, edit: O.Option<GridEdit>) => void
}

/**
 * The grid of one frame, over its state in `registry`.
 *
 * The key listener runs in the capture phase, before a heading's menu button sees the key (Radix opens its menu on
 * Down), and acts only on a key pressed on a cell, its control or its resize handle: a key from a menu that a heading
 * opened (drawn outside the region, though React passes its keys through) or from any other control is left alone.
 * The focus listeners follow focus in the grid and into the menus opened from it (React passes their focus through
 * too), so a cell that goes while focus is on it, or on its menu, hands focus to the cell the rules settle on.
 *
 * @category effects
 */
export const gridRegion: {
  (state: Atom.Writable<GridState>): (registry: AtomRegistry.AtomRegistry) => GridRegionKit
  (registry: AtomRegistry.AtomRegistry, state: Atom.Writable<GridState>): GridRegionKit
} = dual(2, (registry: AtomRegistry.AtomRegistry, state: Atom.Writable<GridState>): GridRegionKit => {
  const update = (change: (now: GridState) => GridState) => registry.set(state, change(registry.get(state)))
  // The cell focus is in: a group's row is one stop, its button under the title column, so on it the stop keeps the
  // column it was entered from (Down then goes on in that column).
  const cellOf = (at: { readonly cell: GridCell; readonly group: boolean }): GridCell =>
    registry.get(state).stop.pipe(
      O.filter((stop) => at.group && stop.cell.line === at.cell.line),
      O.map((stop) => stop.cell),
      O.getOrElse(() => at.cell)
    )
  const take = (region: Element, focus: GridFocus) =>
    O.map(targetOf(region, focus.cell), (target) => {
      markStop(region, target)
      return target
    })
  // Focuses `cell` now when it is drawn; else keeps it pending, and the draw that adds it (the window keeps the stop's
  // line, and the stop was set first) focuses it and scrolls to it, however many frames that draw takes.
  const focusDrawn = (region: HTMLElement, cell: GridCell): void => {
    if (O.isSome(targetOf(region, cell))) {
      update((now) => GridState.make({ ...now, pending: O.none() }))
      focusCell(region, cell)
    } else update((now) => GridState.make({ ...now, pending: O.some({ cell, until: performance.now() + pendingFor }) }))
  }
  // A pending cell now drawn is focused; one not drawn yet keeps the stop where the key set it (the drawn rows do not
  // hold its line yet, so settling now would move the stop off it), until it is given up.
  const waitsFor = (region: HTMLElement): boolean =>
    O.match(registry.get(state).pending, {
      onNone: () => false,
      onSome: ({ cell, until }) => {
        if (O.isSome(targetOf(region, cell))) {
          update((now) => GridState.make({ ...now, pending: O.none() }))
          focusCell(region, cell)
          return false
        }
        if (performance.now() < until) return true
        update((now) => GridState.make({ ...now, pending: O.none() }))
        return false
      }
    })
  const settleIn = (region: HTMLElement) =>
    O.map(waitsFor(region) ? O.none() : readOutline(region, O.none()), (outline) => {
      const now = registry.get(state)
      const next = settle(outline, now.stop)
      O.map(take(region, next), (target) => {
        if (now.holding && isLost()) {
          target.focus({ preventScroll: true })
          reveal(region, target)
        }
      })
      if (!sameFocus(now.stop, next)) update((current) => GridState.make({ ...current, stop: O.some(next) }))
    })
  return {
    stopLine: Atom.map(state, (now) => O.map(now.stop, (stop) => stop.cell.line)).pipe(
      Atom.withEquality(O.makeEquivalence(Str.Equivalence))
    ),
    focused: Atom.map(state, (now) => (now.holding ? O.map(now.stop, (stop) => stop.cell) : O.none())).pipe(
      Atom.withEquality(O.makeEquivalence((a: GridCell, b: GridCell) => a.line === b.line && a.column === b.column))
    ),
    ref: (region) => {
      if (region === null) return undefined
      settleIn(region)
      const observer = new MutationObserver(() => settleIn(region))
      observer.observe(region, { childList: true, subtree: true })
      return () => observer.disconnect()
    },
    onKeyDownCapture: (event, body, edit) => {
      const region = event.currentTarget
      const target = event.target
      if (!(target instanceof HTMLElement) || !region.contains(target)) return
      O.map(
        O.all({
          key: editKeyOf(event, getIsEditableTarget(target)),
          at: cellAt(region, target),
          outline: readOutline(region, body)
        }),
        ({ key, at, outline }) => {
          const handle = target.matches(handleSelector)
          const control = target.hasAttribute(gridMarks.target)
          if (!handle && !control && target !== at.element) return
          const focus = settle(outline, O.some({ cell: cellOf(at), line: 0, column: 0 }))
          const access = O.match(edit, { onNone: () => viewer, onSome: (found) => found.access })
          EditIntent.match(editIntent(outline, GridAt.make({ focus, control, handle }), key, access), {
            Grid: ({ intent }) =>
              GridIntent.match(intent, {
                Pass: () => undefined,
                Stay: () => event.preventDefault(),
                Focus: ({ cell }) => {
                  event.preventDefault()
                  // The stop first, so focus on a group's button keeps the column the key came from.
                  const next = settle(outline, O.some({ cell, line: 0, column: 0 }))
                  update((now) => GridState.make({ ...now, stop: O.some(next) }))
                  focusDrawn(region, cell)
                },
                Open: ({ line }) => {
                  event.preventDefault()
                  O.map(targetOf(region, { line, column: at.cell.column }), (button) => button.click())
                },
                Close: ({ line }) => {
                  event.preventDefault()
                  O.map(targetOf(region, { line, column: at.cell.column }), (button) => button.click())
                }
              }),
            Edit: (intent) => {
              event.preventDefault()
              O.map(edit, (found) => found.act(intent))
            },
            Explain: (intent) => {
              event.preventDefault()
              O.map(edit, (found) => found.act(intent))
            },
            Undo: (intent) => {
              event.preventDefault()
              O.map(edit, (found) => found.act(intent))
            }
          })
        }
      )
    },
    onDoubleClick: (event, body, edit) => {
      const region = event.currentTarget
      const target = event.target
      if (!(target instanceof Element) || !region.contains(target) || getIsEditableTarget(target)) return
      O.map(
        O.all({ at: cellAt(region, target), outline: readOutline(region, body), found: edit }),
        ({ at, outline, found }) => {
          const focus = settle(outline, O.some({ cell: cellOf(at), line: 0, column: 0 }))
          const control = target.closest(targetSelector) !== null
          const handle = target.closest(handleSelector) !== null
          const intent = doubleClickIntent(outline, GridAt.make({ focus, control, handle }), found.access)
          if (!EditIntent.guards.Grid(intent)) found.act(intent)
        }
      )
    },
    onFocus: (event, edit) => {
      const region = event.currentTarget
      const target = event.target
      const focused = target instanceof Element && region.contains(target) ? cellAt(region, target) : O.none()
      focused.pipe(
        O.flatMap((at) =>
          O.map(readOutline(region, O.none()), (outline) =>
            settle(outline, O.some({ cell: cellOf(at), line: 0, column: 0 }))
          )
        ),
        O.match({
          // Focus in a menu opened from a cell (drawn outside the region): the grid still holds it.
          onNone: () => update((now) => GridState.make({ ...now, holding: true })),
          onSome: (focus) => {
            O.map(edit, (found) => found.focusLine(O.some(focus.cell.line)))
            take(region, focus)
            update(() => GridState.make({ stop: O.some(focus), holding: true, pending: O.none() }))
          }
        })
      )
    },
    onBlur: (event, edit) => {
      const left = event.target
      const next = event.relatedTarget
      if (next !== null) {
        // To another cell the focus listener follows; elsewhere the grid lets go (a menu's focus takes it back).
        if (!event.currentTarget.contains(next)) {
          update((now) => GridState.make({ ...now, holding: false, pending: O.none() }))
          if (!(next instanceof Element && next.closest("[data-cell-editor]") !== null))
            O.map(edit, (found) => found.focusLine(O.none()))
        }
        return
      }
      // Focus went nowhere: the focused cell was taken out of the page (the grid hands focus on), the window lost
      // focus (focus is still on the cell), or a click on nothing let it go.
      requestAnimationFrame(() => {
        if (left.isConnected && isLost()) {
          update((now) => GridState.make({ ...now, holding: false }))
          O.map(edit, (found) => found.focusLine(O.none()))
        }
      })
    }
  }
})
