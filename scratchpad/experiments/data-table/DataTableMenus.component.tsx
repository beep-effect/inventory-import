/**
 * A derived table's menus over its query and view: today's Sort and Filter menus in the toolbar, the Group menu after
 * them (an addition: today's Items groups nothing), and today's slider and
 * calendar filters on the columns that take them, placed after the quick filters (today's Items shows neither: they
 * are additions, after today's controls). The screen loads this module lazily, behind stand-ins of the same size, as
 * today's toolbar loads its menus.
 */
import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"

import { readerLocale } from "./primitives/ReaderLocale.atoms.ts"
import type { MenuBinding, MenuColumn } from "./DerivedTable.binding.ts"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import type { ScalarValue } from "@beep/table-schema/Value"
import { DataTableDateFilter } from "@inventory/data-table/DataTableDateFilter.component"
import type { FilterMenuColumn } from "@inventory/data-table/DataTableFilterMenu.component"
import { DataTableFilterMenu } from "@inventory/data-table/DataTableFilterMenu.component"
import { DataTableGroupMenu } from "@inventory/data-table/DataTableGroupMenu.component"
import { DataTableSliderFilter } from "@inventory/data-table/DataTableSliderFilter.component"
import type { SortMenuKey } from "@inventory/data-table/DataTableSortMenu.component"
import { DataTableSortMenu } from "@inventory/data-table/DataTableSortMenu.component"
import { FilterMenuScope } from "@inventory/data-table/FilterMenu.atoms"
import { operatorWord } from "@inventory/data-table/QueryWords.rules"
import { relativeWords } from "@inventory/data-table/RelativeWords.data"
import { ConditionKind } from "@beep/table-schema/Condition"
import { holdsInstants } from "@inventory/data-table/DayOnInstant.rules"
import { Facet } from "@beep/table-schema/Facet"
import { FilterMenuRow } from "@inventory/data-table/values/FilterMenuState.value"
import type { RowDraft } from "@inventory/data-table/values/FilterMenuState.value"
import { menuFields, replaceRow, rowFrom } from "@inventory/data-table/FilterMenu.rules"
import { groups } from "@inventory/data-table/Group.rules"
import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
import { groupRowsBy } from "@inventory/data-table/TableView.rules"
import type { TableView } from "@beep/table-schema/TableView"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import {
  chooseOrder,
  conditionKindOf,
  daysChosen,
  instantDaysChosen,
  operandOf,
  orderShown,
  rangeChosen,
  setDays,
  setInstantDays,
  setWithin,
  setOrderBy,
  setRangeOf,
  withinChosen
} from "@inventory/data-table/QueryEdit.rules"
import { RelativeRange } from "@beep/table-schema/RelativeRange"

const isRange = S.is(RelativeRange)

const columnNamed = (table: MenuBinding, name: string): O.Option<MenuColumn> =>
  A.findFirst(table.columns, (column) => column.property.name === name)

// The facets the screen counted, or none yet.
const useFacets = (table: MenuBinding): ReadonlyArray<Facet> =>
  AsyncResult.getOrElse(useAtomValue(table.facets), () => [])

const valuesOf = (facets: ReadonlyArray<Facet>, property: string) =>
  A.findFirst(A.filter(facets, Facet.guards.Values), (facet) => facet.property === property)

const boundsOf = (facets: ReadonlyArray<Facet>, property: string) =>
  A.findFirst(A.filter(facets, Facet.guards.Bounds), (facet) => facet.property === property)

// A column's words for a value it holds, or the value as written.
const wordsFor = (column: MenuColumn, value: unknown): string =>
  column.words.pipe(O.flatMap(say => say(value)), O.getOrElse(() => String(value)))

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
    orderShown(query, props.table.defaultOrder),
    (ordering): SortMenuKey => ({ id: ordering.property, direction: O.getOrElse(ordering.direction, () => "Asc") })
  )
  return (
    <DataTableSortMenu
      columns={columns}
      keys={keys}
      align="end"
      onChange={(next) =>
        setQuery(
          chooseOrder(
            query,
            A.map(next, (key) =>
              PropertyOrdering.make({ property: PropertyApiName.make(key.id), direction: O.some(key.direction) })
            ),
            props.table.defaultOrder
          )
        )
      }
      // As today's: Reset sorting goes back to the table's own order (Items: SKU ascending), none chosen.
      onReset={() => setQuery(setOrderBy(query, []))}
    />
  )
}

// -----------------------------------------------------------------------------
// The group menu
// -----------------------------------------------------------------------------

/**
 * The Group menu over the view's grouping: the columns that may group rows (never a list nor a group of fields), in
 * the table's order.
 */
export const GroupMenu = (props: {
  readonly columns: ReadonlyArray<Pick<ResolvedColumn<never>, "property" | "label" | "groupings">>
  readonly view: Atom.Writable<TableView>
}) => {
  const view = useAtomValue(props.view)
  const setView = useAtomSet(props.view)
  return (
    <DataTableGroupMenu
      columns={A.filterMap(props.columns, (column) =>
        groups(column) ? Result.succeed({ id: column.property.name, label: column.label }) : Result.failVoid
      )}
      keys={view.groupBy}
      align="end"
      onChange={(keys) => setView(groupRowsBy(view, A.map(keys, (key) => PropertyApiName.make(key))))}
    />
  )
}

// -----------------------------------------------------------------------------
// The filter menu
// -----------------------------------------------------------------------------

// The fields the menu offers, in the table's column order (`menuFields`), each comparison in today's words.
const filterColumns = (table: MenuBinding, facets: ReadonlyArray<Facet>): ReadonlyArray<FilterMenuColumn> =>
  A.filterMap(menuFields(table.columns, (column) => kindOf(table, column)), ({ column, kind, operators: offered }) => {
    const operators = A.filterMap(offered, (operator) =>
      operatorWord(kind, operator).pipe(O.map(label => ({ value: operator, label })), Result.fromOption(() => undefined))
    )
    if (!A.isReadonlyArrayNonEmpty(operators)) return Result.failVoid
    const options = O.match(valuesOf(facets, column.property.name), {
      onNone: () => [],
      onSome: (facet) =>
        A.map(facet.values, (entry) => ({
          value: String(entry.value),
          label: wordsFor(column, entry.value),
          count: entry.count
        }))
    })
    return Result.succeed({ id: column.property.name, label: column.label, kind, operators, options })
  })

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
  const locale = useAtomValue(readerLocale)
  return (
    <DataTableFilterMenu
      columns={columns}
      locale={locale}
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
      onChange={dual(2, (key: string, draft: RowDraft): void =>
        setState((now) => ({ ...now, rows: replaceRow(now.rows, rowOf(key, draft)) }))
      )}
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
  // Keyed by the table: another table's menu is a new scope over that table's query, never the first one's.
  <FilterMenuScope.Provider key={props.table.id} value={props.table.query}>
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
  const locale = useAtomValue(readerLocale)
  const bounds = O.flatMap(boundsOf(useFacets(props.table), property), (facet) =>
    O.flatMap(facet.min, (min) => O.map(facet.max, (max) => [Number(min), Number(max)] as const))
  )
  return (
    <DataTableSliderFilter
      title={props.column.label}
      locale={locale}
      unit={O.none()}
      bounds={bounds}
      value={O.map(rangeChosen(query, property), ([from, to]) => [Number(from), Number(to)] as const)}
      // An end that is not one of the column's values keeps the range set (the box is marked); only Clear removes it.
      onChange={(range) =>
        Result.match(setRangeOf(query, props.column, range), { onFailure: () => undefined, onSuccess: setQuery })
      }
      readable={(value) => Result.isSuccess(operandOf(props.column, String(value)))}
    />
  )
}

const RangeCalendar = (props: { readonly table: MenuBinding; readonly column: MenuColumn }) => {
  const query = useAtomValue(props.table.query)
  const setQuery = useAtomSet(props.table.query)
  const property = PropertyApiName.make(props.column.property.name)
  // A column of instants takes its days as the filter menu writes them there: from a day's start to the next's.
  const instants = holdsInstants(props.column)
  const locale = useAtomValue(readerLocale)
  return (
    <DataTableDateFilter
      title={props.column.label}
      locale={locale}
      multiple
      value={
        instants
          ? instantDaysChosen(query, property)
          : O.map(daysChosen(query, property), (days) => ({ from: String(days.from), to: O.map(days.to, String) }))
      }
      // Days picked replace a quick choice, and Clear clears both.
      onChange={(days) =>
        setQuery(
          instants
            ? setInstantDays(setWithin(query, property, O.none()), property, days)
            : setDays(
                setWithin(query, property, O.none()),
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
      quick={{
        label: relativeWords.group,
        options: A.map(RelativeRange.literals, (range) => ({ value: range, label: relativeWords.ranges[range] })),
        chosen: withinChosen(query, property),
        onChoose: (range) => setQuery(setWithin(query, property, O.filter(range, isRange)))
      }}
    />
  )
}

/**
 * Today's slider on each number column and today's calendar on each day column that take one, in the toolbar's group
 * after the quick filters.
 */
export const RangeStrip = (props: { readonly table: MenuBinding }) => (
  <>
    {A.filterMap(props.table.rangeFilters, (name) =>
      columnNamed(props.table, name).pipe(O.map(column => ConditionKind.is.Date(kindOf(props.table, column)) ? (<RangeCalendar key={name} table={props.table} column={column}/>) : (<RangeSlider key={name} table={props.table} column={column}/>)), Result.fromOption(() => undefined))
    )}
  </>
)
