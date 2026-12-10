/**
 * Today's View list (`data-table-view-options.tsx`), carried over the table's own view: every column that can be
 * hidden, in the table's order, ticked while shown, searched by its name; after them, apart, the coverage line's
 * switch and the headings' type icons' switch. Given a reorder, each column also has a grip, made of the sort list's
 * parts, that moves it in the list and so in the table: not drawn until its item is hovered, so the list reads as today's when it opens. The grips are no
 * Tab stop: the list keeps today's one stop, its search box, and the arrows through the options; Ctrl+Up and Ctrl+Down
 * move the highlighted column a place. A column moves only within its run (pinned, not pinned), and each move, or
 * a refusal, is said by the column's label in a live region. Once a column was moved, pinned or sized, the list ends
 * with "Reset columns", apart, drawn as the faceted list's own footer action (Clear filters) is; at rest it is not
 * there, and the list is today's. Chosen, it empties the search, leaves the first column highlighted and says the reset
 * in the live region. A search ranks the list as today's does; emptied, the list is in the table's order again.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import { GripVertical, Settings2 } from "lucide-react"
import type * as React from "react"

import type { ColumnRun } from "@beep/table-schema/TableView"

import { Button } from "@inventory/ui/components/button"
import { useDirection } from "@inventory/ui/components/direction"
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
import { Sortable, SortableContent, SortableItem, SortableItemHandle } from "@inventory/ui/components/sortable"

import { columnWords } from "./ColumnWords.data.ts"
import { movingSentence, reorderSentence } from "./ColumnWords.rules.ts"
import { stepInList } from "./TableView.rules.ts"
import { viewListSaid, viewListSearch } from "./ViewList.atoms.ts"
import { rankedBySearch } from "./ViewList.rules.ts"

/**
 * One column the View list offers.
 *
 * @category models
 */
export interface ViewColumn {
  readonly id: string
  readonly label: string
  readonly shown: boolean
  /** The run it moves within: a column moves only among the columns of its own run. */
  readonly run: ColumnRun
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
  readonly onReorder: O.Option<(order: ReadonlyArray<string>) => void>
  /** The coverage line under the headings: its words, whether it is on, and its switch; none offers no switch. */
  readonly coverage: O.Option<{
    readonly label: string
    readonly on: boolean
    readonly onSwitch: () => void
  }>
  /** The headings' type icons: its words, whether they are on, and its switch, under Coverage; none offers none. */
  readonly typeIcons: O.Option<{
    readonly label: string
    readonly on: boolean
    readonly onSwitch: () => void
  }>
  /** "Reset columns": the table's defined order, widths and pins; none offers no entry (nothing was moved, pinned or sized). */
  readonly onReset: O.Option<() => void>
  /** Today's word overrides. */
  readonly labels?: {
    readonly view: string
    readonly trigger: string
    readonly dialog: string
    readonly search: string
    readonly empty: string
    readonly reset: string
  }
}

const english = {
  view: "View",
  trigger: "View columns",
  dialog: "Columns",
  search: "Search columns...",
  empty: "No columns found.",
  reset: "Reset columns"
}

// The switch's value and the reset's in the list: no column's name is written this way.
const coverageValue = "\u0000coverage"
const typeIconsValue = "\u0000typeIcons"
const resetValue = "\u0000reset"

// The keys a grip keeps from the list around it: the list would otherwise move its highlight or tick its item. The
// grip's own reorder hears them on the grip itself, so they stop there and are never marked handled (the reorder
// would leave a handled key alone). A grip is no Tab stop, but a click focuses it, and Space then lifts its column.
const gripKeys: ReadonlyArray<string> = [
  " ",
  "Enter",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Escape",
  "Home",
  "End"
]

const keepFromList = (event: React.KeyboardEvent<HTMLButtonElement>) => {
  if (A.contains(gripKeys, event.key)) event.stopPropagation()
}

// Escape on a lifted column puts it back and leaves the list open: only the drag hears it.
const liftedOn = (event: Event | undefined): boolean =>
  P.isNotUndefined(event) && event.target instanceof HTMLElement && event.target.hasAttribute("data-dragging")

// A column's label and its place among the listed columns, by its id.
interface ColumnPlace {
  readonly label: string
  readonly place: number
  readonly of: number
}

const placeOf: {
  (id: string): (columns: ReadonlyArray<ViewColumn>) => O.Option<ColumnPlace>
  (columns: ReadonlyArray<ViewColumn>, id: string): O.Option<ColumnPlace>
} = dual(2, (columns: ReadonlyArray<ViewColumn>, id: string): O.Option<ColumnPlace> =>
  A.findFirst(columns, (column, index) =>
    column.id === id ? O.some({ label: column.label, place: index + 1, of: columns.length }) : O.none()
  )
)

// The whole list's order once one run is drawn in its new order: the run's columns sit together in the list, so its
// places are refilled with the run as it now reads and every other column keeps its place.
const reorderedBy = ({
  columns,
  run,
  next
}: {
  readonly columns: ReadonlyArray<ViewColumn>
  readonly run: ReadonlyArray<ViewColumn>
  readonly next: ReadonlyArray<ViewColumn>
}): ReadonlyArray<string> => {
  const start = O.flatMap(A.head(run), (first) => A.findFirstIndex(columns, (column) => column.id === first.id))
  return A.map(columns, (column, index) =>
    start.pipe(
      O.flatMap((first) => A.get(next, index - first)),
      O.match({ onNone: () => column.id, onSome: (moved) => moved.id })
    )
  )
}

// The listed columns cut into their runs, in order: each run is its own sortable, so a drag never leaves its run.
const runsOf = (columns: ReadonlyArray<ViewColumn>): ReadonlyArray<A.NonEmptyReadonlyArray<ViewColumn>> =>
  A.fromIterable(Iterable.groupWith(columns, (first, next) => first.run === next.run && next.run !== "Held"))

// One run of columns with a grip each: dragged, or lifted with Space and moved with the arrows, a column moves in the
// run and the list's new order is handed up once it lands; the grip is beside its item, so a click on it ticks nothing.
// The reorder says each step itself, by the column's label and its place in the run (the list's own words, with the
// place in the whole list, wait on the sortable taking a message of its own).
const ReorderedRun = (props: {
  readonly run: ReadonlyArray<ViewColumn>
  readonly columns: ReadonlyArray<ViewColumn>
  readonly onReorder: (order: ReadonlyArray<string>) => void
}) => (
  <Sortable<ViewColumn>
    value={A.fromIterable(props.run)}
    getItemValue={(column: ViewColumn) => column.id}
    onValueChange={(next) => props.onReorder(reorderedBy({ columns: props.columns, run: props.run, next }))}
  >
    {/* A group of the list's options: the run sits in a listbox, where a list of list items would be out of place. */}
    <SortableContent render={<div role="group" />}>
      {A.map(props.run, (column) => (
        // The grip sits beside the item, not in it: the item takes the pointer for its list, and an option holds
        // no button. The item is today's, so the list reads as today's.
        <SortableItem key={column.id} value={column.id} className="group/reorder relative">
          <FacetedItem value={column.id} label={column.label} data-column={column.id}>
            <bdi className="truncate">{column.label}</bdi>
            <FacetedItemIndicator />
          </FacetedItem>
          {column.run === "Held" ? null : (
            <SortableItemHandle
              aria-label={reorderSentence(column.label)}
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  look="handle"
                  tabIndex={-1}
                  className="absolute end-7 top-1/2 -translate-y-1/2"
                  onKeyDown={keepFromList}
                />
              }
            >
              <GripVertical />
            </SortableItemHandle>
          )}
        </SortableItem>
      ))}
    </SortableContent>
  </Sortable>
)

const ReorderedColumns = (props: {
  readonly columns: ReadonlyArray<ViewColumn>
  readonly onReorder: (order: ReadonlyArray<string>) => void
}) => (
  <FacetedGroup>
    {A.map(runsOf(props.columns), (run) => (
      <ReorderedRun key={A.headNonEmpty(run).id} run={run} columns={props.columns} onReorder={props.onReorder} />
    ))}
  </FacetedGroup>
)

// The keys that move a column with Ctrl, and the places each moves it by.
const reorderSteps: R.ReadonlyRecord<string, -1 | 1> = { ArrowUp: -1, ArrowDown: 1 }

// Ctrl held without Alt, Meta or Shift.
const isCtrlAlone = (event: React.KeyboardEvent<HTMLInputElement>): boolean =>
  event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey

// Ctrl+Up and Ctrl+Down in the search box move the highlighted column a place within its run, or say why it stays.
const stepKey = ({
  event,
  columns,
  onReorder,
  say
}: {
  readonly event: React.KeyboardEvent<HTMLInputElement>
  readonly columns: ReadonlyArray<ViewColumn>
  readonly onReorder: (order: ReadonlyArray<string>) => void
  readonly say: (text: string) => void
}) => {
  const step = R.get(reorderSteps, event.key)
  if (!isCtrlAlone(event) || O.isNone(step)) return
  event.preventDefault()
  const highlighted = event.currentTarget
    .closest("[data-slot=select-content]")
    ?.querySelector("[data-slot=select-item][data-highlighted]")
  // The list highlights by an option's words; the option carries its column's id.
  const id = O.fromNullishOr(highlighted?.getAttribute("data-column"))
  const by = step.value
  id.pipe(
    O.flatMap((found) => A.findFirst(columns, (column) => column.id === found)),
    O.flatMap((column) => O.map(placeOf(columns, column.id), (at) => [column, at] as const)),
    O.map(([column, at]) =>
      O.match(stepInList(columns, column.id, by), {
        onNone: () =>
          // At the list's own end there is no why to give; elsewhere the column's run, or its being held, is it.
          say(
            !Num.between(at.place + by, { minimum: 1, maximum: at.of })
              ? movingSentence({ ...at, step: "stays" })
              : movingSentence({ ...at, step: "stays", why: column.run })
          ),
        onSome: (order) => {
          onReorder(order)
          say(movingSentence({ ...at, place: at.place + by, step: "moved" }))
        }
      })
    )
  )
}

// What the list ticks: each shown column, then each switch that is on.
const tickedOf = (props: DataTableViewOptionsProps) =>
  A.appendAll(
    A.map(
      A.filter(props.columns, (column) => column.shown),
      (column) => column.id
    ),
    A.getSomes([
      props.coverage.pipe(
        O.filter((found) => found.on),
        O.as(coverageValue)
      ),
      props.typeIcons.pipe(
        O.filter((found) => found.on),
        O.as(typeIconsValue)
      )
    ])
  )

// The columns, ticked while shown: today's list, or with a grip each when the columns can be reordered.
const DataTableViewOptionsColumns = (props: {
  readonly columns: ReadonlyArray<ViewColumn>
  readonly onReorder: O.Option<(order: ReadonlyArray<string>) => void>
}) =>
  O.match(props.onReorder, {
    onNone: () => (
      <FacetedGroup>
        {A.map(props.columns, (column) => (
          <FacetedItem key={column.id} value={column.id} label={column.label}>
            <bdi className="truncate">{column.label}</bdi>
            <FacetedItemIndicator />
          </FacetedItem>
        ))}
      </FacetedGroup>
    ),
    onSome: (onReorder) => <ReorderedColumns columns={props.columns} onReorder={onReorder} />
  })

// One switch of the list, ticked while on, where it is offered.
const DataTableViewOptionsSwitch = (props: {
  readonly value: string
  readonly toggle: DataTableViewOptionsProps["coverage"]
}) =>
  O.match(props.toggle, {
    onNone: () => null,
    onSome: (found) => (
      <FacetedItem value={props.value} label={found.label}>
        {found.label}
        <FacetedItemIndicator />
      </FacetedItem>
    )
  })

// The coverage line's switch and the type icons' switch, apart after the columns, where either is offered.
const DataTableViewOptionsSwitches = (props: {
  readonly coverage: DataTableViewOptionsProps["coverage"]
  readonly typeIcons: DataTableViewOptionsProps["typeIcons"]
}) =>
  O.isNone(props.coverage) && O.isNone(props.typeIcons) ? null : (
    <>
      <FacetedSeparator />
      <FacetedGroup>
        <DataTableViewOptionsSwitch value={coverageValue} toggle={props.coverage} />
        <DataTableViewOptionsSwitch value={typeIconsValue} toggle={props.typeIcons} />
      </FacetedGroup>
    </>
  )

// "Reset columns", where something was moved, pinned or sized: the list's footer action, composed as `FacetedClear`
// draws Clear filters: apart and centred. It is never ticked: the list's choice runs it (`chooseIn`).
const DataTableViewOptionsReset = (props: { readonly onReset: O.Option<() => void>; readonly label: string }) =>
  O.isNone(props.onReset) ? null : (
    <>
      <FacetedSeparator />
      <FacetedGroup>
        <FacetedItem value={resetValue} label={props.label} className="justify-center text-center">
          {props.label}
        </FacetedItem>
      </FacetedGroup>
    </>
  )

// What a tick or an untick in the list does: each value the list asks for or lets go of, against what it ticks, is a
// column shown or hidden, a switch turned, or the reset run. The reset empties the search, so the list it leaves shows
// every column with the first highlighted, and the live region says what happened.
const chooseIn =
  ({
    props,
    said
  }: {
    readonly props: DataTableViewOptionsProps
    readonly said: { readonly say: (text: string) => void; readonly setSearch: (text: string) => void }
  }) =>
  (next: unknown) => {
    if (!A.isArray(next)) return
    const ticked = tickedOf(props)
    const asked = A.filter(next, P.isString)
    const changed = A.appendAll(A.difference(asked, ticked), A.difference(ticked, asked))
    A.forEach(changed, (value) => {
      if (value === coverageValue) O.map(props.coverage, (found) => found.onSwitch())
      else if (value === typeIconsValue) O.map(props.typeIcons, (found) => found.onSwitch())
      else if (value === resetValue)
        O.map(props.onReset, (onReset) => {
          said.setSearch("")
          said.say(columnWords.reset)
          onReset()
        })
      else props.onToggle(value)
    })
  }

/**
 * The View button and its list of columns.
 *
 * @category constructors
 */
export const DataTableViewOptions = ({ labels: words = english, ...props }: DataTableViewOptionsProps) => {
  const dir = useDirection()
  const said = useAtomValue(viewListSaid)
  const say = useAtomSet(viewListSaid)
  const search = useAtomValue(viewListSearch)
  const setSearch = useAtomSet(viewListSearch)
  return (
    <Faceted
      multiple
      value={tickedOf(props)}
      onValueChange={chooseIn({ props, said: { say, setSearch } })}
      query={search}
      onQueryChange={(text) => setSearch(text)}
      onOpenChange={(open, details) => {
        if (!open && details.reason === "escape-key" && liftedOn(details.event)) {
          details.cancel()
          return
        }
        // Each opening starts with an empty search box, as the list did when it held its own.
        setSearch("")
      }}
    >
      <FacetedTrigger aria-label={words.trigger} render={<Button variant="outline" className="ms-auto" />}>
        <Settings2 className="text-muted-foreground" />
        {words.view}
      </FacetedTrigger>
      <FacetedContent aria-label={words.dialog} dir={dir} align="end" className="w-44">
        <FacetedInput
          placeholder={words.search}
          onKeyDown={(event) =>
            O.match(props.onReorder, {
              onNone: () => undefined,
              onSome: (onReorder) => stepKey({ event, columns: props.columns, onReorder, say })
            })
          }
        />
        {/* A search ranks the list by moving its options; emptying the box does not move them back, so the list is drawn
          afresh then, in the table's order, and the option next to a column is the one Ctrl+Up or Ctrl+Down steps past. */}
        <FacetedList key={rankedBySearch(search) ? "ranked" : "in-order"}>
          <FacetedEmpty>{words.empty}</FacetedEmpty>
          <DataTableViewOptionsColumns columns={props.columns} onReorder={props.onReorder} />
          <DataTableViewOptionsSwitches coverage={props.coverage} typeIcons={props.typeIcons} />
          <DataTableViewOptionsReset onReset={props.onReset} label={words.reset} />
        </FacetedList>
        <div aria-live="polite" className="sr-only">
          {said}
        </div>
      </FacetedContent>
    </Faceted>
  )
}
