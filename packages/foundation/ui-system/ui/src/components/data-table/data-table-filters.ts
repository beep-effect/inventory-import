/**
 * Evaluates column filters against row values and builds filtered and faceted row models for the table.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type {
  ColumnFilter,
  ExtractFilterMeta,
  FilterFn,
  Row,
  RowData,
  RowModel,
  Table,
  TableFeatures
} from "@tanstack/react-table"
import { constructFilterFn, constructRow, makeObjectMap, tableMemo } from "@tanstack/react-table"

import { stringify } from "@inventory/ui/Json.rules"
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
  filterVariantOfMeta,
  getActiveFiltersKey,
  getFilterVariant,
  getIsActiveFilter,
  getIsPlainFilter,
  getPlainFilterValue,
  parseFilterInstant,
  stringifyFilterValue
} from "@inventory/ui/components/data-table/data-table-utils"

const GLOBAL_FILTER_ID = "__global__"

const filterResultsByRow = new WeakMap<object, Record<string, boolean>>()

/**
 * Test whether a value satisfies a table filter.
 *
 * @category predicates
 */
export const matchesFilter: {
  /**
   * Data-last. Reusing a case-insensitive filter across rows.
   *
   * **Example** (Reusing a case-insensitive filter across rows)
   *
   * ```ts
   * import { matchesFilter } from "@inventory/ui/components/data-table/data-table-filters"
   *
   * import * as A from "effect/Array"
   *
   * const matches = matchesFilter({ operator: "iLike", variant: "text", value: "box" })
   * A.filter(["Blue BOX", "crate"], matches) // => ["Blue BOX"]
   * ```
   */
  (filter: Pick<ColumnFilterItem, "operator" | "variant" | "value">): (cellValue: unknown) => boolean
  /**
   * Data-first. Finding a substring in a cell.
   *
   * **Example** (Finding a substring in a cell)
   *
   * ```ts
   * import { matchesFilter } from "@inventory/ui/components/data-table/data-table-filters"
   *
   * matchesFilter("Cardboard box", { operator: "iLike", variant: "text", value: "board" }) // => true
   * ```
   */
  (cellValue: unknown, filter: Pick<ColumnFilterItem, "operator" | "variant" | "value">): boolean
} = dual(2, (cellValue: unknown, filter: Pick<ColumnFilterItem, "operator" | "variant" | "value">): boolean => {
  const { operator, variant, value } = filter
  const isDate = variant === "date"
  const isNumeric = variant === "number"

  const ordered = (ordering: OrderingOperators) => compare(cellValue, value, ordering, isDate)

  return FilterOperators.match(operator, {
    iLike: () =>
      typeof value === "string" ? pipe(getLowercaseText(cellValue), Str.includes(Str.toLowerCase(value))) : true,

    notILike: () =>
      typeof value === "string" ? !pipe(getLowercaseText(cellValue), Str.includes(Str.toLowerCase(value))) : true,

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

    inArray: () => (A.isArray(value) ? A.contains(value, stringifyFilterValue(cellValue)) : true),

    notInArray: () => (A.isArray(value) ? !A.contains(value, stringifyFilterValue(cellValue)) : true),

    lt: ordered,
    lte: ordered,
    gt: ordered,
    gte: ordered,

    isBetween: () => getIsBetween(cellValue, value, isDate),

    isEmpty: () => getIsEmptyValue(cellValue),

    isNotEmpty: () => !getIsEmptyValue(cellValue)
  })
})

const dataTableFilterDef = constructFilterFn({
  filter: (dataValue, filterValue, row, columnId) => {
    const variant = getFilterVariant(row.table.getColumn(columnId)?.columnDef.meta as DataTableColumnMeta | undefined)
    const item = createPlainFilter(columnId, variant, filterValue)
    return item === null || matchesFilter(dataValue, item)
  },
  autoRemove: (value) => value === undefined
})

// `filterValue` is `any`, as TanStack's `FilterFn` takes it.
type DataTableFilterFnDual = {
  <TRowFeatures extends TableFeatures, TRowData extends RowData>(
    columnId: string,
    filterValue: any,
    addMeta?: ((meta: ExtractFilterMeta<TRowFeatures>) => void) | undefined
  ): (row: Row<TRowFeatures, TRowData>) => boolean
  <TRowFeatures extends TableFeatures, TRowData extends RowData>(
    row: Row<TRowFeatures, TRowData>,
    columnId: string,
    filterValue: any,
    addMeta?: ((meta: ExtractFilterMeta<TRowFeatures>) => void) | undefined
  ): boolean
}

// Local change: the table calls it row first; a call that starts with the column id (a string, never a row) returns
// the test for a row. Its `filter` and `autoRemove` stay on it, as `constructFilterFn` left them.
/**
 * Test a row against the filter for the specified table column.
 *
 * @category predicates
 */
export const dataTableFilterFn: typeof dataTableFilterDef & DataTableFilterFnDual = Object.assign(
  dual<DataTableFilterFnDual, typeof dataTableFilterDef>((args) => !P.isString(args[0]), dataTableFilterDef),
  dataTableFilterDef
)

/**
 * Build the row model that applies the table’s active filter conditions.
 *
 * @category constructors
 */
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
        if (previous !== undefined && previous.rows === rows && previous.key === key) {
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

/**
 * Build a column’s faceted row model for calculating available choices.
 *
 * @category constructors
 */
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
  return Str.toLowerCase(stringifyFilterValue(value))
}

function getBooleanString(value: unknown) {
  return value === true || value === "true" ? "true" : "false"
}

const getIsSameDay: {
  (value: unknown): (cellValue: unknown) => boolean
  (cellValue: unknown, value: unknown): boolean
} = dual(2, (cellValue: unknown, value: unknown): boolean => {
  const cell = parseFilterInstant(cellValue)
  const target = parseFilterInstant(value)
  if (O.isNone(cell) || O.isNone(target)) return false
  const at = cell.value
  return (
    target.value.pipe(dayBound(true), O.exists(DateTime.isLessThanOrEqualTo(at))) &&
    target.value.pipe(dayBound(false), O.exists(DateTime.isGreaterThanOrEqualTo(at)))
  )
})

// Native calendar adjustments preserve the browser's local timezone and its choice of occurrence
// if a clock change repeats the boundary. The predicate holds UTC instants on either side of that adapter.
const dayBound: {
  (start: boolean): (at: DateTime.Utc) => O.Option<DateTime.Utc>
  (at: DateTime.Utc, start: boolean): O.Option<DateTime.Utc>
} = dual(2, (at: DateTime.Utc, start: boolean): O.Option<DateTime.Utc> =>
  DateTime.withDateUtc(at, (date) => {
    if (start) date.setHours(0, 0, 0, 0)
    else date.setHours(23, 59, 59, 999)
    return S.decodeOption(S.DateTimeUtcFromDate)(date)
  })
)

function parseNumber(value: unknown) {
  if ((P.isString(value) && Str.isEmpty(value)) || value == null) return Number.NaN
  return typeof value === "number" ? value : Number(value)
}

const compare: {
  (value: unknown, operator: "lt" | "lte" | "gt" | "gte", isDate: boolean): (cellValue: unknown) => boolean
  (cellValue: unknown, value: unknown, operator: "lt" | "lte" | "gt" | "gte", isDate: boolean): boolean
} = dual(4, (cellValue: unknown, value: unknown, operator: "lt" | "lte" | "gt" | "gte", isDate: boolean): boolean => {
  if (A.isArray(value)) return true

  if (isDate) {
    const cell = parseFilterInstant(cellValue)
    const target = O.flatMap(parseFilterInstant(value), dayBound(operator === "lt" || operator === "gte"))
    if (O.isNone(cell) || O.isNone(target)) return false
    return OrderingOperators.match(operator, {
      lt: () => DateTime.isLessThan(cell.value, target.value),
      lte: () => DateTime.isLessThanOrEqualTo(cell.value, target.value),
      gt: () => DateTime.isGreaterThan(cell.value, target.value),
      gte: () => DateTime.isGreaterThanOrEqualTo(cell.value, target.value)
    })
  }

  const cell = parseNumber(cellValue)
  const target = parseNumber(value)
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
  if (!A.isArray(value) || value.length !== 2) return true

  const [rawStart, rawEnd] = value
  const hasStart = Str.isNonEmpty(Str.trim(stringifyFilterValue(rawStart)))
  const hasEnd = Str.isNonEmpty(Str.trim(stringifyFilterValue(rawEnd)))

  if (!hasStart && !hasEnd) return true

  if (isDate) {
    const cell = parseFilterInstant(cellValue)
    if (O.isNone(cell)) return false
    const at = cell.value
    return (
      (!hasStart ||
        parseFilterInstant(rawStart).pipe(O.flatMap(dayBound(true)), O.exists(DateTime.isLessThanOrEqualTo(at)))) &&
      (!hasEnd ||
        parseFilterInstant(rawEnd).pipe(O.flatMap(dayBound(false)), O.exists(DateTime.isGreaterThanOrEqualTo(at))))
    )
  }

  const cell = parseNumber(cellValue)
  if (Number.isNaN(cell)) return false

  const start = hasStart ? parseNumber(rawStart) : null
  const end = hasEnd ? parseNumber(rawEnd) : null

  return (start === null || cell >= start) && (end === null || cell <= end)
})

function getIsEmptyValue(value: unknown) {
  return (
    value === null ||
    value === undefined ||
    (P.isString(value) && Str.isEmpty(value)) ||
    (A.isArray(value) && A.isReadonlyArrayEmpty(value))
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
  const filters = asFilterItems(instance.atoms.columnFilters?.get() ?? [], (columnId) =>
    filterVariantOfMeta(instance.getColumn(columnId)?.columnDef.meta)
  )

  return stringify([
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

    for (const filter of asFilterItems(instance.atoms.columnFilters?.get() ?? [], (columnId) =>
      filterVariantOfMeta(instance.getColumn(columnId)?.columnDef.meta)
    )) {
      const column = instance.getColumn(filter.id)
      const test = column === undefined ? null : getFilterTest(column, filter)
      if (test === null) continue
      MutableHashMap.set(
        testsByColumn,
        filter.id,
        testsByColumn.pipe(
          MutableHashMap.get(filter.id),
          O.match({
            onNone: () => [test],
            onSome: (tests) => [...tests, test]
          })
        )
      )
    }

    const globalTests = getGlobalFilterTests(instance)
    const hasFilters = MutableHashMap.size(testsByColumn) > 0 || A.isReadonlyArrayNonEmpty(globalTests)

    for (const row of rowModel.flatRows) {
      const results = makeObjectMap<boolean>()

      if (hasFilters) {
        for (const [columnId, tests] of testsByColumn) {
          R.assignProperty(
            results,
            columnId,
            joinOperator === "or" ? A.some(tests, (test) => test(row)) : A.every(tests, (test) => test(row))
          )
        }
        if (A.isReadonlyArrayNonEmpty(globalTests)) {
          R.assignProperty(
            results,
            GLOBAL_FILTER_ID,
            A.some(globalTests, (test) => test(row))
          )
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

    if (getIsPlainFilter(filter) && filterFn !== undefined && !Object.is(filterFn, dataTableFilterFn)) {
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
    filterFn === undefined
  ) {
    return []
  }

  const value = filterFn.resolveFilterValue?.(globalFilter) ?? globalFilter

  return A.map(
    A.filter(instance.getAllLeafColumns(), (column) => column.getCanGlobalFilter?.() === true),
    (column): RowTest<TFeatures, TData> =>
      (row) =>
        filterFn(row, column.id, value)
  )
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
    { results = R.empty<string, boolean>() }: SetFilterResultsOptions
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
        R.assignProperty(rowsById, subRow.id, subRow)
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
          R.assignProperty(rowsById, copy.id, copy)
          copy.subRows = fromRoot(row.subRows, depth + 1)
        } else {
          filtered.push(row)
          flatRows.push(row)
          R.assignProperty(rowsById, row.id, row)
          if (A.isReadonlyArrayNonEmpty(row.subRows)) addToFlat(row.subRows)
        }
      }

      return filtered
    })

    if (instance.options.filterFromLeafRows === true) {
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
    const results = filterResultsByRow.get(row) ?? R.empty<string, boolean>()

    if (excludedColumnId !== GLOBAL_FILTER_ID && results[GLOBAL_FILTER_ID] === false) {
      return false
    }

    const columnIds = A.filter(R.keys(results), (id) => id !== GLOBAL_FILTER_ID && id !== excludedColumnId)
    if (A.isReadonlyArrayEmpty(columnIds)) return true

    return joinOperator === "or"
      ? A.some(columnIds, (id) => results[id] === true)
      : A.every(columnIds, (id) => results[id] === true)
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
      hasGlobalFilter || A.some(instance.atoms.columnFilters?.get() ?? [], (filter) => filter.id !== columnId)

    if (!hasOtherFilters || A.isReadonlyArrayEmpty(rowModel.rows)) return rowModel

    const joinOperator = instance.atoms.joinOperator?.get() ?? "and"

    return filterRows(rowModel.rows, (row) => getRowPasses(row, joinOperator, { excludedColumnId: columnId }), instance)
  }
)
