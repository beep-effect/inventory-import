/**
 * The filter bar: a chip for each condition of the query's filter, each reopening its popup and each removable, the
 * one switch that joins them (all or any) once there are two, and Clear filters.
 *
 * @packageDocumentation
 */
import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import type * as Atom from "effect/reactivity/Atom"

import { X } from "lucide-react"

import { Badge } from "@inventory/ui/components/badge"
import { Button } from "@inventory/ui/components/button"
import { Popover, PopoverTrigger } from "@inventory/ui/components/popover"
import { ToggleGroup, ToggleGroupItem } from "@inventory/ui/components/toggle-group"

import * as React from "react"

import * as S from "effect/Schema"

import { Join } from "../table/Condition.ts"
import { clearFilters, joinOf, removeCondition, setJoin } from "../table/QueryEdit.rules.ts"
import type { TableQuery } from "../table/TableQuery.ts"
import type { Chip, QueryTable } from "./FilterBar.rules.ts"
import { chipsOf } from "./FilterBar.rules.ts"
import { FilterPopup } from "./FilterPopup.component.tsx"
import { focusSelectors, found, keepFocus } from "./Focus.runtime.ts"
import { queryWords } from "./QueryWords.data.ts"

/**
 * What a filter bar's parts take: the table and the query atom they read and write.
 *
 * @category models
 */
export interface FilterBarProps {
  readonly table: QueryTable
  readonly query: Atom.Writable<TableQuery>
}

const isJoin = S.is(Join)

/**
 * One chip: its sentence (a button that reopens the popup, or a plain badge for a filter it cannot edit) and a
 * remove button named for it.
 *
 * @category components
 */
export const FilterChip = (props: FilterBarProps & { readonly chip: Chip; readonly index: number }) => {
  const setQuery = useAtomSet(props.query)
  return (
    <div className="flex items-center rounded-md border">
      {O.match(props.chip.editing, {
        onNone: () => <Badge variant="outline">{props.chip.sentence}</Badge>,
        onSome: ({ column, condition }) => (
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" data-filter-chip={props.index}>
                {props.chip.sentence}
              </Button>
            </PopoverTrigger>
            <FilterPopup
              column={column}
              editing={O.some({ index: props.index, condition })}
              query={props.query}
            />
          </Popover>
        )
      })}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`${queryWords.removeFilter} ${props.chip.sentence}`}
        title={`${queryWords.removeFilter} ${props.chip.sentence}`}
        data-filter-remove={props.index}
        onClick={() => {
          setQuery((query) => removeCondition(query, props.index))
          // The chip that moves into this place, else the one before, else the search box.
          keepFocus([
            found({ selector: focusSelectors.removeChip(props.index) }),
            found({ selector: focusSelectors.removeChip(props.index - 1) }),
            found({ selector: focusSelectors.searchBox })
          ])
        }}
      >
        <X />
      </Button>
    </div>
  )
}

/**
 * The one switch that joins the chips: every one must match ("all"), or any one ("any").
 *
 * @category components
 */
export const JoinSwitch = (props: Pick<FilterBarProps, "query">) => {
  const query = useAtomValue(props.query)
  const setQuery = useAtomSet(props.query)
  const labelId = React.useId()
  return (
    <div className="flex items-center gap-2 text-sm">
      <span id={labelId} className="text-muted-foreground">
        {queryWords.showRowsThatMatch}
      </span>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        aria-labelledby={labelId}
        value={joinOf(query)}
        onValueChange={(value) => {
          if (isJoin(value)) setQuery((now) => setJoin(now, value))
        }}
      >
        <ToggleGroupItem value="And">{queryWords.all}</ToggleGroupItem>
        <ToggleGroupItem value="Or">{queryWords.any}</ToggleGroupItem>
      </ToggleGroup>
    </div>
  )
}

/**
 * The filter bar: the chips, the join switch with two or more, and Clear filters with one or more. Nothing with none.
 *
 * @category components
 */
export const FilterBar = (props: FilterBarProps) => {
  const query = useAtomValue(props.query)
  const setQuery = useAtomSet(props.query)
  const chips = chipsOf(props.table, query)
  return A.isReadonlyArrayEmpty(chips) ? null : (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
      {A.map(chips, (chip, index) => (
        // Keyed by place, so an edited chip keeps its button and its popup gives the focus back to it.
        <FilterChip key={index} {...props} chip={chip} index={index} />
      ))}
      {chips.length >= 2 ? <JoinSwitch query={props.query} /> : null}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          setQuery(clearFilters)
          keepFocus([found({ selector: focusSelectors.searchBox })])
        }}
      >
        {queryWords.clearFilters}
      </Button>
    </div>
  )
}
