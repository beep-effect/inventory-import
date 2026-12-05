/**
 * What a key does with editing in play, pure, beside the grid's own key rules: which presses the grid reads while no
 * editor is open (its own keys, F2, and Ctrl+Z or Cmd+Z as undo), what each does on a cell (open the editor, say why
 * the column does not edit, undo, or what the grid does), and the keys an open editor reads (Enter, Tab, Shift+Tab,
 * Escape).
 *
 * **Details**
 *
 * Decision editing-a-cell-starts-with-enter-f2-or-a-double-click: Enter or F2 opens a body cell's editor. A viewer's
 * Enter does what it does without editing, and nothing is said.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { gridIntent, gridKeyOf, settle } from "./GridMove.rules.ts"
import { isKeyAmong } from "./Text.rules.ts"
import { EditAccess, EditIntent, EditKey, EditorKey } from "./values/EditorKey.value.ts"
import { EditorKind } from "./values/EditorKind.value.ts"
import type { GridAt, GridOutline } from "./values/GridState.value.ts"
import { GridIntent, GridLine } from "./values/GridState.value.ts"
import { Leave } from "./values/Leave.value.ts"

/**
 * A key press as the rules read it.
 *
 * @category models
 */
export interface KeyPress {
  readonly key: string
  readonly ctrlKey: boolean
  readonly metaKey: boolean
  readonly altKey: boolean
  readonly shiftKey: boolean
}

const plain = (event: KeyPress): boolean => !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey

/**
 * The grid's key for a press while no editor is open: Ctrl+Z or Cmd+Z with no other modifier is `Undo`, a plain F2 is
 * `F2`, and the rest is the grid's own (`gridKeyOf`). None from inside an editor, where every key is the box's own (Ctrl+Z
 * is its text undo), and none for "/", Ctrl+K, Ctrl+Shift+S, Ctrl+Shift+F, Backspace or Delete.
 *
 * @category getters
 */
export const editKeyOf: {
  (inEditor: boolean): (event: KeyPress) => O.Option<EditKey>
  (event: KeyPress, inEditor: boolean): O.Option<EditKey>
} = dual(2, (event: KeyPress, inEditor: boolean): O.Option<EditKey> => {
  if (inEditor) return O.none()
  if (isKeyAmong(event.key, ["z"]) && event.ctrlKey !== event.metaKey && !event.altKey && !event.shiftKey)
    return O.some(EditKey.cases.Undo.make({}))
  if (event.key === "F2" && plain(event)) return O.some(EditKey.cases.F2.make({}))
  return O.map(gridKeyOf(event), (key) => EditKey.cases.Grid.make({ key }))
})

/**
 * What `key` does with focus at `at` in `outline`, for `access`.
 *
 * **Details**
 *
 * - Enter or F2 on an item's cell: an editor's opens the cell's editor where its column edits, and says why where it
 *   does not; a viewer's Enter does what the grid does, and F2 is left to the browser.
 * - Enter or F2 on a heading's resize handle or a cell's control is theirs, as the grid has it; F2 anywhere but an
 *   item's cell is left to the browser.
 * - Ctrl+Z or Cmd+Z: an editor's undoes this visit's newest saved edit, anywhere in the grid; a viewer's is left to the
 *   browser.
 * - Every other key: what the grid does.
 *
 * @category getters
 */
export const editIntent: {
  (at: GridAt, key: EditKey, access: EditAccess): (outline: GridOutline) => EditIntent
  (outline: GridOutline, at: GridAt, key: EditKey, access: EditAccess): EditIntent
} = dual(4, (outline: GridOutline, at: GridAt, key: EditKey, access: EditAccess): EditIntent => {
  const grid = (intent: GridIntent) => EditIntent.cases.Grid.make({ intent })
  const pass = grid(GridIntent.cases.Pass.make({}))
  const open = (otherwise: () => EditIntent): EditIntent => {
    if (at.handle || at.control) return otherwise()
    const here = settle(outline, O.some(at.focus))
    if (!GridLine.guards.Item(A.getUnsafe(outline.lines, here.line))) return otherwise()
    return EditAccess.match(access, {
      Viewer: otherwise,
      Editor: ({ edits }) =>
        A.contains(edits, here.cell.column)
          ? EditIntent.cases.Edit.make({ cell: here.cell })
          : EditIntent.cases.Explain.make({ column: here.cell.column })
    })
  }
  return EditKey.match(key, {
    Undo: () => (EditAccess.guards.Editor(access) ? EditIntent.cases.Undo.make({}) : pass),
    F2: () => open(() => pass),
    Grid: ({ key: gridKey }) =>
      gridKey === "Enter" ? open(() => grid(gridIntent(outline, at, gridKey))) : grid(gridIntent(outline, at, gridKey))
  })
})

/**
 * The key an open editor reads, by its kind: Enter confirms and stays, Tab and Shift+Tab confirm and leave right or
 * left, Escape abandons. With a list open (`Choice`), Tab and Shift+Tab leave with no pick, keeping the value. Any
 * other press is the editor's own: a box's caret and text undo, a list's highlight, the calendar's days.
 *
 * @category getters
 */
export const editorKeyOf: {
  (event: KeyPress): (kind: EditorKind) => O.Option<EditorKey>
  (kind: EditorKind, event: KeyPress): O.Option<EditorKey>
} = dual(2, (kind: EditorKind, event: KeyPress): O.Option<EditorKey> => {
  if (event.ctrlKey || event.metaKey || event.altKey) return O.none()
  if (event.key === "Tab") {
    const leave = event.shiftKey ? "Previous" : "Next"
    return O.some(
      EditorKind.is.Choice(kind) ? EditorKey.cases.Keep.make({ leave }) : EditorKey.cases.Confirm.make({ leave })
    )
  }
  if (event.shiftKey) return O.none()
  if (event.key === "Enter") return O.some(EditorKey.cases.Confirm.make({ leave: "Stay" }))
  if (event.key === "Escape") return O.some(EditorKey.cases.Abandon.make({}))
  return O.none()
})

/**
 * What a double-click does on a cell, for `access`: what F2 does there. An editor's opens the cell's editor where its
 * column edits and says why where it does not; on a heading, the totals, a group's row, a control or a resize handle,
 * and for a viewer, it does nothing new (`Pass`).
 *
 * **Details**
 *
 * Decision editing-a-cell-starts-with-enter-f2-or-a-double-click.
 *
 * @category getters
 */
export const doubleClickIntent: {
  (at: GridAt, access: EditAccess): (outline: GridOutline) => EditIntent
  (outline: GridOutline, at: GridAt, access: EditAccess): EditIntent
} = dual(3, (outline: GridOutline, at: GridAt, access: EditAccess): EditIntent =>
  editIntent(outline, at, EditKey.cases.F2.make({}), access)
)

/**
 * Where Tab or Shift+Tab takes focus after an editor saves: the nearest column of `columns` (the row's columns in their
 * drawn order) after or before `column` that edits; none at a row's last (or first) column that edits, where focus stays
 * on the cell, so a second Tab leaves the grid. Any other way of leaving moves nothing.
 *
 * **Details**
 *
 * Decision tab-at-a-rows-last-cell-stays-then-leaves-the-grid.
 *
 * @category getters
 */
export const tabTarget: {
  (column: string, leave: Leave, edits: ReadonlyArray<string>): (columns: ReadonlyArray<string>) => O.Option<string>
  (columns: ReadonlyArray<string>, column: string, leave: Leave, edits: ReadonlyArray<string>): O.Option<string>
} = dual(
  4,
  (columns: ReadonlyArray<string>, column: string, leave: Leave, edits: ReadonlyArray<string>): O.Option<string> =>
    O.flatMap(
      A.findFirstIndex(columns, (id) => id === column),
      (index) =>
        Leave.is.Next(leave)
          ? A.findFirst(A.drop(columns, index + 1), (id) => A.contains(edits, id))
          : Leave.is.Previous(leave)
            ? A.findLast(A.take(columns, index), (id) => A.contains(edits, id))
            : O.none()
    )
)
