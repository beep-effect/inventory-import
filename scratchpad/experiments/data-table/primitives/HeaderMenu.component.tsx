/**
 * A heading's menu: the column's label as a button with its sort mark, opening Sort ascending, Sort descending,
 * Remove sort and Filter…, the filter popup opening under the heading. A column that cannot be sorted offers Filter…
 * only.
 *
 * @packageDocumentation
 */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import type * as Atom from "effect/reactivity/Atom"

import { ArrowDown, ArrowUp } from "lucide-react"
import * as React from "react"

import { Button } from "@inventory/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from "@inventory/ui/components/dropdown-menu"
import { Popover, PopoverAnchor } from "@inventory/ui/components/popover"

import type { SortDirection } from "../core/Ordering/Ordering.model.ts"
import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { removeSortOf, sortOnly, sortPriority } from "../table/QueryEdit.rules.ts"
import type { ResolvedColumn } from "../table/Resolve.ts"
import type { TableQuery } from "../table/TableQuery.ts"
import type { QueryTable } from "./FilterBar.rules.ts"
import { FilterPopup } from "./FilterPopup.component.tsx"
import { held, keepFocus } from "./Focus.runtime.ts"
import { HeadingFilterScope, PopupState } from "./FilterPopup.atoms.ts"
import { HeadingItem, chipOfColumn, headingItems } from "./HeaderMenu.rules.ts"
import { queryWords } from "./QueryWords.data.ts"
import { sortedSentence } from "./QueryWords.rules.ts"
import { HeaderCell } from "./Table.component.tsx"

/**
 * What {@link SortIndicator} takes: where the column stands in the sort, and how many keys there are.
 *
 * @category models
 */
export interface SortIndicatorProps {
  readonly sorted: O.Option<{ readonly index: number; readonly direction: SortDirection }>
  readonly keys: number
}

/**
 * The sort mark beside a heading: an arrow up or down, its priority number when two or more columns sort, and the
 * same in words for a screen reader.
 *
 * @category components
 */
export const SortIndicator = (props: SortIndicatorProps) =>
  O.match(props.sorted, {
    onNone: () => null,
    onSome: ({ index, direction }) => (
      <span className="inline-flex items-center gap-0.5 text-foreground">
        {direction === "Asc" ? <ArrowUp aria-hidden /> : <ArrowDown aria-hidden />}
        {props.keys >= 2 ? (
          <span aria-hidden className="text-xs tabular-nums">
            {index + 1}
          </span>
        ) : null}
        <span className="sr-only">({sortedSentence({ direction, index, keys: props.keys })})</span>
      </span>
    )
  })

/**
 * What {@link HeaderMenu} takes: the column, the table and the query atom.
 *
 * @category models
 */
export interface HeaderMenuProps {
  readonly column: QueryTable["columns"][number]
  readonly query: Atom.Writable<TableQuery>
}

/**
 * The heading's menu and its filter popup; each heading has its own scope for whether the popup is open.
 *
 * @category components
 */
export const HeaderMenu = (props: HeaderMenuProps) => (
  <HeadingFilterScope.Provider>
    <Heading {...props} />
  </HeadingFilterScope.Provider>
)

const Heading = (props: HeaderMenuProps) => {
  const query = useAtomValue(props.query)
  const setQuery = useAtomSet(props.query)
  const openAtom = HeadingFilterScope.use()
  const popup = useAtomValue(openAtom)
  const setPopup = useAtomSet(openAtom)
  const open = PopupState.is.Open(popup)
  const heading = React.useRef<HTMLButtonElement>(null)
  const name = PropertyApiName.make(props.column.property.name)
  const sorted = sortPriority(query, name)
  const act = HeadingItem.match({
    SortAscending: () => setQuery((now) => sortOnly(now, name, "Asc")),
    SortDescending: () => setQuery((now) => sortOnly(now, name, "Desc")),
    RemoveSort: () => setQuery((now) => removeSortOf(now, name)),
    Filter: () => setPopup("Opening")
  })
  return (
    <Popover open={open} onOpenChange={(next) => setPopup(next ? "Open" : "Closed")}>
      <PopoverAnchor asChild>
        <span className="inline-flex">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button ref={heading} variant="ghost" size="sm">
                {props.column.label}
                <SortIndicator sorted={sorted} keys={query.orderBy.length} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              // Filter… opens the popup once the menu has closed, so the focus the menu gives back to the heading does
              // not close it at once; the popup then takes the focus.
              onCloseAutoFocus={(event) => {
                if (PopupState.is.Opening(popup)) {
                  event.preventDefault()
                  setPopup("Open")
                }
              }}
            >
              {A.flatMap(headingItems(props.column, sorted), (item) =>
                HeadingItem.is.Filter(item) && props.column.sortable
                  ? [<DropdownMenuSeparator key="separator" />, menuItem(item, act)]
                  : [menuItem(item, act)]
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
      </PopoverAnchor>
      {open ? (
        <FilterPopup
          column={props.column}
          editing={chipOfColumn(query, props.column)}
          query={props.query}
          // The popup opened from the menu, which has closed: the focus goes back to the heading (or, after Apply, to
          // the chip written), never to the page's body.
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            keepFocus([held(heading)])
          }}
        />
      ) : null}
    </Popover>
  )
}

const menuItem = (item: HeadingItem, act: (item: HeadingItem) => void) => (
  <DropdownMenuItem key={item} onSelect={() => act(item)}>
    {headingItemWords[item]}
  </DropdownMenuItem>
)

const headingItemWords: { readonly [K in HeadingItem]: string } = {
  SortAscending: queryWords.sortAscending,
  SortDescending: queryWords.sortDescending,
  RemoveSort: queryWords.removeSort,
  Filter: queryWords.filter
}

/**
 * A column's heading with its menu, for the grid's `head`: `aria-sort` on the heading of the sort's first key.
 *
 * @category components
 */
export const MenuHead = <Row,>(props: { readonly column: ResolvedColumn<Row>; readonly query: Atom.Writable<TableQuery> }) => {
  const query = useAtomValue(props.query)
  const first = O.filter(sortPriority(query, PropertyApiName.make(props.column.property.name)), ({ index }) => index === 0)
  return (
    <HeaderCell
      column={props.column}
      menu={<HeaderMenu column={props.column} query={props.query} />}
      {...O.match(first, {
        onNone: () => ({}),
        onSome: ({ direction }) => ({ sort: direction === "Asc" ? ("ascending" as const) : ("descending" as const) })
      })}
    />
  )
}
