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
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
  SortableOverlay
} from "@inventory/ui/components/sortable"

import { columnWords } from "./ColumnWords.data.ts"
import { movingSentence, reorderSentence } from "./ColumnWords.rules.ts"
import { attributeOf } from "./Dom.browser.ts"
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
  readonly onReorder?: (order: ReadonlyArray<string>) => void
  /** The coverage line under the headings: its words, whether it is on, and its switch; none offers no switch. */
  readonly coverage?: {
    readonly label: string
    readonly on: boolean
    readonly onSwitch: () => void
  }
  /** The headings' type icons: its words, whether they are on, and its switch, under Coverage; none offers none. */
  readonly typeIcons?: {
    readonly label: string
    readonly on: boolean
    readonly onSwitch: () => void
  }
  /** "Reset columns": the table's defined order, widths and pins; none offers no entry (nothing was moved, pinned or sized). */
  readonly onReset?: () => void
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

// The keys a grip keeps from the list around it: the list would otherwise move its highlight or tick its item. While
// a column is lifted they are marked handled, so the list leaves them and the drag (listening on the window) takes
// them; before, Space and Enter stop at the grip, since the drag starts only on a key nobody handled yet. A grip is no
// Tab stop, but a click focuses it, and Space then lifts its column.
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
  const lifted = event.currentTarget.hasAttribute("data-dragging")
  if (!A.contains(gripKeys, event.key)) return
  if (lifted || !(event.key === " " || event.key === "Enter")) event.preventDefault()
  else event.stopPropagation()
}

// Escape on a lifted column puts it back and leaves the list open: only the drag hears it.
const keepListOpen = (event: KeyboardEvent) => {
  if (event.target instanceof HTMLElement && event.target.hasAttribute("data-dragging")) event.preventDefault()
}

// A column's label and its place among the listed columns, by its id.
const placeOf: {
  (
    id: string
  ): (
    columns: ReadonlyArray<ViewColumn>
  ) => O.Option<{ readonly label: string; readonly place: number; readonly of: number }>
  (
    columns: ReadonlyArray<ViewColumn>,
    id: string
  ): O.Option<{ readonly label: string; readonly place: number; readonly of: number }>
} = dual(
  2,
  (
    columns: ReadonlyArray<ViewColumn>,
    id: string
  ): O.Option<{ readonly label: string; readonly place: number; readonly of: number }> =>
    O.map(
      A.findFirstIndex(columns, (column) => column.id === id),
      (index) => ({
        label: A.getUnsafe(columns, index).label,
        place: index + 1,
        of: columns.length
      })
    )
)

const sayOf: {
  (id: string, step: "lifted" | "over" | "dropped" | "putBack"): (columns: ReadonlyArray<ViewColumn>) => string
  (columns: ReadonlyArray<ViewColumn>, id: string, step: "lifted" | "over" | "dropped" | "putBack"): string
} = dual(3, (columns: ReadonlyArray<ViewColumn>, id: string, step: "lifted" | "over" | "dropped" | "putBack"): string =>
  O.match(placeOf(columns, id), { onNone: () => "", onSome: (at) => movingSentence({ ...at, step }) })
)

// The drag's words by the columns' labels and places in the whole list: dnd-kit's own say a column's id and count
// only the columns of the drag's own run.
const announcementsOf = (columns: ReadonlyArray<ViewColumn>) => ({
  onDragStart: ({ active }: { readonly active: { readonly id: string | number } }) =>
    sayOf(columns, String(active.id), "lifted"),
  // Over its own place (as a drag begins, right after it is picked up) nothing is said, so the pick-up's words stand.
  onDragOver: ({
    active,
    over
  }: {
    readonly active: { readonly id: string | number }
    readonly over: { readonly id: string | number } | null
  }) =>
    O.fromNullOr(over).pipe(
      O.filter((target) => target.id !== active.id),
      O.flatMap((target) => O.all([placeOf(columns, String(active.id)), placeOf(columns, String(target.id))])),
      O.match({
        onNone: () => undefined,
        onSome: ([moving, at]) => movingSentence({ label: moving.label, step: "over", place: at.place, of: at.of })
      })
    ),
  onDragEnd: ({
    active,
    over
  }: {
    readonly active: { readonly id: string | number }
    readonly over: { readonly id: string | number } | null
  }) =>
    O.match(O.fromNullOr(over), {
      onNone: () => sayOf(columns, String(active.id), "putBack"),
      onSome: (target) =>
        O.match(O.all([placeOf(columns, String(active.id)), placeOf(columns, String(target.id))]), {
          onNone: () => undefined,
          onSome: ([moving, at]) => movingSentence({ label: moving.label, step: "dropped", place: at.place, of: at.of })
        })
    }),
  onDragCancel: ({ active }: { readonly active: { readonly id: string | number } }) =>
    sayOf(columns, String(active.id), "putBack")
})

// The listed columns cut into their runs, in order: each run is its own sortable, so a drag never leaves its run.
const runsOf = (columns: ReadonlyArray<ViewColumn>): ReadonlyArray<ReadonlyArray<ViewColumn>> =>
  A.fromIterable(Iterable.groupWith(columns, (first, next) => first.run === next.run && next.run !== "Held"))

// One run of columns with a grip each: dragged, or lifted with Space and moved with the arrows, a column moves in the
// run and the list's new order is handed up; the grip is beside its item, so a click on it ticks nothing.
const ReorderedRun = (props: {
  readonly run: ReadonlyArray<ViewColumn>
  readonly columns: ReadonlyArray<ViewColumn>
  readonly onToggle: (id: string) => void
  readonly onReorder: (order: ReadonlyArray<string>) => void
}) => (
  <Sortable<ViewColumn>
    value={A.fromIterable(props.run)}
    getItemValue={(column: ViewColumn) => column.id}
    accessibility={{ announcements: announcementsOf(props.columns) }}
    // The move is read from the drop itself: the list's own hand-over skips a drag begun from the keyboard (the key
    // that lifts a column is marked handled by the drag, and the list reads that as a drag it must leave alone).
    onDragEnd={(event) => {
      const ids = A.map(props.columns, (column) => column.id)
      const from = A.findFirstIndex(ids, (id) => id === String(event.active.id))
      const to = O.flatMap(O.fromNullOr(event.over), (over) => A.findFirstIndex(ids, (id) => id === String(over.id)))
      const moved = O.flatMap(O.all([from, to]), ([start, end]) =>
        start === end ? O.none() : O.flatMap(A.get(ids, start), (id) => A.insertAt(A.remove(ids, start), end, id))
      )
      O.map(moved, props.onReorder)
    }}
  >
    <SortableContent withoutSlot>
      {A.map(props.run, (column) => (
        // The grip sits beside the item, not in it: the item takes the pointer for its list, and an option holds
        // no button. The item is today's, so the list reads as today's.
        <SortableItem key={column.id} value={column.id} className="group/reorder relative">
          <FacetedItem value={column.id} data-column={column.id} onSelect={() => props.onToggle(column.id)}>
            <bdi className="truncate">{column.label}</bdi>
            <FacetedItemIndicator />
          </FacetedItem>
          {column.run === "Held" ? null : (
            <SortableItemHandle aria-label={reorderSentence(column.label)} asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                look="handle"
                tabIndex={-1}
                className="absolute end-7 top-1/2 -translate-y-1/2"
                onKeyDown={keepFromList}
              >
                <GripVertical />
              </Button>
            </SortableItemHandle>
          )}
        </SortableItem>
      ))}
    </SortableContent>
    <SortableOverlay>
      <div className="h-7 w-40 rounded-md bg-primary/10" />
    </SortableOverlay>
  </Sortable>
)

const ReorderedColumns = (props: {
  readonly columns: ReadonlyArray<ViewColumn>
  readonly onToggle: (id: string) => void
  readonly onReorder: (order: ReadonlyArray<string>) => void
}) => (
  <FacetedGroup>
    {A.map(runsOf(props.columns), (run) => (
      <ReorderedRun
        key={A.getUnsafe(run, 0).id}
        run={run}
        columns={props.columns}
        onToggle={props.onToggle}
        onReorder={props.onReorder}
      />
    ))}
  </FacetedGroup>
)

// Ctrl+Up and Ctrl+Down in the search box move the highlighted column a place within its run, or say why it stays.
const stepKey: {
  (
    columns: ReadonlyArray<ViewColumn>,
    onReorder: (order: ReadonlyArray<string>) => void,
    say: (text: string) => void
  ): (event: React.KeyboardEvent<HTMLInputElement>) => void
  (
    event: React.KeyboardEvent<HTMLInputElement>,
    columns: ReadonlyArray<ViewColumn>,
    onReorder: (order: ReadonlyArray<string>) => void,
    say: (text: string) => void
  ): void
} = dual(
  4,
  (
    event: React.KeyboardEvent<HTMLInputElement>,
    columns: ReadonlyArray<ViewColumn>,
    onReorder: (order: ReadonlyArray<string>) => void,
    say: (text: string) => void
  ): void => {
    if (!event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
    event.preventDefault()
    // The list highlights by an option's words; the option carries its column's id.
    const id = O.fromNullOr(event.currentTarget.closest("[cmdk-root]")).pipe(
      O.flatMap((root) => O.fromNullOr(root.querySelector('[cmdk-item][aria-selected="true"]'))),
      O.flatMap((highlighted) => attributeOf(highlighted, "data-column"))
    )
    const by = event.key === "ArrowUp" ? -1 : 1
    O.flatMap(id, (highlighted) => A.findFirst(columns, (column) => column.id === highlighted)).pipe(
      O.flatMap((column) => O.map(placeOf(columns, column.id), (at) => [column, at] as const)),
      O.map(([column, at]) =>
        O.match(stepInList(columns, column.id, by), {
          onNone: () => {
            // At the list's own end there is no why to give; elsewhere the column's run, or its being held, is it.
            const target = at.place + by
            const outOfBounds = !Num.between(target, { minimum: 1, maximum: at.of })
            say(
              outOfBounds
                ? movingSentence({ ...at, step: "stays" })
                : movingSentence({ ...at, step: "stays", why: column.run })
            )
          },
          onSome: (order) => {
            onReorder(order)
            say(movingSentence({ ...at, place: at.place + by, step: "moved" }))
          }
        })
      )
    )
  }
)

// The values ticked in the list: the shown columns, then the coverage line and the type icons while on.
const tickedOf = (props: DataTableViewOptionsProps): ReadonlyArray<string> =>
  A.appendAll(
    A.map(
      A.filter(props.columns, (column) => column.shown),
      (column) => column.id
    ),
    A.appendAll(
      props.coverage?.on === true ? [coverageValue] : [],
      props.typeIcons?.on === true ? [typeIconsValue] : []
    )
  )

// The columns, ticked while shown: today's list, or with a grip each when the columns can be reordered.
const DataTableViewOptionsColumns = (props: {
  readonly columns: ReadonlyArray<ViewColumn>
  readonly onToggle: (id: string) => void
  readonly onReorder: ((order: ReadonlyArray<string>) => void) | undefined
}) =>
  O.match(O.fromUndefinedOr(props.onReorder), {
    onNone: () => (
      <FacetedGroup>
        {A.map(props.columns, (column) => (
          <FacetedItem key={column.id} value={column.id} onSelect={() => props.onToggle(column.id)}>
            <bdi className="truncate">{column.label}</bdi>
            <FacetedItemIndicator />
          </FacetedItem>
        ))}
      </FacetedGroup>
    ),
    onSome: (onReorder) => <ReorderedColumns columns={props.columns} onToggle={props.onToggle} onReorder={onReorder} />
  })

// One switch of the list, ticked while on, where it is offered.
const DataTableViewOptionsSwitch = (props: {
  readonly value: string
  readonly toggle: DataTableViewOptionsProps["coverage"]
}) =>
  O.match(O.fromUndefinedOr(props.toggle), {
    onNone: () => null,
    onSome: (found) => (
      <FacetedItem value={props.value} keywords={[found.label]} onSelect={found.onSwitch}>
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
  props.coverage === undefined && props.typeIcons === undefined ? null : (
    <>
      <FacetedSeparator />
      <FacetedGroup>
        <DataTableViewOptionsSwitch value={coverageValue} toggle={props.coverage} />
        <DataTableViewOptionsSwitch value={typeIconsValue} toggle={props.typeIcons} />
      </FacetedGroup>
    </>
  )

// "Reset columns", where something was moved, pinned or sized: the list's footer action, composed as `FacetedClear`
// draws Clear filters: apart, centred, and an action, so it says no ticked state.
const DataTableViewOptionsReset = (props: { readonly onReset: (() => void) | undefined; readonly label: string }) => {
  const say = useAtomSet(viewListSaid)
  const setSearch = useAtomSet(viewListSearch)
  return O.match(O.fromUndefinedOr(props.onReset), {
    onNone: () => null,
    onSome: (onReset) => (
      <>
        <FacetedSeparator />
        <FacetedGroup>
          <FacetedItem
            value={resetValue}
            keywords={[props.label]}
            // The entry leaves the list once the columns are back: the search is emptied, so the list shows every
            // column with the first highlighted, and the live region says what happened.
            onSelect={() => {
              setSearch("")
              say(columnWords.reset)
              onReset()
            }}
            aria-checked={undefined}
            className="justify-center text-center"
          >
            {props.label}
          </FacetedItem>
        </FacetedGroup>
      </>
    )
  })
}

/**
 * The View button and its list of columns.
 *
 * @category constructors
 */
export const DataTableViewOptions = (props: DataTableViewOptionsProps) => {
  const dir = useDirection()
  const said = useAtomValue(viewListSaid)
  const say = useAtomSet(viewListSaid)
  const search = useAtomValue(viewListSearch)
  const setSearch = useAtomSet(viewListSearch)
  const { labels: words = english } = props
  return (
    <Faceted
      multiple
      value={A.fromIterable(tickedOf(props))}
      // Each opening starts with an empty search box, as the list did when it held its own.
      onOpenChange={() => setSearch("")}
    >
      <FacetedTrigger asChild>
        <Button aria-label={words.trigger} variant="outline" className="ms-auto">
          <Settings2 className="text-muted-foreground" />
          {words.view}
        </Button>
      </FacetedTrigger>
      <FacetedContent aria-label={words.dialog} dir={dir} align="end" className="w-44" onEscapeKeyDown={keepListOpen}>
        <FacetedInput
          placeholder={words.search}
          value={search}
          onValueChange={setSearch}
          onKeyDown={(event) => {
            if (props.onReorder !== undefined) stepKey(event, props.columns, props.onReorder, say)
          }}
        />
        {/* A search ranks the list by moving its options; emptying the box does not move them back, so the list is drawn
          afresh then, in the table's order, and the option next to a column is the one Ctrl+Up or Ctrl+Down steps past. */}
        <FacetedList key={rankedBySearch(search) ? "ranked" : "in-order"}>
          <FacetedEmpty>{words.empty}</FacetedEmpty>
          <DataTableViewOptionsColumns columns={props.columns} onToggle={props.onToggle} onReorder={props.onReorder} />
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
