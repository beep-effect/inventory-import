/**
 * A grid cell subscribes to its table value and transfers focus to its editor when typing begins.
 *
 * **Details**
 *
 * The subscription finalizer releases the table listener. The focus callback follows the cell’s editing state so the first printable key reaches the active editor.
 *
 * @packageDocumentation
 */

"use client"

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import type { Cell, RowData } from "@tanstack/react-table"
import { cn } from "cn"
import * as React from "react"
// Local change: `flushSync`, for `typesInPlace` below.
import * as ReactDOM from "react-dom"

import type { DataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
import { drawnRefs, refKey } from "@inventory/ui/components/data-grid/data-grid-state"
import type { DataGridCellProps, StopEditingOptions } from "@inventory/ui/components/data-grid/data-grid-types"
// Local change: `getHasCustomCell` and `getIsEditableTarget`, for `typesInPlace` below.
import {
  CELL_TINTS,
  getCellFocusTarget,
  getCellLayoutStyle,
  getHasCustomCell,
  getIsEditableTarget
} from "@inventory/ui/components/data-grid/data-grid-utils"

/** One ref callback that hands the node to each ref, and cleans up after each when the node goes. */
function composeRefs<T>(...refs: ReadonlyArray<React.Ref<T> | undefined>): React.RefCallback<T> {
  return (node) => {
    const cleanups = A.map(refs, (ref) => {
      if (typeof ref === "function") return ref(node)
      if (ref !== null && ref !== undefined) ref.current = node
      return undefined
    })
    return () => {
      A.forEach(cleanups, (cleanup, index) => {
        const ref = refs[index]
        if (typeof cleanup === "function") cleanup()
        else if (typeof ref === "function") ref(null)
        else if (ref !== null && ref !== undefined) ref.current = null
      })
    }
  }
}

/** What one cell on screen keeps between draws: the caller's ref, held on the node across a change of its callback. */
interface KeptRef {
  readonly hold: {
    (node: HTMLDivElement): (ref: React.Ref<HTMLDivElement> | undefined) => void
    (ref: React.Ref<HTMLDivElement> | undefined, node: HTMLDivElement): void
  }
  readonly release: () => void
}

/** A cell's `KeptRef`, made for each instance (its `useId`) and let go when the cell leaves the screen. */
const keptCellRef = Atom.family((_instance: string) =>
  Atom.readable((): KeptRef => {
    // The caller's ref is given the node once, as upstream's composed ref did: a change of focus makes a new ref
    // callback, and React hands the same node from the old callback to the new one within one commit, so the caller's
    // ref is let go a microtask after the old one's cleanup, unless the new callback took the same node back first.
    let heldRef: React.Ref<HTMLDivElement> | undefined
    let heldNode: HTMLDivElement | null = null
    let heldCleanup: (() => void) | undefined
    let releasing = false
    const letGo = () => {
      heldCleanup?.()
      heldCleanup = undefined
      heldRef = undefined
      heldNode = null
    }
    return {
      hold: dual(2, (ref: React.Ref<HTMLDivElement> | undefined, node: HTMLDivElement): void => {
        releasing = false
        if (heldCleanup !== undefined && heldRef === ref && heldNode === node) return
        letGo()
        heldRef = ref
        heldNode = node
        heldCleanup = composeRefs(ref)(node) ?? undefined
      }),
      release: () => {
        releasing = true
        queueMicrotask(() => {
          if (!releasing) return
          releasing = false
          letGo()
        })
      }
    }
  }).pipe(Atom.setIdleTTL(0))
)

/**
 * A cell's ref callback, one for each cell on screen, the caller's ref and whether the cell takes the focus. React calls
 * a new ref callback with the node, so the callback changes exactly when upstream's layout effect ran again.
 */
const cellRefs = drawnRefs<HTMLDivElement>(0)

// The focused cell takes the focus when it becomes the focused one and is not being edited, unless the focus is in
// another grid or outside any grid (upstream's layout effect, unchanged).
function focusCell(element: HTMLDivElement | null) {
  if (element === null) return
  const grid = element.closest('[role="grid"]')
  const active = document.activeElement
  if (grid === null || element.contains(active)) return
  const isPageFocused = active === null || active === document.body
  const activeGrid = active?.closest('[data-slot="data-grid-cell"]')?.closest('[role="grid"]')
  if (!isPageFocused && active !== grid && activeGrid !== grid) return
  getCellFocusTarget(element).focus({ preventScroll: true })
}

// Local change: a popover editor (long text) is shown once its editing is drawn, but ui-sdk gives it the focus a
// microtask later, after the key that opened it (or one typed before the focus came) would have gone to the cell. Its
// text box takes the focus here, with the caret after its text, so the browser types the key into it. The box is looked
// up in the document: a column with its own display cell swaps that cell for the editor's when the editing starts, so
// the element the key reached is no longer on the page. One cell is edited at a time.
function focusPopoverEditor() {
  const box = document.querySelector("[data-grid-cell-editor] textarea")
  if (!(box instanceof HTMLTextAreaElement) || document.activeElement === box) return
  box.focus()
  box.setSelectionRange(box.value.length, box.value.length)
}

interface DataGridCellElementProps<TData extends RowData>
  extends DataGridCellProps<TData>, React.ComponentProps<"div"> {
  onCommit?: (options?: StopEditingOptions) => void
  onCancel?: () => void
  commitOnEnter?: boolean
}

/**
 * Focus, select or edit a cell within the grid.
 *
 * @category constructors
 */
export function DataGridCell<TData extends RowData>({
  cell,
  columnIndex,
  isEditing,
  isFocused,
  isSelected,
  isSearchMatch,
  isActiveSearchMatch,
  presence,
  readOnly,
  rowHeight,
  width,
  pinned,
  pinnedOffset,
  grow,
  showStartBorder,
  showEndBorder,
  onCommit,
  onCancel,
  onKeyDown: onKeyDownProp,
  commitOnEnter = false,
  className,
  style,
  ref,
  ...props
}: DataGridCellElementProps<TData>) {
  const rowId = cell.row.id
  const columnId = cell.column.id
  // Local change: whether the editor this column opens takes typing (text, number, url, long text), so the browser can
  // type the key that opens it. It is read from the column, not passed by the editor: a column with a variant and its
  // own `cell` is drawn by this wrapper alone until the person edits, and its editor mounts only then.
  const variant = cell.column.columnDef.meta?.variant ?? "text"
  // A column that writes its own cell (`meta.writeCell`) opens no editor, so its key is prevented as upstream did.
  const typesInPlace =
    cell.column.columnDef.meta?.writeCell === undefined &&
    !getHasCustomCell(cell.column) &&
    (variant === "text" || variant === "number" || variant === "url" || variant === "long-text")
  const takesFocus = isFocused && !isEditing
  const instance = React.useId()
  const kept = useAtomValue(keptCellRef(instance))
  // The callback changes when `takesFocus` does, so the focus runs where upstream's layout effect ran again; the
  // caller's ref is held across that change and is not handed the node a second time.
  const composedRef = useAtomValue(cellRefs(refKey([instance, ref, takesFocus])))
  composedRef.draw((node) => {
    if (node === null) return
    kept.hold(ref, node)
    if (takesFocus) focusCell(node)
    return kept.release
  })

  const isSelectionTinted = isSelected && !isEditing
  const isTinted = isSelectionTinted || isSearchMatch || isActiveSearchMatch

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const wasPrevented = event.defaultPrevented
    onKeyDownProp?.(event)
    if (!wasPrevented && event.defaultPrevented) return

    if (isEditing) {
      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) focusPopoverEditor()
      const commit = (options?: StopEditingOptions) => {
        event.preventDefault()
        event.stopPropagation()
        if (onCommit !== undefined) {
          onCommit(options)
        } else {
          cell.table.stopEditing(options)
        }
      }

      if (event.key === "Escape") {
        event.preventDefault()
        event.stopPropagation()
        if (onCancel !== undefined) {
          onCancel()
        } else {
          cell.table.stopEditing()
        }
      } else if (event.key === "Tab") {
        commit({ direction: event.shiftKey ? "shift+tab" : "tab" })
      } else if (event.key === "Enter") {
        if (commitOnEnter) {
          commit({ moveToNextRow: true })
        } else if (event.ctrlKey || event.metaKey) {
          commit()
        }
      }
      return
    }

    if (event.defaultPrevented) return

    if (
      event.key === "ArrowUp" ||
      event.key === "ArrowDown" ||
      event.key === "ArrowLeft" ||
      event.key === "ArrowRight" ||
      event.key === "Home" ||
      event.key === "End" ||
      event.key === "PageUp" ||
      event.key === "PageDown" ||
      event.key === "Tab"
    ) {
      return
    }

    if (!isFocused || readOnly) return

    const isPrintable = event.key.length === 1 && !event.ctrlKey && !event.metaKey

    if (event.key === "F2" || event.key === "Enter" || isPrintable) {
      event.stopPropagation()
      // Local change: the editor is opened and focused before this handler ends (in the cell with its value selected,
      // or, for long text, in its popover with the caret after the text), and the browser then types the key into it
      // (upstream prevented the key and typed it with the deprecated `document.execCommand`). So a sign or a decimal
      // point that begins a number stays, and a second key cannot overtake the first.
      if (isPrintable && typesInPlace) {
        ReactDOM.flushSync(() => cell.startEditing({ pendingChar: event.key }))
        focusPopoverEditor()
        // Local change: the browser types the key only where the editor has the focus by now. Where it has not (a
        // screen that keeps the editing state itself and applies it later, an editor that did not open), the key
        // would go nowhere and the editor would open afterwards with its value selected, so the next key would
        // replace the whole value. So the key is prevented and the editing is ended: the key does nothing, and
        // nothing is stored that was not typed.
        const active = document.activeElement
        if (active === event.currentTarget || !getIsEditableTarget(active)) {
          event.preventDefault()
          cell.table.stopEditing()
        }
        return
      }
      event.preventDefault()
      // Local change: a long-text column with its own display cell mounts its editor already open, and ui-sdk's popover
      // moves the focus only when it opens from closed, so the text box is handed the focus here, as for a typed key.
      if (variant === "long-text") {
        ReactDOM.flushSync(() => cell.startEditing(isPrintable ? { pendingChar: event.key } : undefined))
        focusPopoverEditor()
        return
      }
      cell.startEditing(isPrintable ? { pendingChar: event.key } : undefined)
    }
  }

  return (
    <div
      role="gridcell"
      aria-colindex={columnIndex + 1}
      aria-selected={isSelected}
      aria-readonly={readOnly || undefined}
      {...props}
      ref={composedRef.ref}
      data-slot="data-grid-cell"
      data-row-id={rowId}
      data-column-id={columnId}
      data-editing={isEditing ? "" : undefined}
      data-focused={isFocused ? "" : undefined}
      data-selected={isSelected ? "" : undefined}
      tabIndex={isFocused && !isEditing ? 0 : -1}
      className={cn(
        "h-full px-2 pt-1.75 pb-2 text-start text-sm outline-none has-data-[slot=checkbox]:pt-2.5 has-data-[slot=switch]:pt-2.5 **:data-[slot=data-grid-cell-content]:not-[[contenteditable=true]]:w-fit **:data-[slot=data-grid-cell-content]:not-[[contenteditable=true]]:max-w-full **:data-[slot=data-grid-cell-content]:not-[[contenteditable=true]]:wrap-anywhere",
        {
          grow,
          "border-s": showStartBorder,
          "border-e": showEndBorder,
          "ring-1 ring-inset": isFocused || presence !== null,
          "ring-ring": isFocused,
          "bg-background": !isTinted,
          [CELL_TINTS.tinted]: isTinted,
          [CELL_TINTS.selected]: isSelectionTinted,
          [CELL_TINTS.activeSearchMatch]: isActiveSearchMatch && !isSelectionTinted,
          [CELL_TINTS.searchMatch]: isSearchMatch && !isActiveSearchMatch && !isSelectionTinted,
          [CELL_TINTS.darkActiveSearchMatch]: isActiveSearchMatch,
          [CELL_TINTS.darkSearchMatch]: isSearchMatch && !isActiveSearchMatch,
          "cursor-default": !isEditing,
          "pointer-coarse:text-base": isEditing,
          "**:data-[slot=data-grid-cell-content]:not-[[contenteditable=true]]:block **:data-[slot=data-grid-cell-content]:not-[[contenteditable=true]]:truncate":
            rowHeight === "short",
          "**:data-[slot=data-grid-cell-content]:not-[[contenteditable=true]]:line-clamp-2": rowHeight === "medium",
          "**:data-[slot=data-grid-cell-content]:not-[[contenteditable=true]]:line-clamp-3": rowHeight === "tall",
          "**:data-[slot=data-grid-cell-content]:not-[[contenteditable=true]]:line-clamp-4": rowHeight === "extra-tall"
        },
        className
      )}
      style={{
        ...getCellLayoutStyle({
          width,
          pinned,
          pinnedOffset
        }),
        ...(presence !== null && !isFocused ? ({ "--tw-ring-color": presence.color } as React.CSSProperties) : null),
        ...style
      }}
      onKeyDown={onKeyDown}
    />
  )
}

// A cell's row and column as one key that reads back to exactly the two ids, whatever they hold: the row id's length
// comes first, so a separator inside an id cannot move the split (`getCellKey` joins them with a separator).
const cellPairKey: {
  (columnId: string): (rowId: string) => string
  (rowId: string, columnId: string): string
} = dual(2, (rowId: string, columnId: string): string => `${rowId.length}:${rowId}${columnId}`)

function cellPairOf(key: string) {
  const colon = O.getOrElse(Str.indexOf(":")(key), () => -1)
  const rowEnd = colon + 1 + Number(Str.slice(0, colon)(key))
  return { rowId: Str.slice(colon + 1, rowEnd)(key), columnId: Str.slice(rowEnd)(key) }
}

// The value of each cell of a table on screen, as an atom that subscribes to the table's cell while something reads it
// and lets go with its finalizer: one family per table, keyed by the cell's row and column, as upstream's subscription
// was keyed by the table, the row and the column.
const cellValues = new WeakMap<object, (pairKey: string) => Atom.Atom<unknown>>()

const cellValueOf: {
  (
    rowId: string,
    columnId: string
  ): <TData extends RowData>(table: Cell<DataGridFeatures, TData>["table"]) => Atom.Atom<unknown>
  <TData extends RowData>(
    table: Cell<DataGridFeatures, TData>["table"],
    rowId: string,
    columnId: string
  ): Atom.Atom<unknown>
} = dual(
  3,
  <TData extends RowData>(
    table: Cell<DataGridFeatures, TData>["table"],
    rowId: string,
    columnId: string
  ): Atom.Atom<unknown> => {
    let family = cellValues.get(table)
    if (family === undefined) {
      family = Atom.family((pairKey: string) => {
        const position = cellPairOf(pairKey)
        const read = () => table.getRowModel().rowsById[position.rowId]?.getValue(position.columnId)
        return Atom.readable((get) => {
          get.addFinalizer(table.subscribeCell(position.rowId, position.columnId, () => get.setSelf(read())))
          return read()
        })
      })
      cellValues.set(table, family)
    }
    return family(cellPairKey(rowId, columnId))
  }
)

/**
 * Read the current value of a cell in the grid.
 *
 * @category getters
 */
export function useCellValue<TData extends RowData>(cell: Cell<DataGridFeatures, TData>) {
  // Read to draw the cell again when its value changes; the value drawn is the cell's own, as upstream's snapshot was.
  useAtomValue(cellValueOf(cell.table, cell.row.id, cell.column.id))
  return cell.getValue()
}
