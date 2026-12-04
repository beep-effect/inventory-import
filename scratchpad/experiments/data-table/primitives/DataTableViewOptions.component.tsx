/**
 * Today's View list (`data-table-view-options.tsx`), carried over the table's own view: every column that can be
 * hidden, in the table's order, ticked while shown, searched by its name; after them, apart, the coverage line's
 * switch. Given a reorder, each column also has a grip, made of the sort list's parts, that moves it in the list and
 * so in the table: not drawn until its item is hovered or the grip has focus, so the list reads as today's when it
 * opens. Space on a focused grip lifts it, Up and Down move it, Space drops it, Escape puts it back.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as O from "effect/Option"

import { GripVertical, Settings2 } from "lucide-react"
import type * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { useDirection } from "@inventory/ui/components/direction"
import { Sortable, SortableContent, SortableItem, SortableItemHandle, SortableOverlay } from "@inventory/ui/components/sortable"
import {
  Faceted,
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedItemIndicator,
  FacetedList,
  FacetedSeparator,
  FacetedTrigger
} from "@inventory/ui/components/faceted"

import { reorderSentence } from "./ColumnWords.rules.ts"

/**
 * One column the View list offers.
 *
 * @category models
 */
export interface ViewColumn {
  readonly id: string
  readonly label: string
  readonly shown: boolean
}

/**
 * What {@link DataTableViewOptions} takes.
 *
 * @category models
 */
export interface DataTableViewOptionsProps {
  readonly columns: ReadonlyArray<ViewColumn>
  readonly onToggle: (id: string) => void
  /** The listed columns in a new order, as a grip's drag or keys leave them; none offers no grip. */
  readonly onReorder?: (order: ReadonlyArray<string>) => void
  /** The coverage line under the headings: its words, whether it is on, and its switch; none offers no switch. */
  readonly coverage?: {
    readonly label: string
    readonly on: boolean
    readonly onSwitch: () => void
  }
  /** Today's word overrides. */
  readonly labels?: {
    readonly view: string
    readonly trigger: string
    readonly dialog: string
    readonly search: string
    readonly empty: string
  }
}

const english = {
  view: "View",
  trigger: "View columns",
  dialog: "Columns",
  search: "Search columns...",
  empty: "No columns found."
}

// The switch's value in the list: no column's name is written this way.
const coverageValue = "\u0000coverage"

// The keys a grip keeps from the list around it: the list would otherwise move its highlight or tick its item. While
// a column is lifted they are marked handled, so the list leaves them and the drag (listening on the window) takes
// them; before, Space and Enter stop at the grip, since the drag starts only on a key nobody handled yet.
const gripKeys: ReadonlyArray<string> = [" ", "Enter", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Escape", "Home", "End"]

const keepFromList = (event: React.KeyboardEvent<HTMLButtonElement>) => {
  const lifted = event.currentTarget.hasAttribute("data-dragging")
  if (!A.contains(gripKeys, event.key)) return
  if (lifted || !(event.key === " " || event.key === "Enter")) event.preventDefault()
  else event.stopPropagation()
}

// Escape on a lifted column puts it back and leaves the list open: only the drag hears it.
const keepListOpen = (event: KeyboardEvent) => {
  if (event.target instanceof HTMLElement && event.target.hasAttribute("data-dragging")) event.preventDefault()
}

// The columns with a grip each: dragged, or lifted with Space and moved with the arrows, a column moves in the list and
// the new order is handed up; the grip is beside its item, so a click on it ticks nothing.
const ReorderedColumns = (props: {
  readonly columns: ReadonlyArray<ViewColumn>
  readonly onToggle: (id: string) => void
  readonly onReorder: (order: ReadonlyArray<string>) => void
}) => (
  <Sortable<ViewColumn>
    value={A.fromIterable(props.columns)}
    getItemValue={(column: ViewColumn) => column.id}
    // The move is read from the drop itself: the list's own hand-over skips a drag begun from the keyboard (the key
    // that lifts a column is marked handled by the drag, and the list reads that as a drag it must leave alone).
    onDragEnd={(event) => {
      const ids = A.map(props.columns, (column) => column.id)
      const from = A.findFirstIndex(ids, (id) => id === String(event.active.id))
      const to = A.findFirstIndex(ids, (id) => event.over !== null && id === String(event.over.id))
      const moved = O.flatMap(O.all([from, to]), ([start, end]) =>
        start === end
          ? O.none()
          : O.flatMap(A.get(ids, start), (id) => A.insertAt(A.remove(ids, start), end, id))
      )
      O.map(moved, props.onReorder)
    }}
  >
    <SortableContent asChild>
      <FacetedGroup>
        {A.map(props.columns, (column) => (
          // The grip sits beside the item, not in it: the item takes the pointer for its list, and an option holds
          // no button. The item is today's, so the list reads as today's.
          <SortableItem key={column.id} value={column.id} className="group/reorder relative">
            <FacetedItem value={column.id} onSelect={() => props.onToggle(column.id)}>
              <bdi className="truncate">{column.label}</bdi>
              <FacetedItemIndicator />
            </FacetedItem>
            <SortableItemHandle aria-label={reorderSentence(column.label)} asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                className="absolute end-7 top-1/2 -translate-y-1/2 opacity-0 group-hover/reorder:opacity-100 focus-visible:opacity-100 data-dragging:opacity-100"
                onKeyDown={keepFromList}
              >
                <GripVertical />
              </Button>
            </SortableItemHandle>
          </SortableItem>
        ))}
      </FacetedGroup>
    </SortableContent>
    <SortableOverlay>
      <div className="h-7 w-40 rounded-md bg-primary/10" />
    </SortableOverlay>
  </Sortable>
)

/**
 * The View button and its list of columns.
 *
 * @category components
 */
export const DataTableViewOptions = (props: DataTableViewOptionsProps) => {
  const dir = useDirection()
  const words = props.labels ?? english
  const coverage = props.coverage
  const shown = A.map(
    A.filter(props.columns, (column) => column.shown),
    (column) => column.id
  )
  return (
  <Faceted multiple value={coverage?.on === true ? A.append(shown, coverageValue) : shown}>
    <FacetedTrigger asChild>
      <Button aria-label={words.trigger} variant="outline" className="ms-auto">
        <Settings2 className="text-muted-foreground" />
        {words.view}
      </Button>
    </FacetedTrigger>
    <FacetedContent aria-label={words.dialog} dir={dir} align="end" className="w-44" onEscapeKeyDown={keepListOpen}>
      <FacetedInput placeholder={words.search} />
      <FacetedList>
        <FacetedEmpty>{words.empty}</FacetedEmpty>
        {props.onReorder === undefined ? (
          <FacetedGroup>
            {A.map(props.columns, (column) => (
              <FacetedItem key={column.id} value={column.id} onSelect={() => props.onToggle(column.id)}>
                <bdi className="truncate">{column.label}</bdi>
                <FacetedItemIndicator />
              </FacetedItem>
            ))}
          </FacetedGroup>
        ) : (
          <ReorderedColumns columns={props.columns} onToggle={props.onToggle} onReorder={props.onReorder} />
        )}
        {coverage === undefined ? null : (
          <>
            <FacetedSeparator />
            <FacetedGroup>
              <FacetedItem value={coverageValue} keywords={[coverage.label]} onSelect={coverage.onSwitch}>
                {coverage.label}
                <FacetedItemIndicator />
              </FacetedItem>
            </FacetedGroup>
          </>
        )}
      </FacetedList>
    </FacetedContent>
  </Faceted>
  )
}
