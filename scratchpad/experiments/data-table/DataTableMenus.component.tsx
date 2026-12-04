/**
 * The Items table's menus over the table's query: today's Sort and Filter menus in the toolbar, and a strip of today's
 * slider and calendar filters on the columns that take them (today's Items shows neither; the strip is here so the
 * two can be compared).
 */
import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { facetsShown, tableQuery } from "./DataTable.atoms.ts"
import { itemsFilterKinds, itemsFilterOrder, itemsRangeFilters } from "./DataTable.data.tsx"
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
import type { ItemRow } from "./source/ItemsSource.service.ts"
import type { ConditionKind } from "./table/Condition.ts"
import type { Facet } from "./table/Facet.ts"
import { FilterMenuRow } from "./table/FilterMenu.ts"
import type { RowDraft } from "./table/FilterMenu.rules.ts"
import { replaceRow, rowFrom } from "./table/FilterMenu.rules.ts"
import type { Metadata } from "./table/Metadata.ts"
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
import type { ResolvedColumn } from "./table/Resolve.ts"

interface ItemsTableShape {
  readonly metadata: Metadata<ItemRow>
  readonly columns: ReadonlyArray<ResolvedColumn<ItemRow>>
}

const columnNamed = (table: ItemsTableShape, name: string): O.Option<ResolvedColumn<ItemRow>> =>
  A.findFirst(table.columns, (column) => column.property.name === name)

// The facets the screen counted, or none yet.
const useFacets = (): ReadonlyArray<Facet> => AsyncResult.getOrElse(useAtomValue(facetsShown), () => [])

const facetOf = (facets: ReadonlyArray<Facet>, property: string, tag: Facet["_tag"]): O.Option<Facet> =>
  A.findFirst(facets, (facet) => facet.property === property && facet._tag === tag)

// A column's words for a value it holds, or the value as written.
const wordsFor = (column: ResolvedColumn<ItemRow>, value: unknown): string =>
  O.getOrElse(
    O.flatMap(column.words, (say) => say(value)),
    () => String(value)
  )

// The kind a column is read as: today's Items reads some as a list of values (`variant: "select"`).
const kindOf = (column: ResolvedColumn<ItemRow>): ConditionKind =>
  itemsFilterKinds[column.property.name] ?? conditionKindOf(column.property.definition)

// -----------------------------------------------------------------------------
// The sort menu
// -----------------------------------------------------------------------------

/**
 * Today's Sort menu over the query's sort keys.
 */
export const ItemsSortMenu = (props: { readonly table: ItemsTableShape }) => {
  const query = useAtomValue(tableQuery)
  const setQuery = useAtomSet(tableQuery)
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
const filterColumns = (table: ItemsTableShape, facets: ReadonlyArray<Facet>): ReadonlyArray<FilterMenuColumn> => {
  const ordered = A.appendAll(
    A.filterMap(itemsFilterOrder, (name) => Result.fromOption(columnNamed(table, name), () => undefined)),
    A.filter(table.columns, (column) => !A.contains(itemsFilterOrder, column.property.name))
  )
  return A.filterMap(ordered, (column) => {
    const kind = kindOf(column)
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
const ItemsFilterMenuRows = (props: { readonly table: ItemsTableShape }) => {
  const [state, setState] = useAtom(FilterMenuScope.use())
  const columns = filterColumns(props.table, useFacets())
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
export const ItemsFilterMenu = (props: { readonly table: ItemsTableShape }) => (
  <FilterMenuScope.Provider value={tableQuery}>
    <ItemsFilterMenuRows table={props.table} />
  </FilterMenuScope.Provider>
)

// -----------------------------------------------------------------------------
// The slider and the calendar
// -----------------------------------------------------------------------------

// A value of the column read from what the slider or calendar gives, as the query holds it.
const operand = (column: ResolvedColumn<ItemRow>, value: number | string): O.Option<ScalarValue> =>
  Result.getSuccess(operandOf(column, String(value)))

const ItemsSlider = (props: { readonly column: ResolvedColumn<ItemRow> }) => {
  const query = useAtomValue(tableQuery)
  const setQuery = useAtomSet(tableQuery)
  const property = PropertyApiName.make(props.column.property.name)
  const bounds = O.flatMap(facetOf(useFacets(), property, "Bounds"), (facet) =>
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

const ItemsCalendar = (props: { readonly column: ResolvedColumn<ItemRow> }) => {
  const query = useAtomValue(tableQuery)
  const setQuery = useAtomSet(tableQuery)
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
export const ItemsRangeStrip = (props: { readonly table: ItemsTableShape }) => (
  <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Range filters">
    {A.filterMap(itemsRangeFilters, (name) =>
      Result.fromOption(
        O.map(columnNamed(props.table, name), (column) =>
          kindOf(column) === "Date" ? (
            <ItemsCalendar key={name} column={column} />
          ) : (
            <ItemsSlider key={name} column={column} />
          )
        ),
        () => undefined
      )
    )}
  </div>
)
