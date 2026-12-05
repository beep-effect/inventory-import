import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type {
  ColumnFilter,
  OnChangeFn,
  RowData,
  Table,
  TableFeature,
  TableFeatures,
  Updater
} from "@tanstack/react-table"
import {
  assignPrototypeAPIs,
  assignTableAPIs,
  columnFacetingFeature,
  columnFilteringFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  createFacetedMinMaxValues,
  createFacetedUniqueValues,
  createPaginatedRowModel,
  createSortedRowModel,
  functionalUpdate,
  globalFilteringFeature,
  makeStateUpdater,
  metaHelper,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  setStateSlice,
  sortFn_alphanumeric,
  sortFn_datetime,
  sortFn_text,
  tableFeatures
} from "@tanstack/react-table"

import {
  createDataTableFacetedRowModel,
  createDataTableFilteredRowModel,
  dataTableFilterFn
} from "@inventory/ui/components/data-table/data-table-filters"
import type {
  ColumnFilterItem,
  DataTableColumnMeta,
  FilterVariant,
  JoinOperator
} from "@inventory/ui/components/data-table/data-table-types"
import {
  asFilterItems,
  getFilterVariant,
  getIsPlainFilter,
  getPlainFilterValue,
  normalizeColumnFilter
} from "@inventory/ui/components/data-table/data-table-utils"

interface TableState_DataTableFiltering {
  joinOperator: JoinOperator
}

interface TableOptions_DataTableFiltering {
  onJoinOperatorChange?: OnChangeFn<JoinOperator>
  pageSizeOptions?: readonly number[]
}

interface Table_DataTableFiltering {
  getColumnFilterItems: () => ColumnFilterItem[]
  addColumnFilter: (filter: ColumnFilterItem) => void
  updateColumnFilter: {
    (updates: Partial<Omit<ColumnFilterItem, "filterId">>): (filterId: string) => void
    (filterId: string, updates: Partial<Omit<ColumnFilterItem, "filterId">>): void
  }
  removeColumnFilter: (filterId: string) => void
  getJoinOperator: () => JoinOperator
  setJoinOperator: (updater: Updater<JoinOperator>) => void
  resetJoinOperator: (defaultState?: boolean) => void
}

declare module "@tanstack/react-table" {
  interface Plugins {
    dataTableFilteringFeature: TableFeature
  }

  interface TableState_FeatureMap {
    dataTableFilteringFeature: TableState_DataTableFiltering
  }

  interface TableOptions_FeatureMap<in out TFeatures extends TableFeatures, in out TData extends RowData> {
    dataTableFilteringFeature: TableOptions_DataTableFiltering
  }

  interface Table_FeatureMap<in out TFeatures extends TableFeatures, in out TData extends RowData> {
    dataTableFilteringFeature: Table_DataTableFiltering
  }
}

type DataTableInstance = Table<DataTableFeatures, RowData>

const dataTableFilteringFeature: TableFeature = {
  getInitialState: (initialState) => ({
    joinOperator: "and",
    ...initialState
  }),
  getDefaultColumnDef: () => ({
    enableColumnFilter: false,
    filterFn: dataTableFilterFn
  }),
  getDefaultTableOptions: (table) => {
    const options: TableOptions_DataTableFiltering = {
      onJoinOperatorChange: makeStateUpdater("joinOperator", table)
    }
    return options
  },
  assignColumnPrototype: (prototype, table) => {
    const instance = asDataTable(table)

    assignPrototypeAPIs("dataTableFilteringFeature", prototype, table, {
      column_getFilterValue: {
        fn: (column: { id: string }) =>
          getPlainFilter(asFilterItems(instance.atoms.columnFilters.get(), variantIn(instance)), column.id).value,
        memoDeps: () => [instance.atoms.columnFilters.get()]
      },
      column_setFilterValue: {
        fn: (column: { id: string }, updater: Updater<unknown>) => setPlainFilter(instance, column.id, updater)
      }
    })
  },
  constructTableAPIs: (table) => {
    const instance = asDataTable(table)

    const setJoinOperator = (updater: Updater<JoinOperator>) =>
      instance.options.onJoinOperatorChange?.((old) => functionalUpdate(updater, old))

    assignTableAPIs("dataTableFilteringFeature", table, {
      table_setColumnFilters: {
        fn: (updater: Updater<ColumnFilter[]>) =>
          setStateSlice(table, "columnFilters", (old: ColumnFilter[]) =>
            A.map(
              A.filter(functionalUpdate(updater, old), (filter) => !getShouldRemoveFilter(filter, instance)),
              (filter) => normalizeColumnFilter(filter, getFilterVariant(instance.getColumn(filter.id)?.columnDef.meta))
            )
          )
      },
      table_getColumnFilterItems: {
        fn: () => asFilterItems(instance.atoms.columnFilters.get(), variantIn(instance)),
        memoDeps: () => [instance.atoms.columnFilters.get()]
      },
      table_addColumnFilter: {
        fn: (filter: ColumnFilterItem) => instance.setColumnFilters((old) => [...old, filter])
      },
      table_updateColumnFilter: {
        fn: dual(2, (filterId: string, updates: Partial<Omit<ColumnFilterItem, "filterId">>): void =>
          instance.setColumnFilters((old) =>
            A.map(old, (filter) => (filter.filterId === filterId ? { ...filter, ...updates } : filter))
          )
        )
      },
      table_removeColumnFilter: {
        fn: (filterId: string) =>
          instance.setColumnFilters((old) => A.filter(old, (filter) => filter.filterId !== filterId))
      },
      table_getJoinOperator: {
        fn: () => instance.atoms.joinOperator.get()
      },
      table_setJoinOperator: { fn: setJoinOperator },
      table_resetJoinOperator: {
        fn: (defaultState?: boolean) =>
          setJoinOperator(defaultState === true ? "and" : (instance.initialState.joinOperator ?? "and"))
      }
    })
  }
}

/** The filter variant of a column of this table, read from its meta. */
const variantIn =
  (instance: DataTableInstance) =>
  (columnId: string): FilterVariant =>
    getFilterVariant(instance.getColumn(columnId)?.columnDef.meta)

// Feature hooks get a `Table` generic over any features. This feature is only
// registered in `dataTableFeatures`, so its hooks can use that table's types.
function asDataTable(table: object) {
  return table as DataTableInstance
}

type PlainFilter = { readonly index: number; readonly filter: ColumnFilterItem | undefined; readonly value: unknown }

const getPlainFilter: {
  (columnId: string): (filters: ColumnFilterItem[]) => PlainFilter
  (filters: ColumnFilterItem[], columnId: string): PlainFilter
} = dual(2, (filters: ColumnFilterItem[], columnId: string): PlainFilter => {
  const index = O.getOrElse(
    A.findFirstIndex(filters, (filter) => filter.id === columnId && getIsPlainFilter(filter)),
    () => -1
  )
  const filter = filters[index]
  const value = filter === undefined ? undefined : getPlainFilterValue(filter)

  return { index, filter, value }
})

const setPlainFilter: {
  (columnId: string, updater: Updater<unknown>): (instance: DataTableInstance) => void
  (instance: DataTableInstance, columnId: string, updater: Updater<unknown>): void
} = dual(3, (instance: DataTableInstance, columnId: string, updater: Updater<unknown>): void => {
  instance.setColumnFilters((old) => {
    const {
      index,
      filter: previous,
      value: previousValue
    } = getPlainFilter(asFilterItems(old, variantIn(instance)), columnId)
    const value = functionalUpdate(updater, previousValue)
    const previousFilterId = previous?.filterId
    const next: ColumnFilter =
      previousFilterId !== undefined && Str.isNonEmpty(previousFilterId)
        ? { id: columnId, value, filterId: previousFilterId }
        : { id: columnId, value }

    if (index === -1) return [...old, next]
    return A.map(old, (filter, filterIndex) => (filterIndex === index ? next : filter))
  })
})

// Filters with an `operator` are only removed by an `undefined` value, so empty
// drafts survive a column `filterFn` whose `autoRemove` would drop them.
const getShouldRemoveFilter: {
  (instance: DataTableInstance): (filter: ColumnFilter) => boolean
  (filter: ColumnFilter, instance: DataTableInstance): boolean
} = dual(2, (filter: ColumnFilter, instance: DataTableInstance): boolean => {
  if (filter.value === undefined) return true
  if (filter.operator !== undefined) return false

  const column = instance.getColumn(filter.id)
  if (column === undefined) return false

  const filterFn = column.getFilterFn()
  if (filterFn?.autoRemove !== undefined) {
    return filterFn.autoRemove(filter.value, column)
  }
  return typeof filter.value === "string" && Str.isEmpty(filter.value)
})

/**
 * The TanStack features registered for records tables.
 *
 * @category constants
 */
export const dataTableFeatures = tableFeatures({
  columnFilteringFeature,
  columnFacetingFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  dataTableFilteringFeature,
  filteredRowModel: createDataTableFilteredRowModel(),
  facetedRowModel: createDataTableFacetedRowModel(),
  facetedUniqueValues: createFacetedUniqueValues(),
  facetedMinMaxValues: createFacetedMinMaxValues(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    datetime: sortFn_datetime,
    text: sortFn_text
  },
  columnMeta: metaHelper<DataTableColumnMeta>()
})

/**
 * The TanStack Table feature set available to the records table.
 *
 * @category models
 */
export type DataTableFeatures = typeof dataTableFeatures
