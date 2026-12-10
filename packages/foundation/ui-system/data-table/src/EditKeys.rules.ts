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
import * as R from "effect/Record"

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

// Ctrl+Z or Cmd+Z, with neither Alt nor Shift.
const isUndoPress = (event: KeyPress): boolean =>
  isKeyAmong(event.key, ["z"]) && event.ctrlKey !== event.metaKey && !event.altKey && !event.shiftKey

// Ctrl, Cmd or Alt held: the press is the browser's or the box's, never the editor's.
const modified = (event: KeyPress): boolean => event.ctrlKey || event.metaKey || event.altKey

// Tab leaves a choice as it is and confirms any other box; with Shift it goes back.
const tabKeyOf: {
  (event: KeyPress): (kind: EditorKind) => EditorKey
  (kind: EditorKind, event: KeyPress): EditorKey
} = dual(2, (kind: EditorKind, event: KeyPress): EditorKey => {
  const leave = event.shiftKey ? "Previous" : "Next"
  return EditorKind.is.Choice(kind) ? EditorKey.cases.Keep.make({ leave }) : EditorKey.cases.Confirm.make({ leave })
})

// The keys an editor reads besides Tab, each pressed with no modifier.
const plainEditorKeys: { readonly [key: string]: EditorKey } = {
  Enter: EditorKey.cases.Confirm.make({ leave: "Stay" }),
  Escape: EditorKey.cases.Abandon.make({})
}

/**
 * The grid's key for a press while no editor is open: Ctrl+Z or Cmd+Z with no other modifier is `Undo`, a plain F2 is
 * `F2`, and the rest is the grid's own (`gridKeyOf`). None from inside an editor, where every key is the box's own (Ctrl+Z
 * is its text undo), and none for "/", Ctrl+K, Ctrl+Shift+S, Ctrl+Shift+F, Backspace or Delete.
 *
 * @category getters
 */
export const editKeyOf: {
  /**
   * Data-last: whether focus is inside an editor first, for a pipe from the press.
   *
   * **Example** (A plain F2 on the grid)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { editKeyOf } from "@inventory/data-table/EditKeys.rules"
   * import { EditKey } from "@inventory/data-table/values/EditorKey.value"
   *
   * const f2 = { key: "F2", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }
   * pipe(f2, editKeyOf(false)) // => O.some(EditKey.cases.F2.make({}))
   * ```
   */
  (inEditor: boolean): (event: KeyPress) => O.Option<EditKey>
  /**
   * Data-first: the press and whether focus is inside an editor.
   *
   * **Example** (Ctrl+Z inside an editor is the box's own)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { editKeyOf } from "@inventory/data-table/EditKeys.rules"
   *
   * const undo = { key: "z", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }
   * editKeyOf(undo, true) // => O.none()
   * ```
   */
  (event: KeyPress, inEditor: boolean): O.Option<EditKey>
} = dual(2, (event: KeyPress, inEditor: boolean): O.Option<EditKey> => {
  if (inEditor) return O.none()
  if (isUndoPress(event)) return O.some(EditKey.cases.Undo.make({}))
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
  /**
   * Data-last: where focus is, the key and who is looking first, for a pipe from the outline.
   *
   * **Example** (An editor's Ctrl+Z takes back the last edit)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { editIntent } from "@inventory/data-table/EditKeys.rules"
   * import { EditAccess, EditIntent, EditKey } from "@inventory/data-table/values/EditorKey.value"
   * import { GridAt, GridOutline } from "@inventory/data-table/values/GridState.value"
   *
   * const outline = GridOutline.make({ lines: [{ _tag: "Heading" }], columns: ["sku"], page: 10 })
   * const onHeading = GridAt.make({
   *   focus: { cell: { line: "heading", column: "sku" }, line: 0, column: 0 },
   *   control: false,
   *   handle: false
   * })
   * const editor = EditAccess.cases.Editor.make({ edits: ["sku"] })
   * pipe(outline, editIntent(onHeading, EditKey.cases.Undo.make({}), editor)) // => EditIntent.cases.Undo.make({})
   * ```
   */
  (at: GridAt, key: EditKey, access: EditAccess): (outline: GridOutline) => EditIntent
  /**
   * Data-first: the outline, where focus is, the key and who is looking.
   *
   * **Example** (A viewer's Ctrl+Z passes to the grid)
   *
   * ```ts
   * import { editIntent } from "@inventory/data-table/EditKeys.rules"
   * import { EditAccess, EditIntent, EditKey } from "@inventory/data-table/values/EditorKey.value"
   * import { GridAt, GridIntent, GridOutline } from "@inventory/data-table/values/GridState.value"
   *
   * const outline = GridOutline.make({ lines: [{ _tag: "Heading" }], columns: ["sku"], page: 10 })
   * const onHeading = GridAt.make({
   *   focus: { cell: { line: "heading", column: "sku" }, line: 0, column: 0 },
   *   control: false,
   *   handle: false
   * })
   * editIntent(outline, onHeading, EditKey.cases.Undo.make({}), EditAccess.cases.Viewer.make({})) // => EditIntent.cases.Grid.make({ intent: GridIntent.cases.Pass.make({}) })
   * ```
   */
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
  /**
   * Data-last: the press first, for a pipe from the editor's kind.
   *
   * **Example** (Enter in a text box confirms and stays)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { editorKeyOf } from "@inventory/data-table/EditKeys.rules"
   * import { EditorKey } from "@inventory/data-table/values/EditorKey.value"
   *
   * const enter = { key: "Enter", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }
   * pipe("Text" as const, editorKeyOf(enter)) // => O.some(EditorKey.cases.Confirm.make({ leave: "Stay" }))
   * ```
   */
  (event: KeyPress): (kind: EditorKind) => O.Option<EditorKey>
  /**
   * Data-first: the editor's kind and the press.
   *
   * **Example** (Tab from an open list keeps the value)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { editorKeyOf } from "@inventory/data-table/EditKeys.rules"
   * import { EditorKey } from "@inventory/data-table/values/EditorKey.value"
   *
   * const tab = { key: "Tab", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false }
   * editorKeyOf("Choice", tab) // => O.some(EditorKey.cases.Keep.make({ leave: "Next" }))
   * ```
   */
  (kind: EditorKind, event: KeyPress): O.Option<EditorKey>
} = dual(2, (kind: EditorKind, event: KeyPress): O.Option<EditorKey> => {
  if (modified(event)) return O.none()
  if (event.key === "Tab") return O.some(tabKeyOf(kind, event))
  if (event.shiftKey) return O.none()
  return R.get(plainEditorKeys, event.key)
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
  /**
   * Data-last: where focus is and who is looking first, for a pipe from the outline.
   *
   * **Example** (A viewer's double-click changes nothing)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { doubleClickIntent } from "@inventory/data-table/EditKeys.rules"
   * import { EditAccess, EditIntent } from "@inventory/data-table/values/EditorKey.value"
   * import { GridAt, GridIntent, GridOutline } from "@inventory/data-table/values/GridState.value"
   *
   * const outline = GridOutline.make({ lines: [{ _tag: "Heading" }], columns: ["sku"], page: 10 })
   * const onHeading = GridAt.make({
   *   focus: { cell: { line: "heading", column: "sku" }, line: 0, column: 0 },
   *   control: false,
   *   handle: false
   * })
   * pipe(outline, doubleClickIntent(onHeading, EditAccess.cases.Viewer.make({}))) // => EditIntent.cases.Grid.make({ intent: GridIntent.cases.Pass.make({}) })
   * ```
   */
  (at: GridAt, access: EditAccess): (outline: GridOutline) => EditIntent
  /**
   * Data-first: the outline, where focus is and who is looking.
   *
   * **Example** (A double-click on a heading opens no editor)
   *
   * ```ts
   * import { doubleClickIntent } from "@inventory/data-table/EditKeys.rules"
   * import { EditAccess, EditIntent } from "@inventory/data-table/values/EditorKey.value"
   * import { GridAt, GridIntent, GridOutline } from "@inventory/data-table/values/GridState.value"
   *
   * const outline = GridOutline.make({ lines: [{ _tag: "Heading" }], columns: ["sku"], page: 10 })
   * const onHeading = GridAt.make({
   *   focus: { cell: { line: "heading", column: "sku" }, line: 0, column: 0 },
   *   control: false,
   *   handle: false
   * })
   * const editor = EditAccess.cases.Editor.make({ edits: ["sku"] })
   * doubleClickIntent(outline, onHeading, editor) // => EditIntent.cases.Grid.make({ intent: GridIntent.cases.Pass.make({}) })
   * ```
   */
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
  /**
   * Data-last: the column, the way out and the columns that edit first, for a pipe from the row's columns.
   *
   * **Example** (Tab skips a column that does not edit)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import { tabTarget } from "@inventory/data-table/EditKeys.rules"
   *
   * pipe(["sku", "name", "qty"], tabTarget("sku", "Next", ["sku", "qty"])) // => O.some("qty")
   * ```
   */
  (column: string, leave: Leave, edits: ReadonlyArray<string>): (columns: ReadonlyArray<string>) => O.Option<string>
  /**
   * Data-first: the row's columns, the column, the way out and the columns that edit.
   *
   * **Example** (Tab from the last column that edits stays)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { tabTarget } from "@inventory/data-table/EditKeys.rules"
   *
   * tabTarget(["sku", "name", "qty"], "qty", "Next", ["sku", "qty"]) // => O.none()
   * ```
   */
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
