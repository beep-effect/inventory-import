/**
 * Local change: its native Map and Set moved to Effect's collections (collections:check, 2026-11-29); no longer as its
 * registry has it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { ColumnFilter, FilterFn, Row, RowData, RowModel, Table, TableFeatures } from "@tanstack/react-table"
import { constructFilterFn, constructRow, makeObjectMap, tableMemo } from "@tanstack/react-table"

import type {
  ColumnFilterItem,
  DataTableColumnMeta,
  JoinOperator
} from "@inventory/ui/components/data-table/data-table-types"
import {
  FilterOperators,
  OrderingOperators,
  asFilterItems,
  createPlainFilter,
  getActiveFiltersKey,
  getFilterVariant,
  getIsActiveFilter,
  getIsPlainFilter,
  getPlainFilterValue,
  parseFilterDate,
  stringifyFilterValue
} from "@inventory/ui/components/data-table/data-table-utils"

const GLOBAL_FILTER_ID = "__global__"

const filterResultsByRow = new WeakMap<object, Record<string, boolean>>()

export const matchesFilter: {
  (filter: Pick<ColumnFilterItem, "operator" | "variant" | "value">): (cellValue: unknown) => boolean
  (cellValue: unknown, filter: Pick<ColumnFilterItem, "operator" | "variant" | "value">): boolean
} = dual(2, (cellValue: unknown, filter: Pick<ColumnFilterItem, "operator" | "variant" | "value">): boolean => {
  const { operator, variant, value } = filter
  const isDate = variant === "date"
  const isNumeric = variant === "number"

  const ordered = (ordering: OrderingOperators) => compare(cellValue, value, ordering, isDate)

  return FilterOperators.match(operator, {
    iLike: () => (typeof value === "string" ? getLowercaseText(cellValue).includes(value.toLowerCase()) : true),

    notILike: () => (typeof value === "string" ? !getLowercaseText(cellValue).includes(value.toLowerCase()) : true),

    eq: () => {
      if (variant === "boolean") return getBooleanString(cellValue) === value
      if (isDate) return getIsSameDay(cellValue, value)
      if (isNumeric) return parseNumber(cellValue) === parseNumber(value)
      return stringifyFilterValue(cellValue) === String(value)
    },

    ne: () => {
      if (variant === "boolean") return getBooleanString(cellValue) !== value
      if (isDate) return !getIsSameDay(cellValue, value)
      if (isNumeric) return parseNumber(cellValue) !== parseNumber(value)
      return stringifyFilterValue(cellValue) !== String(value)
    },

    inArray: () => (Array.isArray(value) ? value.includes(stringifyFilterValue(cellValue)) : true),

    notInArray: () => (Array.isArray(value) ? !value.includes(stringifyFilterValue(cellValue)) : true),

    lt: ordered,
    lte: ordered,
    gt: ordered,
    gte: ordered,

    isBetween: () => getIsBetween(cellValue, value, isDate),

    isEmpty: () => getIsEmptyValue(cellValue),

    isNotEmpty: () => !getIsEmptyValue(cellValue)
  })
})

export const dataTableFilterFn = constructFilterFn({
  filter: (dataValue, filterValue, row, columnId) => {
    const variant = getFilterVariant(row.table.getColumn(columnId)?.columnDef.meta as DataTableColumnMeta | undefined)
    const item = createPlainFilter(columnId, variant, filterValue)
    return !item || matchesFilter(dataValue, item)
  },
  autoRemove: (value) => value === undefined
})

export function createDataTableFilteredRowModel<TFeatures extends TableFeatures, TData extends RowData>() {
  return (table: Table<TFeatures, TData>) => {
    const instance = asFilteringTable(table)
    let previous:
      | {
          rows: RowModel<TFeatures, TData>
          key: string
          result: RowModel<TFeatures, TData>
        }
      | undefined
    let shouldResetPageIndex = false

    return tableMemo({
      feature: "dataTableFilteringFeature",
      table,
      fnName: "table.getFilteredRowModel",
      memoDeps: () => [
        table.getPreFilteredRowModel(),
        instance.atoms.columnFilters?.get(),
        instance.atoms.joinOperator?.get(),
        instance.atoms.globalFilter?.get()
      ],
      fn: () => {
        const rows = table.getPreFilteredRowModel()
        const key = getFilteringKey(instance)
        if (previous && previous.rows === rows && previous.key === key) {
          return previous.result
        }

        shouldResetPageIndex = previous !== undefined
        previous = { rows, key, result: getFilteredRowModel(rows, instance) }
        return previous.result
      },
      onAfterUpdate: () => {
        if (!shouldResetPageIndex) return
        shouldResetPageIndex = false
        instance.autoResetPageIndex?.()
      }
    })
  }
}

export function createDataTableFacetedRowModel<TFeatures extends TableFeatures, TData extends RowData>() {
  return (table: Table<TFeatures, TData>, columnId: string) => {
    const instance = asFilteringTable(table)

    return tableMemo({
      feature: "columnFacetingFeature",
      table,
      fnName: "createDataTableFacetedRowModel",
      memoDeps: () => [
        table.getPreFilteredRowModel(),
        instance.atoms.columnFilters?.get(),
        instance.atoms.joinOperator?.get(),
        instance.atoms.globalFilter?.get(),
        table.getFilteredRowModel()
      ],
      fn: () => getFacetedRowModel(table.getPreFilteredRowModel(), columnId, instance)
    })
  }
}

function getLowercaseText(value: unknown) {
  return stringifyFilterValue(value).toLowerCase()
}

function getBooleanString(value: unknown) {
  return value === true || value === "true" ? "true" : "false"
}

const getIsSameDay: {
  (value: unknown): (cellValue: unknown) => boolean
  (cellValue: unknown, value: unknown): boolean
} = dual(2, (cellValue: unknown, value: unknown): boolean => {
  const cell = parseTime(cellValue)
  const target = parseTime(value)
  if (Number.isNaN(cell) || Number.isNaN(target)) return false
  return cell >= startOfDay(target) && cell <= endOfDay(target)
})

function parseTime(value: unknown) {
  return parseFilterDate(value)?.getTime() ?? Number.NaN
}

function startOfDay(time: number) {
  const date = new Date(time)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

function endOfDay(time: number) {
  const date = new Date(time)
  date.setHours(23, 59, 59, 999)
  return date.getTime()
}

function parseNumber(value: unknown) {
  if ((P.isString(value) && Str.isEmpty(value)) || value == null) return Number.NaN
  return typeof value === "number" ? value : Number(value)
}

const compare: {
  (value: unknown, operator: "lt" | "lte" | "gt" | "gte", isDate: boolean): (cellValue: unknown) => boolean
  (cellValue: unknown, value: unknown, operator: "lt" | "lte" | "gt" | "gte", isDate: boolean): boolean
} = dual(4, (cellValue: unknown, value: unknown, operator: "lt" | "lte" | "gt" | "gte", isDate: boolean): boolean => {
  if (Array.isArray(value)) return true

  let cell: number
  let target: number

  if (isDate) {
    cell = parseTime(cellValue)
    const time = parseTime(value)
    target = operator === "lt" || operator === "gte" ? startOfDay(time) : endOfDay(time)
  } else {
    cell = parseNumber(cellValue)
    target = parseNumber(value)
  }

  if (Number.isNaN(cell) || Number.isNaN(target)) return false

  return OrderingOperators.match(operator, {
    lt: () => cell < target,
    lte: () => cell <= target,
    gt: () => cell > target,
    gte: () => cell >= target
  })
})

const getIsBetween: {
  (value: unknown, isDate: boolean): (cellValue: unknown) => boolean
  (cellValue: unknown, value: unknown, isDate: boolean): boolean
} = dual(3, (cellValue: unknown, value: unknown, isDate: boolean): boolean => {
  if (!Array.isArray(value) || value.length !== 2) return true

  const [rawStart, rawEnd] = value
  const hasStart = Str.isNonEmpty(stringifyFilterValue(rawStart).trim())
  const hasEnd = Str.isNonEmpty(stringifyFilterValue(rawEnd).trim())

  if (!hasStart && !hasEnd) return true

  const cell = isDate ? parseTime(cellValue) : parseNumber(cellValue)
  if (Number.isNaN(cell)) return false

  if (isDate) {
    const start = hasStart ? startOfDay(parseTime(rawStart)) : null
    const end = hasEnd ? endOfDay(parseTime(rawEnd)) : null
    return (start === null || cell >= start) && (end === null || cell <= end)
  }

  const start = hasStart ? parseNumber(rawStart) : null
  const end = hasEnd ? parseNumber(rawEnd) : null

  return (start === null || cell >= start) && (end === null || cell <= end)
})

function getIsEmptyValue(value: unknown) {
  return (
    value === null ||
    value === undefined ||
    (P.isString(value) && Str.isEmpty(value)) ||
    (Array.isArray(value) && A.isReadonlyArrayEmpty(value))
  )
}

interface FilteringColumn<TFeatures extends TableFeatures, TData extends RowData> {
  id: string
  columnDef: { meta?: unknown }
  getFilterFn?: () => FilterFn<TFeatures, TData> | undefined
  getCanGlobalFilter?: () => boolean
}

interface FilteringMembers<TFeatures extends TableFeatures, TData extends RowData> {
  atoms: {
    columnFilters?: { get: () => ColumnFilter[] }
    joinOperator?: { get: () => JoinOperator }
    globalFilter?: { get: () => unknown }
  }
  options: { filterFromLeafRows?: boolean; maxLeafRowFilterDepth?: number }
  getColumn: (columnId: string) => FilteringColumn<TFeatures, TData> | undefined
  getAllLeafColumns: () => FilteringColumn<TFeatures, TData>[]
  getGlobalFilterFn?: () => FilterFn<TFeatures, TData> | undefined
  autoResetPageIndex?: () => void
}

type FilteringInstance<TFeatures extends TableFeatures, TData extends RowData> = FilteringMembers<TFeatures, TData> &
  Table<TFeatures, TData>

function asFilteringTable<TFeatures extends TableFeatures, TData extends RowData>(table: Table<TFeatures, TData>) {
  return table as FilteringInstance<TFeatures, TData>
}

function getFilteringKey<TFeatures extends TableFeatures, TData extends RowData>(
  instance: FilteringInstance<TFeatures, TData>
) {
  const filters = asFilterItems(instance.atoms.columnFilters?.get() ?? [])

  return JSON.stringify([
    getActiveFiltersKey(filters),
    instance.atoms.joinOperator?.get() ?? "and",
    stringifyFilterValue(instance.atoms.globalFilter?.get())
  ])
}

type RowTest<TFeatures extends TableFeatures, TData extends RowData> = (row: Row<TFeatures, TData>) => boolean

const getFilteredRowModel: {
  <TFeatures extends TableFeatures, TData extends RowData>(
    instance: FilteringInstance<TFeatures, TData>
  ): (rowModel: RowModel<TFeatures, TData>) => RowModel<TFeatures, TData>
  <TFeatures extends TableFeatures, TData extends RowData>(
    rowModel: RowModel<TFeatures, TData>,
    instance: FilteringInstance<TFeatures, TData>
  ): RowModel<TFeatures, TData>
} = dual(
  2,
  <TFeatures extends TableFeatures, TData extends RowData>(
    rowModel: RowModel<TFeatures, TData>,
    instance: FilteringInstance<TFeatures, TData>
  ): RowModel<TFeatures, TData> => {
    const joinOperator = instance.atoms.joinOperator?.get() ?? "and"
    const testsByColumn = MutableHashMap.empty<string, RowTest<TFeatures, TData>[]>()

    for (const filter of asFilterItems(instance.atoms.columnFilters?.get() ?? [])) {
      const column = instance.getColumn(filter.id)
      const test = column ? getFilterTest(column, filter) : null
      if (!test) continue
      MutableHashMap.set(
        testsByColumn,
        filter.id,
        O.match(MutableHashMap.get(testsByColumn, filter.id), {
          onNone: () => [test],
          onSome: (tests) => [...tests, test]
        })
      )
    }

    const globalTests = getGlobalFilterTests(instance)
    const hasFilters = MutableHashMap.size(testsByColumn) > 0 || A.isReadonlyArrayNonEmpty(globalTests)

    for (const row of rowModel.flatRows) {
      const results = makeObjectMap<boolean>()

      if (hasFilters) {
        for (const [columnId, tests] of testsByColumn) {
          results[columnId] = joinOperator === "or" ? tests.some((test) => test(row)) : tests.every((test) => test(row))
        }
        if (A.isReadonlyArrayNonEmpty(globalTests)) {
          results[GLOBAL_FILTER_ID] = globalTests.some((test) => test(row))
        }
      }

      setFilterResults(row, { results })
    }

    if (!hasFilters || A.isReadonlyArrayEmpty(rowModel.rows)) return rowModel

    return filterRows(rowModel.rows, (row) => getRowPasses(row, joinOperator, {}), instance)
  }
)

const getFilterTest: {
  (
    filter: ColumnFilterItem
  ): <TFeatures extends TableFeatures, TData extends RowData>(
    column: FilteringColumn<TFeatures, TData>
  ) => RowTest<TFeatures, TData> | null
  <TFeatures extends TableFeatures, TData extends RowData>(
    column: FilteringColumn<TFeatures, TData>,
    filter: ColumnFilterItem
  ): RowTest<TFeatures, TData> | null
} = dual(
  2,
  <TFeatures extends TableFeatures, TData extends RowData>(
    column: FilteringColumn<TFeatures, TData>,
    filter: ColumnFilterItem
  ): RowTest<TFeatures, TData> | null => {
    const filterFn = column.getFilterFn?.()

    if (getIsPlainFilter(filter) && filterFn && !Object.is(filterFn, dataTableFilterFn)) {
      const plainValue = getPlainFilterValue(filter)
      const value = filterFn.resolveFilterValue?.(plainValue) ?? plainValue
      return (row) => filterFn(row, column.id, value)
    }

    if (!getIsActiveFilter(filter)) return null

    return (row) => matchesFilter(row.getValue(column.id), filter)
  }
)

function getGlobalFilterTests<TFeatures extends TableFeatures, TData extends RowData>(
  instance: FilteringInstance<TFeatures, TData>
): RowTest<TFeatures, TData>[] {
  const globalFilter = instance.atoms.globalFilter?.get()
  const filterFn = instance.getGlobalFilterFn?.()

  if (
    globalFilter === undefined ||
    globalFilter === null ||
    (P.isString(globalFilter) && Str.isEmpty(globalFilter)) ||
    !filterFn
  ) {
    return []
  }

  const value = filterFn.resolveFilterValue?.(globalFilter) ?? globalFilter

  return instance
    .getAllLeafColumns()
    .filter((column) => column.getCanGlobalFilter?.())
    .map((column) => (row) => filterFn(row, column.id, value))
}

type SetFilterResultsOptions = { readonly results?: Record<string, boolean> | undefined }

const setFilterResults: {
  (
    options: SetFilterResultsOptions
  ): <TFeatures extends TableFeatures, TData extends RowData>(row: Row<TFeatures, TData>) => void
  <TFeatures extends TableFeatures, TData extends RowData>(
    row: Row<TFeatures, TData>,
    options: SetFilterResultsOptions
  ): void
} = dual(
  2,
  <TFeatures extends TableFeatures, TData extends RowData>(
    row: Row<TFeatures, TData>,
    { results = {} }: SetFilterResultsOptions
  ): void => {
    filterResultsByRow.set(row, results)
    Object.assign(row, {
      columnFilters: results,
      columnFiltersMeta: makeObjectMap()
    })
  }
)

const filterRows: {
  <TFeatures extends TableFeatures, TData extends RowData>(
    passes: RowTest<TFeatures, TData>,
    instance: FilteringInstance<TFeatures, TData>
  ): (rows: Row<TFeatures, TData>[]) => RowModel<TFeatures, TData>
  <TFeatures extends TableFeatures, TData extends RowData>(
    rows: Row<TFeatures, TData>[],
    passes: RowTest<TFeatures, TData>,
    instance: FilteringInstance<TFeatures, TData>
  ): RowModel<TFeatures, TData>
} = dual(
  3,
  <TFeatures extends TableFeatures, TData extends RowData>(
    rows: Row<TFeatures, TData>[],
    passes: RowTest<TFeatures, TData>,
    instance: FilteringInstance<TFeatures, TData>
  ): RowModel<TFeatures, TData> => {
    const maxDepth = instance.options.maxLeafRowFilterDepth ?? 100
    const flatRows: Row<TFeatures, TData>[] = []
    const rowsById = makeObjectMap<Row<TFeatures, TData>>()

    function copyRow(row: Row<TFeatures, TData>) {
      const copy = constructRow(instance, row.id, row.original, row.index, row.depth, undefined, row.parentId)
      setFilterResults(copy, { results: filterResultsByRow.get(row) })
      return copy
    }

    function addToFlat(subRows: Row<TFeatures, TData>[]) {
      for (const subRow of subRows) {
        flatRows.push(subRow)
        rowsById[subRow.id] = subRow
        if (A.isReadonlyArrayNonEmpty(subRow.subRows)) addToFlat(subRow.subRows)
      }
    }

    const fromLeafs: {
      (depth: number): (rowsToFilter: Row<TFeatures, TData>[]) => Row<TFeatures, TData>[]
      (rowsToFilter: Row<TFeatures, TData>[], depth: number): Row<TFeatures, TData>[]
    } = dual(2, (rowsToFilter: Row<TFeatures, TData>[], depth: number): Row<TFeatures, TData>[] => {
      const filtered: Row<TFeatures, TData>[] = []

      for (const row of rowsToFilter) {
        const copy = copyRow(row)

        if (A.isReadonlyArrayNonEmpty(row.subRows) && depth < maxDepth) {
          copy.subRows = fromLeafs(row.subRows, depth + 1)
          if (A.isReadonlyArrayNonEmpty(copy.subRows) || passes(copy)) filtered.push(copy)
        } else if (passes(copy)) {
          copy.subRows = row.subRows
          filtered.push(copy)
        }
      }

      return filtered
    })

    const fromRoot: {
      (depth: number): (rowsToFilter: Row<TFeatures, TData>[]) => Row<TFeatures, TData>[]
      (rowsToFilter: Row<TFeatures, TData>[], depth: number): Row<TFeatures, TData>[]
    } = dual(2, (rowsToFilter: Row<TFeatures, TData>[], depth: number): Row<TFeatures, TData>[] => {
      const filtered: Row<TFeatures, TData>[] = []

      for (const row of rowsToFilter) {
        if (!passes(row)) continue

        if (A.isReadonlyArrayNonEmpty(row.subRows) && depth < maxDepth) {
          const copy = copyRow(row)
          filtered.push(copy)
          flatRows.push(copy)
          rowsById[copy.id] = copy
          copy.subRows = fromRoot(row.subRows, depth + 1)
        } else {
          filtered.push(row)
          flatRows.push(row)
          rowsById[row.id] = row
          if (A.isReadonlyArrayNonEmpty(row.subRows)) addToFlat(row.subRows)
        }
      }

      return filtered
    })

    if (instance.options.filterFromLeafRows) {
      const filtered = fromLeafs(rows, 0)
      addToFlat(filtered)
      return { rows: filtered, flatRows, rowsById }
    }

    return { rows: fromRoot(rows, 0), flatRows, rowsById }
  }
)

type RowPassesOptions = { readonly excludedColumnId?: string | undefined }

const getRowPasses: {
  (
    joinOperator: JoinOperator,
    options: RowPassesOptions
  ): <TFeatures extends TableFeatures, TData extends RowData>(row: Row<TFeatures, TData>) => boolean
  <TFeatures extends TableFeatures, TData extends RowData>(
    row: Row<TFeatures, TData>,
    joinOperator: JoinOperator,
    options: RowPassesOptions
  ): boolean
} = dual(
  3,
  <TFeatures extends TableFeatures, TData extends RowData>(
    row: Row<TFeatures, TData>,
    joinOperator: JoinOperator,
    { excludedColumnId }: RowPassesOptions
  ): boolean => {
    const results = filterResultsByRow.get(row) ?? {}

    if (excludedColumnId !== GLOBAL_FILTER_ID && results[GLOBAL_FILTER_ID] === false) {
      return false
    }

    const columnIds = Object.keys(results).filter((id) => id !== GLOBAL_FILTER_ID && id !== excludedColumnId)
    if (A.isReadonlyArrayEmpty(columnIds)) return true

    return joinOperator === "or" ? columnIds.some((id) => results[id]) : columnIds.every((id) => results[id])
  }
)

const getFacetedRowModel: {
  <TFeatures extends TableFeatures, TData extends RowData>(
    columnId: string,
    instance: FilteringInstance<TFeatures, TData>
  ): (rowModel: RowModel<TFeatures, TData>) => RowModel<TFeatures, TData>
  <TFeatures extends TableFeatures, TData extends RowData>(
    rowModel: RowModel<TFeatures, TData>,
    columnId: string,
    instance: FilteringInstance<TFeatures, TData>
  ): RowModel<TFeatures, TData>
} = dual(
  3,
  <TFeatures extends TableFeatures, TData extends RowData>(
    rowModel: RowModel<TFeatures, TData>,
    columnId: string,
    instance: FilteringInstance<TFeatures, TData>
  ): RowModel<TFeatures, TData> => {
    const globalFilter = instance.atoms.globalFilter?.get()
    const hasGlobalFilter =
      columnId !== GLOBAL_FILTER_ID &&
      globalFilter !== undefined &&
      globalFilter !== null &&
      !(P.isString(globalFilter) && Str.isEmpty(globalFilter))
    const hasOtherFilters =
      hasGlobalFilter || (instance.atoms.columnFilters?.get() ?? []).some((filter) => filter.id !== columnId)

    if (!hasOtherFilters || A.isReadonlyArrayEmpty(rowModel.rows)) return rowModel

    const joinOperator = instance.atoms.joinOperator?.get() ?? "and"

    return filterRows(rowModel.rows, (row) => getRowPasses(row, joinOperator, { excludedColumnId: columnId }), instance)
  }
)
