/**
 * A derived table's menus over its query: today's Sort and Filter menus in the toolbar, and a strip of today's slider
 * and calendar filters on the columns that take them (today's Items shows neither; the strip is here so the two can be
 * compared). The screen loads this module lazily, behind stand-ins of the same size, as today's toolbar loads its menus.
 */
import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { MenuBinding, MenuColumn } from "./DerivedTable.binding.ts"
import { PropertyApiName } from "./core/Identifier/Identifier.model.ts"
import type { ScalarValue } from "./core/Value/Value.model.ts"
import { DataTableDateFilter } from "./primitives/DataTableDateFilter.component.tsx"
import type { FilterMenuColumn } from "./primitives/DataTableFilterMenu.component.tsx"
import { DataTableFilterMenu } from "./primitives/DataTableFilterMenu.component.tsx"
import { DataTableSliderFilter } from "./primitives/DataTableSliderFilter.component.tsx"
import type { SortMenuKey } from "./primitives/DataTableSortMenu.component.tsx"
import { DataTableSortMenu } from "./primitives/DataTableSortMenu.component.tsx"
import { FilterMenuScope } from "./primitives/FilterMenu.atoms.ts"
import { operatorWord } from "./primitives/QueryWords.data.ts"
import type { ConditionKind } from "./table/Condition.ts"
import type { Facet } from "./table/Facet.ts"
import { FilterMenuRow } from "./table/FilterMenu.ts"
import type { RowDraft } from "./table/FilterMenu.rules.ts"
import { replaceRow, rowFrom } from "./table/FilterMenu.rules.ts"
import { PropertyOrdering } from "./core/Ordering/Ordering.model.ts"
import {
  conditionKindOf,
  daysChosen,
  operandOf,
  operatorsAs,
  rangeChosen,
  setDays,
  setOrderBy,
  setRange
} from "./table/QueryEdit.rules.ts"

const columnNamed = (table: MenuBinding, name: string): O.Option<MenuColumn> =>
  A.findFirst(table.columns, (column) => column.property.name === name)

// The facets the screen counted, or none yet.
const useFacets = (table: MenuBinding): ReadonlyArray<Facet> =>
  AsyncResult.getOrElse(useAtomValue(table.facets), () => [])

const facetOf = (facets: ReadonlyArray<Facet>, property: string, tag: Facet["_tag"]): O.Option<Facet> =>
  A.findFirst(facets, (facet) => facet.property === property && facet._tag === tag)

// A column's words for a value it holds, or the value as written.
const wordsFor = (column: MenuColumn, value: unknown): string =>
  O.getOrElse(
    O.flatMap(column.words, (say) => say(value)),
    () => String(value)
  )

// The kind a column is read as: today's Items reads some as a list of values (`variant: "select"`).
const kindOf = (table: MenuBinding, column: MenuColumn): ConditionKind =>
  table.filterKinds[column.property.name] ?? conditionKindOf(column.property.definition)

// -----------------------------------------------------------------------------
// The sort menu
// -----------------------------------------------------------------------------

/**
 * Today's Sort menu over the query's sort keys.
 */
export const SortMenu = (props: { readonly table: MenuBinding }) => {
  const query = useAtomValue(props.table.query)
  const setQuery = useAtomSet(props.table.query)
  const columns = A.filterMap(props.table.columns, (column) =>
    column.sortable ? Result.succeed({ id: column.property.name, label: column.label }) : Result.failVoid
  )
  const keys = A.map(
    query.orderBy,
    (ordering): SortMenuKey => ({ id: ordering.property, direction: O.getOrElse(ordering.direction, () => "Asc") })
  )
  return (
    <DataTableSortMenu
      columns={columns}
      keys={keys}
      align="end"
      onChange={(next) =>
        setQuery(
          setOrderBy(
            query,
            A.map(next, (key) =>
              PropertyOrdering.make({ property: PropertyApiName.make(key.id), direction: O.some(key.direction) })
            )
          )
        )
      }
      // The experiment's query has no sort of its own to go back to: Reset leaves the rows in the file's order.
      onReset={() => setQuery(setOrderBy(query, []))}
    />
  )
}

// -----------------------------------------------------------------------------
// The filter menu
// -----------------------------------------------------------------------------

// The columns the menu offers: today's Items columns first in today's order, the additions after them.
const filterColumns = (table: MenuBinding, facets: ReadonlyArray<Facet>): ReadonlyArray<FilterMenuColumn> => {
  const ordered = A.appendAll(
    A.filterMap(table.filterOrder, (name) => Result.fromOption(columnNamed(table, name), () => undefined)),
    A.filter(table.columns, (column) => !A.contains(table.filterOrder, column.property.name))
  )
  return A.filterMap(ordered, (column) => {
    const kind = kindOf(table, column)
    const operators = A.filterMap(operatorsAs(column, kind), (operator) =>
      Result.fromOption(
        O.map(operatorWord(kind, operator), (label) => ({ value: operator, label })),
        () => undefined
      )
    )
    if (!A.isReadonlyArrayNonEmpty(operators)) return Result.failVoid
    const options = O.match(facetOf(facets, column.property.name, "Values"), {
      onNone: () => [],
      onSome: (facet) =>
        facet._tag === "Values"
          ? A.map(facet.values, (entry) => ({
              value: String(entry.value),
              label: wordsFor(column, entry.value),
              count: entry.count
            }))
          : []
    })
    return Result.succeed({ id: column.property.name, label: column.label, kind, operators, options })
  })
}

/**
 * Today's Filter menu over the query's conditions.
 */
const FilterMenuRows = (props: { readonly table: MenuBinding }) => {
  const [state, setState] = useAtom(FilterMenuScope.use())
  const columns = filterColumns(props.table, useFacets(props.table))
  const rowOf = (key: string, draft: RowDraft): FilterMenuRow =>
    O.match(columnNamed(props.table, draft.property), {
      onNone: () => FilterMenuRow.cases.Pending.make({ key, ...draft }),
      onSome: (column) => rowFrom(column, key, draft)
    })
  return (
    <DataTableFilterMenu
      columns={columns}
      rows={state.rows}
      join={state.join}
      align="end"
      onAdd={() =>
        O.match(A.head(columns), {
          onNone: () => undefined,
          onSome: (column) =>
            setState((now) => ({
              ...now,
              made: now.made + 1,
              rows: A.append(
                now.rows,
                rowOf(`row-${now.made}`, {
                  property: PropertyApiName.make(column.id),
                  operator: A.headNonEmpty(column.operators).value,
                  texts: []
                })
              )
            }))
        })
      }
      onChange={(key, draft) => setState((now) => ({ ...now, rows: replaceRow(now.rows, rowOf(key, draft)) }))}
      onRemove={(key) => setState((now) => ({ ...now, rows: A.filter(now.rows, (row) => row.key !== key) }))}
      onReorder={(rows) => setState((now) => ({ ...now, rows }))}
      onJoin={(join) => setState((now) => ({ ...now, join }))}
      onReset={() => setState((now) => ({ ...now, rows: [] }))}
    />
  )
}

/**
 * Today's Filter menu, scoped to the table's query.
 */
export const FilterMenu = (props: { readonly table: MenuBinding }) => (
  <FilterMenuScope.Provider value={props.table.query}>
    <FilterMenuRows table={props.table} />
  </FilterMenuScope.Provider>
)

// -----------------------------------------------------------------------------
// The slider and the calendar
// -----------------------------------------------------------------------------

// A value of the column read from what the slider or calendar gives, as the query holds it.
const operand = (column: MenuColumn, value: number | string): O.Option<ScalarValue> =>
  Result.getSuccess(operandOf(column, String(value)))

const RangeSlider = (props: { readonly table: MenuBinding; readonly column: MenuColumn }) => {
  const query = useAtomValue(props.table.query)
  const setQuery = useAtomSet(props.table.query)
  const property = PropertyApiName.make(props.column.property.name)
  const bounds = O.flatMap(facetOf(useFacets(props.table), property, "Bounds"), (facet) =>
    facet._tag === "Bounds"
      ? O.flatMap(facet.min, (min) => O.map(facet.max, (max) => [Number(min), Number(max)] as const))
      : O.none()
  )
  return (
    <DataTableSliderFilter
      title={props.column.label}
      unit={O.none()}
      bounds={bounds}
      value={O.map(rangeChosen(query, property), ([from, to]) => [Number(from), Number(to)] as const)}
      onChange={(range) =>
        setQuery(
          setRange(
            query,
            property,
            O.flatMap(range, ([from, to]) =>
              O.flatMap(operand(props.column, from), (start) =>
                O.map(operand(props.column, to), (end) => [start, end] as const)
              )
            )
          )
        )
      }
    />
  )
}

const RangeCalendar = (props: { readonly table: MenuBinding; readonly column: MenuColumn }) => {
  const query = useAtomValue(props.table.query)
  const setQuery = useAtomSet(props.table.query)
  const property = PropertyApiName.make(props.column.property.name)
  return (
    <DataTableDateFilter
      title={props.column.label}
      multiple
      value={O.map(daysChosen(query, property), (days) => ({ from: String(days.from), to: O.map(days.to, String) }))}
      onChange={(days) =>
        setQuery(
          setDays(
            query,
            property,
            O.flatMap(days, (chosen) =>
              O.map(operand(props.column, chosen.from), (from) => ({
                from,
                to: O.flatMap(chosen.to, (last) => operand(props.column, last))
              }))
            )
          )
        )
      }
    />
  )
}

/**
 * Today's slider on each number column and today's calendar on each day column that take one, in a labelled strip.
 */
export const RangeStrip = (props: { readonly table: MenuBinding }) => (
  <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Range filters">
    {A.filterMap(props.table.rangeFilters, (name) =>
      Result.fromOption(
        O.map(columnNamed(props.table, name), (column) =>
          kindOf(props.table, column) === "Date" ? (
            <RangeCalendar key={name} table={props.table} column={column} />
          ) : (
            <RangeSlider key={name} table={props.table} column={column} />
          )
        ),
        () => undefined
      )
    )}
  </div>
)
