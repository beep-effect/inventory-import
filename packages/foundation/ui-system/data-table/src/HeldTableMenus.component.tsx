/**
 * A held table's menus over its query and view: the Sort and Filter menus in the toolbar, the Group menu after them,
 * and the slider and calendar filters on the columns that take them, placed after the quick filters.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"

import { ConditionKind } from "@beep/table-schema/Condition"
import { Facet } from "@beep/table-schema/Facet"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import { RelativeRange } from "@beep/table-schema/RelativeRange"
import type { TableView } from "@beep/table-schema/TableView"
import type { ScalarValue } from "@beep/table-schema/Value"

import { DataTableDateFilter } from "./DataTableDateFilter.component.tsx"
import type { FilterMenuColumn } from "./DataTableFilterMenu.component.tsx"
import { DataTableFilterMenu } from "./DataTableFilterMenu.component.tsx"
import { DataTableGroupMenu } from "./DataTableGroupMenu.component.tsx"
import { DataTableSliderFilter } from "./DataTableSliderFilter.component.tsx"
import type { SortMenuKey } from "./DataTableSortMenu.component.tsx"
import { DataTableSortMenu } from "./DataTableSortMenu.component.tsx"
import { holdsInstants } from "./DayOnInstant.rules.ts"
import { FilterMenuScope } from "./FilterMenu.atoms.ts"
import { menuFields, replaceRow, rowFrom } from "./FilterMenu.rules.ts"
import { groups } from "./Group.rules.ts"
import type { MenuBinding, MenuColumn } from "./HeldTable.rules.ts"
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
  setOrderBy,
  setRangeOf,
  setWithin,
  withinChosen
} from "./QueryEdit.rules.ts"
import { operatorWord } from "./QueryWords.rules.ts"
import { relativeWords } from "./RelativeWords.data.ts"
import type { ResolvedColumn } from "./Resolve.rules.ts"
import { saidOf } from "./Said.rules.ts"
import { groupRowsBy } from "./TableView.rules.ts"
import type { RowDraft } from "./values/FilterMenuState.value.ts"
import { FilterMenuRow } from "./values/FilterMenuState.value.ts"

const isRange = S.is(RelativeRange)

// The column of the table by its property's name.
const columnNamed: {
  (name: string): (table: MenuBinding) => O.Option<MenuColumn>
  (table: MenuBinding, name: string): O.Option<MenuColumn>
} = dual(2, (table: MenuBinding, name: string): O.Option<MenuColumn> =>
  A.findFirst(table.columns, (column) => column.property.name === name)
)

// The facet of a property the screen counted, of the kind asked: none until the facets are counted.
const facetOf: {
  <F extends Facet>(
    property: string,
    guard: (facet: Facet) => facet is F
  ): (facets: AsyncResult.AsyncResult<ReadonlyArray<Facet>, unknown>) => O.Option<F>
  <F extends Facet>(
    facets: AsyncResult.AsyncResult<ReadonlyArray<Facet>, unknown>,
    property: string,
    guard: (facet: Facet) => facet is F
  ): O.Option<F>
} = dual(
  3,
  <F extends Facet>(
    facets: AsyncResult.AsyncResult<ReadonlyArray<Facet>, unknown>,
    property: string,
    guard: (facet: Facet) => facet is F
  ): O.Option<F> =>
    facets.pipe(
      AsyncResult.value,
      O.flatMap((counted) => A.findFirst(counted, (facet): facet is F => guard(facet) && facet.property === property))
    )
)

// The kind a column is read as: the table's own choice for it, else its data type's.
const kindOf: {
  (column: MenuColumn): (table: MenuBinding) => ConditionKind
  (table: MenuBinding, column: MenuColumn): ConditionKind
} = dual(2, (table: MenuBinding, column: MenuColumn): ConditionKind =>
  O.match(R.get(table.filterKinds, column.property.name), {
    onNone: () => conditionKindOf(column.property.definition),
    onSome: ConditionKind.make
  })
)

/**
 * What {@link HeldTableMenusSort} takes: the table whose query it orders.
 *
 * @category models
 */
export interface HeldTableMenusSortProps {
  readonly table: MenuBinding
}

/**
 * The Sort menu over the query's sort keys.
 *
 * **Details**
 *
 * Reset sorting goes back to the table's own order, none chosen.
 *
 * @category constructors
 */
export const HeldTableMenusSort = (props: HeldTableMenusSortProps) => {
  const query = useAtomValue(props.table.query)
  const setQuery = useAtomSet(props.table.query)
  const columns = A.filterMap(props.table.columns, (column) =>
    column.sortable ? Result.succeed({ id: column.property.name, label: column.label }) : Result.failVoid
  )
  const keys = A.map(orderShown(query, props.table.defaultOrder), (ordering): SortMenuKey => ({
    id: ordering.property,
    direction: O.contains(ordering.direction, "Desc") ? "Desc" : "Asc"
  }))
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
      onReset={() => setQuery(setOrderBy(query, []))}
    />
  )
}

/**
 * What {@link HeldTableMenusGroup} takes: the columns in the table's order and the view it groups.
 *
 * @category models
 */
export interface HeldTableMenusGroupProps {
  readonly columns: ReadonlyArray<Pick<ResolvedColumn<never>, "property" | "label" | "groupings">>
  readonly view: Atom.Writable<TableView>
}

/**
 * The Group menu over the view's grouping.
 *
 * **Details**
 *
 * It offers the columns that may group rows (never a list nor a group of fields), in the table's order.
 *
 * @category constructors
 */
export const HeldTableMenusGroup = (props: HeldTableMenusGroupProps) => {
  const view = useAtomValue(props.view)
  const setView = useAtomSet(props.view)
  return (
    <DataTableGroupMenu
      columns={A.filterMap(props.columns, (column) =>
        groups(column) ? Result.succeed({ id: column.property.name, label: column.label }) : Result.failVoid
      )}
      keys={view.groupBy}
      align="end"
      onChange={(keys) =>
        setView(
          groupRowsBy(
            view,
            A.map(keys, (key) => PropertyApiName.make(key))
          )
        )
      }
    />
  )
}

// The fields the menu offers, in the table's column order (`menuFields`), each comparison in its words, and each
// value the facets counted.
const filterColumns: {
  (
    facets: AsyncResult.AsyncResult<ReadonlyArray<Facet>, unknown>
  ): (table: MenuBinding) => ReadonlyArray<FilterMenuColumn>
  (table: MenuBinding, facets: AsyncResult.AsyncResult<ReadonlyArray<Facet>, unknown>): ReadonlyArray<FilterMenuColumn>
} = dual(
  2,
  (
    table: MenuBinding,
    facets: AsyncResult.AsyncResult<ReadonlyArray<Facet>, unknown>
  ): ReadonlyArray<FilterMenuColumn> =>
    A.filterMap(
      menuFields(table.columns, (column) => R.get(table.filterKinds, column.property.name)),
      ({ column, kind, operators: offered }) => {
        const operators = A.filterMap(offered, (operator) =>
          operatorWord(kind, operator).pipe(
            O.map((label) => ({ value: operator, label })),
            Result.fromOption(() => undefined)
          )
        )
        if (!A.isReadonlyArrayNonEmpty(operators)) return Result.failVoid
        const options = facetOf(facets, column.property.name, Facet.guards.Values).pipe(
          O.match({
            onNone: () => [],
            onSome: (facet) =>
              A.map(facet.values, (entry) => ({
                value: String(entry.value),
                label: saidOf(column, entry.value).text,
                count: entry.count
              }))
          })
        )
        return Result.succeed({ id: column.property.name, label: column.label, kind, operators, options })
      }
    )
)

// The Filter menu's rows, inside the table's scope.
const FilterMenuRows = (props: { readonly table: MenuBinding }) => {
  const [state, setState] = useAtom(FilterMenuScope.use())
  const columns = filterColumns(props.table, useAtomValue(props.table.facets))
  const locale = useAtomValue(props.table.locale)
  const rowOf: {
    (draft: RowDraft): (key: string) => FilterMenuRow
    (key: string, draft: RowDraft): FilterMenuRow
  } = dual(2, (key: string, draft: RowDraft): FilterMenuRow =>
    O.match(columnNamed(props.table, draft.property), {
      onNone: () => FilterMenuRow.cases.Pending.make({ key, ...draft }),
      onSome: (column) => rowFrom(column, key, draft)
    })
  )
  return (
    <DataTableFilterMenu
      columns={columns}
      locale={locale}
      rows={state.rows}
      join={state.join}
      align="end"
      onAdd={() =>
        O.map(A.head(columns), (column) =>
          setState((now) =>
            Struct.assign(now, {
              made: now.made + 1,
              rows: A.append(
                now.rows,
                rowOf(`row-${now.made}`, {
                  property: PropertyApiName.make(column.id),
                  operator: A.headNonEmpty(column.operators).value,
                  texts: []
                })
              )
            })
          )
        )
      }
      onChange={dual(2, (key: string, draft: RowDraft): void =>
        setState((now) => Struct.assign(now, { rows: replaceRow(now.rows, rowOf(key, draft)) }))
      )}
      onRemove={(key) => setState((now) => Struct.assign(now, { rows: A.filter(now.rows, (row) => row.key !== key) }))}
      onReorder={(rows) => setState((now) => Struct.assign(now, { rows }))}
      onJoin={(join) => setState((now) => Struct.assign(now, { join }))}
      onReset={() => setState((now) => Struct.assign(now, { rows: [] }))}
    />
  )
}

/**
 * What {@link HeldTableMenusFilter} takes: the table whose query it filters.
 *
 * @category models
 */
export interface HeldTableMenusFilterProps {
  readonly table: MenuBinding
}

/**
 * The Filter menu over the query's conditions, scoped to the table's query.
 *
 * **Details**
 *
 * Keyed by the table: another table's menu is a new scope over that table's query, never the first one's.
 *
 * @category constructors
 */
export const HeldTableMenusFilter = (props: HeldTableMenusFilterProps) => (
  <FilterMenuScope.Provider key={props.table.id} value={props.table.query}>
    <FilterMenuRows table={props.table} />
  </FilterMenuScope.Provider>
)

// A value of the column read from what the slider or calendar gives, as the query holds it.
const operand: {
  (value: number | string): (column: MenuColumn) => O.Option<ScalarValue>
  (column: MenuColumn, value: number | string): O.Option<ScalarValue>
} = dual(2, (column: MenuColumn, value: number | string): O.Option<ScalarValue> =>
  Result.getSuccess(operandOf(column, String(value)))
)

// The shared query, column property and locale read by both range filters (slider and calendar).
const useRangeColumn = (props: { readonly table: MenuBinding; readonly column: MenuColumn }) => {
  const query = useAtomValue(props.table.query)
  const setQuery = useAtomSet(props.table.query)
  const property = PropertyApiName.make(props.column.property.name)
  const locale = useAtomValue(props.table.locale)
  return { query, setQuery, property, locale }
}

// The slider on a column of numbers: its bounds from the facets, its range from the query.
const RangeSlider = (props: { readonly table: MenuBinding; readonly column: MenuColumn }) => {
  const { query, setQuery, property, locale } = useRangeColumn(props)
  const bounds = facetOf(useAtomValue(props.table.facets), property, Facet.guards.Bounds).pipe(
    O.flatMap((facet) => O.flatMap(facet.min, (min) => O.map(facet.max, (max) => [Number(min), Number(max)] as const)))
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

// The calendar on a column of days or instants, with the quick choices of a relative range.
const RangeCalendar = (props: { readonly table: MenuBinding; readonly column: MenuColumn }) => {
  const { query, setQuery, property, locale } = useRangeColumn(props)
  // A column of instants takes its days as the filter menu writes them there: from a day's start to the next's.
  const instants = holdsInstants(props.column)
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
 * What {@link HeldTableMenusRangeStrip} takes: the table whose range columns it filters.
 *
 * @category models
 */
export interface HeldTableMenusRangeStripProps {
  readonly table: MenuBinding
}

/**
 * The slider on each number column and the calendar on each day column that take one.
 *
 * **Details**
 *
 * Drawn in the toolbar's group after the quick filters, in the order of the table's `rangeFilters`.
 *
 * @category constructors
 */
export const HeldTableMenusRangeStrip = (props: HeldTableMenusRangeStripProps) => (
  <>
    {A.filterMap(props.table.rangeFilters, (name) =>
      columnNamed(props.table, name).pipe(
        O.map((column) =>
          ConditionKind.is.Date(kindOf(props.table, column)) ? (
            <RangeCalendar key={name} table={props.table} column={column} />
          ) : (
            <RangeSlider key={name} table={props.table} column={column} />
          )
        ),
        Result.fromOption(() => undefined)
      )
    )}
  </>
)
