/**
 * Builds sorted grid row models and tracks the rows affected by re-sorting. Alphanumeric comparators are
 * identified by function reference.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { Row, RowData, RowModel, SortFn, SortFnDef, Table, TableFeatures } from "@tanstack/react-table"
import {
  constructRow,
  copyInstancePropertiesWithoutMemos,
  createFilteredRowModel,
  makeObjectMap,
  skipFirstRun,
  sortFn_alphanumeric,
  sortFn_alphanumericCaseSensitive,
  tableMemo
} from "@tanstack/react-table"
import {
  column_getCanSort,
  column_getSortFn,
  table_autoResetCellSelection,
  table_autoResetExpanded,
  table_autoResetPageIndex,
  table_autoResetSorting
} from "@tanstack/react-table/static-functions"

import { getColumnValueReader } from "@inventory/ui/components/data-grid/data-grid-utils"

/**
 * Tracks row objects that have already received the grid’s row behavior.
 *
 * @category constants
 */
export const patchedRows = new WeakSet()

/**
 * Identifies the previous row array and the removed and inserted positions of an update.
 *
 * @category models
 */
export interface RowChangeHint {
  from: readonly RowData[]
  removedIndexes: number[]
  insertedIndexes: number[]
}

/**
 * Associates updated row arrays with the insertion and removal hints for rebuilding the model.
 *
 * @category constants
 */
export const rowChangeHints = new WeakMap<readonly RowData[], RowChangeHint>()

type CoreRow = Row<TableFeatures, RowData>

/**
 * Build the grid’s row model for filtering the current data.
 *
 * @category constructors
 */
export function createDataGridFilteredRowModel<TFeatures extends TableFeatures, TData extends RowData>(): (
  table: Table<TFeatures, TData>
) => () => RowModel<TFeatures, TData> {
  const createFiltered = createFilteredRowModel<TFeatures, TData>()
  return (_table) => {
    const getFilteredRowModel = createFiltered(_table)
    const table = _table as unknown as Table<TableFeatures, RowData>
    let hasFilterResults = false
    return () => {
      const columnFilters = table.atoms.columnFilters?.get()
      const globalFilter = table.atoms.globalFilter?.get()
      const hasFilters =
        (columnFilters != null && A.isReadonlyArrayNonEmpty(columnFilters)) ||
        (globalFilter !== undefined &&
          globalFilter !== null &&
          !(P.isString(globalFilter) && Str.isEmpty(globalFilter)))
      if (!hasFilters && !hasFilterResults) {
        return _table.getPreFilteredRowModel()
      }
      hasFilterResults = hasFilters
      return getFilteredRowModel()
    }
  }
}

/**
 * Build the grid’s base row model with support for incremental row changes.
 *
 * @category constructors
 */
export function createDataGridCoreRowModel<TFeatures extends TableFeatures, TData extends RowData>(): (
  table: Table<TFeatures, TData>
) => () => RowModel<TFeatures, TData> {
  return (_table) => {
    const table = _table as unknown as Table<TableFeatures, RowData>
    let previous: RowModel<TableFeatures, RowData> | null = null
    let previousData: readonly RowData[] | null = null
    return tableMemo({
      feature: "coreRowModelsFeature",
      table: _table,
      fnName: "table.getCoreRowModel",
      memoDeps: () => [table.options.data],
      fn: () => {
        const { data } = table.options
        const hint = rowChangeHints.get(data)
        previous =
          previous !== null &&
          hint?.from === previousData &&
          table.options.getRowId != null &&
          table.options.getSubRows == null
            ? getShiftedRowModel(table, previous, hint)
            : getCoreRowModel(table, previous)
        previousData = data
        return previous as unknown as RowModel<TFeatures, TData>
      },
      onAfterUpdate: skipFirstRun(() => {
        table_autoResetExpanded(table)
        table_autoResetPageIndex(table)
        table_autoResetSorting(table)
        table_autoResetCellSelection(table)
        table.autoResetHistory?.()
      })
    })
  }
}

type SortedRow = Row<TableFeatures, RowData>
type SortedRowFn = SortFn<TableFeatures, RowData>

interface ResolvedSort {
  id: string
  desc: boolean
  invertSorting: boolean
  sortUndefined: false | -1 | 1 | "first" | "last" | undefined
  sortFn: SortedRowFn
  compareValues: SortFnDef<TableFeatures, RowData>["sort"] | null
}

interface SortCache {
  rows: SortedRow[]
  sorting: { id: string; desc: boolean }[]
  order: number[]
  getIsTie: {
    (b: number): (a: number) => boolean
    (a: number, b: number): boolean
  }
}

/** What sorting one level of rows gives: the rows in their order, and whether that order is another. */
interface SortedRows extends Pick<SortCache, "rows"> {
  readonly changed: boolean
}

interface SortCaches {
  current: SortCache | null
  unfiltered: SortCache | null
  filtered: Pick<SortCache, "rows" | "sorting" | "order"> | null
}

/**
 * Build the grid’s row model for applying its current sort order.
 *
 * @category constructors
 */
export function createDataGridSortedRowModel<TFeatures extends TableFeatures, TData extends RowData>(): (
  table: Table<TFeatures, TData>
) => () => RowModel<TFeatures, TData> {
  return (_table) => {
    const table = _table as unknown as Table<TableFeatures, RowData>
    const cache: SortCaches = {
      current: null,
      unfiltered: null,
      filtered: null
    }
    return tableMemo({
      feature: "rowSortingFeature",
      table: _table,
      fnName: "table.getSortedRowModel",
      memoDeps: () => [table.atoms.sorting?.get(), table.getPreSortedRowModel()],
      fn: () => getSortedRowModel(table, cache) as unknown as RowModel<TFeatures, TData>,
      onAfterUpdate: skipFirstRun(() => table_autoResetPageIndex(table))
    })
  }
}

const getShiftedRowModel: {
  (
    previous: RowModel<TableFeatures, RowData>,
    hint: RowChangeHint
  ): (table: Table<TableFeatures, RowData>) => RowModel<TableFeatures, RowData>
  (
    table: Table<TableFeatures, RowData>,
    previous: RowModel<TableFeatures, RowData>,
    hint: RowChangeHint
  ): RowModel<TableFeatures, RowData>
} = dual(
  3,
  (
    table: Table<TableFeatures, RowData>,
    previous: RowModel<TableFeatures, RowData>,
    { removedIndexes, insertedIndexes }: RowChangeHint
  ): RowModel<TableFeatures, RowData> => {
    const { data } = table.options
    const { rowsById } = previous
    const rows: CoreRow[] = []
    let previousIndex = 0
    let removed = 0
    let inserted = 0

    const skipRemoved = () => {
      while (removedIndexes[removed] === previousIndex) {
        const gone = previous.rows[previousIndex]
        if (gone !== undefined) delete rowsById[gone.id]
        removed++
        previousIndex++
      }
    }

    for (let index = 0; index < data.length; index++) {
      const originalRow = data[index]
      if (originalRow === undefined) continue
      let row: CoreRow | undefined
      if (insertedIndexes[inserted] === index) {
        inserted++
      } else {
        skipRemoved()
        row = previous.rows[previousIndex++]
      }
      if (row !== undefined && getIsReusableRow(row, originalRow)) {
        if (row.index !== index) row.index = index
      } else {
        row = constructRow(table, table.getRowId(originalRow, index), originalRow, index, 0)
        R.assignProperty(rowsById, row.id, row)
      }
      rows[index] = row
    }
    skipRemoved()

    return { rows, flatRows: A.copy(rows), rowsById }
  }
)

const getIsReusableRow: {
  (originalRow: RowData): (row: CoreRow) => boolean
  (row: CoreRow, originalRow: RowData): boolean
} = dual(2, (row: CoreRow, originalRow: RowData): boolean => row.original === originalRow && !patchedRows.has(row))

const getCoreRowModel: {
  (
    previous: RowModel<TableFeatures, RowData> | null
  ): (table: Table<TableFeatures, RowData>) => RowModel<TableFeatures, RowData>
  (
    table: Table<TableFeatures, RowData>,
    previous: RowModel<TableFeatures, RowData> | null
  ): RowModel<TableFeatures, RowData>
} = dual(
  2,
  (
    table: Table<TableFeatures, RowData>,
    previous: RowModel<TableFeatures, RowData> | null
  ): RowModel<TableFeatures, RowData> => {
    const { data, getSubRows } = table.options

    if (previous !== null && getSubRows == null && previous.rows.length === data.length) {
      const rows = A.copy(previous.rows)
      const changedRows: CoreRow[] = []
      let isSameShape = true
      for (let i = 0; i < data.length; i++) {
        const originalRow = data[i]
        const previousRow = rows[i]
        if (originalRow === undefined || previousRow === undefined) {
          isSameShape = false
          break
        }
        if (getIsReusableRow(previousRow, originalRow)) continue
        const id = table.getRowId(originalRow, i)
        if (id !== previousRow.id) {
          isSameShape = false
          break
        }
        const row = constructRow(table, id, originalRow, i, 0)
        rows[i] = row
        changedRows.push(row)
      }

      if (isSameShape) {
        const rowsById = previous.rowsById
        for (const row of changedRows) R.assignProperty(rowsById, row.id, row)
        return { rows, flatRows: A.copy(rows), rowsById }
      }
    }

    const rowModel: RowModel<TableFeatures, RowData> = {
      rows: [],
      flatRows: [],
      rowsById: makeObjectMap<CoreRow>()
    }

    const accessRows: {
      (
        depth: number,
        previousRows: readonly CoreRow[],
        parentRow: CoreRow | undefined
      ): (originalRows: readonly RowData[]) => CoreRow[]
      (
        originalRows: readonly RowData[],
        depth: number,
        previousRows: readonly CoreRow[],
        parentRow: CoreRow | undefined
      ): CoreRow[]
    } = dual(
      4,
      (
        originalRows: readonly RowData[],
        depth: number,
        previousRows: readonly CoreRow[],
        parentRow: CoreRow | undefined
      ): CoreRow[] => {
        const rows: CoreRow[] = []
        for (let i = 0; i < originalRows.length; i++) {
          const originalRow = originalRows[i]
          if (originalRow === undefined) continue
          const previousRow = previousRows[i]
          const row =
            getSubRows == null && previousRow !== undefined && getIsReusableRow(previousRow, originalRow)
              ? previousRow
              : constructRow(
                  table,
                  table.getRowId(originalRow, i, parentRow),
                  originalRow,
                  i,
                  depth,
                  undefined,
                  parentRow?.id
                )
          rowModel.flatRows.push(row)
          R.assignProperty(rowModel.rowsById, row.id, row)
          rows.push(row)

          if (getSubRows != null) {
            const originalSubRows = getSubRows(originalRow, i)
            if (originalSubRows != null) row.originalSubRows = originalSubRows
            if (row.originalSubRows != null && A.isReadonlyArrayNonEmpty(row.originalSubRows)) {
              row.subRows = accessRows(row.originalSubRows, depth + 1, [], row)
            }
          }
        }
        return rows
      }
    )

    rowModel.rows = accessRows(data, 0, previous?.rows ?? [], undefined)
    return rowModel
  }
)

const alphanumericCompares = HashSet.fromIterable<unknown>([
  sortFn_alphanumeric.sort,
  sortFn_alphanumericCaseSensitive.sort
])

const getSortedRowModel: {
  (cache: SortCaches): (table: Table<TableFeatures, RowData>) => RowModel<TableFeatures, RowData>
  (table: Table<TableFeatures, RowData>, cache: SortCaches): RowModel<TableFeatures, RowData>
} = dual(2, (table: Table<TableFeatures, RowData>, cache: SortCaches): RowModel<TableFeatures, RowData> => {
  const preSortedRowModel = table.getPreSortedRowModel()
  const sorting = table.atoms.sorting?.get()
  if (A.isReadonlyArrayEmpty(preSortedRowModel.rows) || sorting == null || A.isReadonlyArrayEmpty(sorting)) {
    return preSortedRowModel
  }

  const resolvedSorting: ResolvedSort[] = []
  for (const sort of sorting) {
    const column = table.getColumn(sort.id)
    if (column == null || !column_getCanSort(column)) continue
    const sortFn = column_getSortFn(column)
    resolvedSorting.push({
      id: sort.id,
      desc: sort.desc,
      invertSorting: column.columnDef.invertSorting === true,
      sortUndefined: column.columnDef.sortUndefined,
      sortFn,
      compareValues: getValueSort(sortFn)
    })
  }
  if (A.isReadonlyArrayEmpty(resolvedSorting)) return preSortedRowModel

  const sortedFlatRows: SortedRow[] = []

  const isCacheable =
    preSortedRowModel.flatRows.length === preSortedRowModel.rows.length &&
    A.every(resolvedSorting, ({ sortUndefined }) => sortUndefined !== "first" && sortUndefined !== "last")
  const previous = cache.current
  cache.current = null

  const unfilteredRowModel = table.getPreFilteredRowModel()
  const unfilteredRows = unfilteredRowModel.rows
  const isFlat =
    preSortedRowModel.flatRows.length === preSortedRowModel.rows.length &&
    unfilteredRowModel.flatRows.length === unfilteredRows.length
  const isFiltered = preSortedRowModel.rows !== unfilteredRows

  let unfiltered =
    isFlat && cache.unfiltered !== null
      ? getUpdatedUnfilteredCache(table, cache.unfiltered, unfilteredRows, resolvedSorting)
      : null
  if (
    unfiltered !== null &&
    !getIsSameSorting(unfiltered.sorting, resolvedSorting) &&
    !(isCacheable && getIsFlippedSorting(unfiltered.sorting, resolvedSorting))
  ) {
    unfiltered = null
  }
  cache.unfiltered = unfiltered

  const previousFiltered = cache.filtered
  cache.filtered = null

  if (unfiltered !== null) {
    const sorting = A.map(resolvedSorting, ({ id, desc }) => ({ id, desc }))
    const rowsById = preSortedRowModel.rowsById
    let order: number[]

    if (
      isFiltered &&
      isCacheable &&
      previousFiltered?.rows === preSortedRowModel.rows &&
      getIsFlippedSorting(previousFiltered.sorting, resolvedSorting)
    ) {
      order = getFlippedOrder(previousFiltered.order, unfiltered.getIsTie)
    } else {
      if (!getIsSameSorting(unfiltered.sorting, resolvedSorting)) {
        unfiltered = {
          ...unfiltered,
          sorting,
          order: getFlippedOrder(unfiltered.order, unfiltered.getIsTie)
        }
        cache.unfiltered = unfiltered
      }
      if (isCacheable && !isFiltered) cache.current = unfiltered

      if (isFiltered) {
        order = []
        for (const index of unfiltered.order) {
          const row = unfilteredRows[index]
          if (row !== undefined && rowsById[row.id] === row) order.push(index)
        }
      } else {
        order = unfiltered.order
      }
    }

    if (isFiltered) {
      cache.filtered = { rows: preSortedRowModel.rows, sorting, order }
    }

    const rows: SortedRow[] = []
    for (const index of order) {
      const row = unfilteredRows[index]
      if (row !== undefined) rows.push(row)
    }
    return { rows, flatRows: A.copy(rows), rowsById }
  }

  function getRowsComparator(rows: SortedRow[]) {
    const rawValues = A.map(resolvedSorting, (sort) =>
      sort.compareValues != null || (sort.sortUndefined !== undefined && sort.sortUndefined !== false)
        ? A.map(rows, getColumnValueReader(table.getColumn(sort.id)))
        : null
    )
    const sortValues = A.map(resolvedSorting, (sort, sortIndex) => {
      const values = rawValues[sortIndex]
      if (sort.compareValues == null || values == null) return null
      const resolve = sort.sortFn.resolveDataValue
      return resolve != null ? A.map(values, (value) => resolve(value)) : values
    })

    const sortKeys = A.map(resolvedSorting, (sort, sortIndex) => {
      const values = sortValues[sortIndex]
      return values != null && HashSet.has(alphanumericCompares, sort.compareValues)
        ? getAlphanumericSortKeys(values)
        : null
    })

    return (a: number, b: number) => {
      const rowA = rows[a]
      const rowB = rows[b]
      if (rowA === undefined || rowB === undefined) return 0
      for (let i = 0; i < resolvedSorting.length; i++) {
        const sort = resolvedSorting[i]
        if (sort === undefined) continue
        let sortInt = 0

        const values = rawValues[i]
        if (sort.sortUndefined !== undefined && sort.sortUndefined !== false && values != null) {
          const isAUndefined = values[a] === undefined
          const isBUndefined = values[b] === undefined
          if (isAUndefined && isBUndefined) continue
          if (isAUndefined || isBUndefined) {
            if (sort.sortUndefined === "first") return isAUndefined ? -1 : 1
            if (sort.sortUndefined === "last") return isAUndefined ? 1 : -1
            sortInt = isAUndefined ? sort.sortUndefined : -sort.sortUndefined
          }
        }

        const keys = sortKeys[i]
        if (sortInt === 0 && keys != null) {
          sortInt = compareBasic(keys[a], keys[b])
        } else if (sortInt === 0) {
          const values = sortValues[i]
          sortInt =
            values != null && sort.compareValues != null
              ? sort.compareValues(values[a], values[b], rowA, rowB, sort.id)
              : sort.sortFn(rowA, rowB, sort.id)
        }

        if (sortInt !== 0) {
          if (sort.desc) sortInt *= -1
          if (sort.invertSorting) sortInt *= -1
          return sortInt
        }
      }
      return 0
    }
  }

  const sortRows: {
    (isTopLevel: boolean): (rows: SortedRow[]) => SortedRows
    (rows: SortedRow[], isTopLevel: boolean): SortedRows
  } = dual(2, (rows: SortedRow[], isTopLevel: boolean): SortedRows => {
    let order: number[]
    let getIsTie: SortCache["getIsTie"]

    if (
      isTopLevel &&
      previous !== null &&
      previous.rows === rows &&
      getIsFlippedSorting(previous.sorting, resolvedSorting)
    ) {
      order = getFlippedOrder(previous.order, previous.getIsTie)
      getIsTie = previous.getIsTie
    } else {
      const compare = getRowsComparator(rows)
      order = A.sort(
        A.map(rows, (_, index) => index),
        Order.make((a: number, b: number) => Num.sign(compare(a, b) || (rows[a]?.index ?? 0) - (rows[b]?.index ?? 0)))
      )
      getIsTie = dual(2, (a: number, b: number): boolean => compare(a, b) === 0)
    }

    if (isTopLevel) {
      const sortCache: SortCache = {
        rows,
        sorting: A.map(resolvedSorting, ({ id, desc }) => ({ id, desc })),
        order,
        getIsTie
      }
      if (isCacheable) cache.current = sortCache
      if (isFlat && !isFiltered) cache.unfiltered = sortCache
    }

    const sortedRows: SortedRow[] = []
    let changed = false
    for (const index of order) {
      const row = rows[index]
      if (row === undefined) continue
      if (row !== rows[sortedRows.length]) changed = true
      const flatIndex = sortedFlatRows.length
      sortedFlatRows.push(row)
      sortedRows.push(row)

      if (A.isReadonlyArrayNonEmpty(row.subRows)) {
        const sortedSubRows = sortRows(row.subRows, false)
        if (sortedSubRows.changed) {
          const cloned = Object.create(Object.getPrototypeOf(row))
          copyInstancePropertiesWithoutMemos(cloned, row)
          cloned.subRows = sortedSubRows.rows
          sortedRows[sortedRows.length - 1] = cloned
          sortedFlatRows[flatIndex] = cloned
          changed = true
        }
      }
    }
    return { rows: sortedRows, changed }
  })

  return {
    rows: sortRows(preSortedRowModel.rows, true).rows,
    flatRows: sortedFlatRows,
    rowsById: preSortedRowModel.rowsById
  }
})

function getValueSort(sortFn: SortedRowFn) {
  return "sort" in sortFn && typeof sortFn.sort === "function"
    ? (sortFn.sort as SortFnDef<TableFeatures, RowData>["sort"])
    : null
}

const MAX_RESORTED_SHARE = 1 / 8

const getUpdatedUnfilteredCache: {
  (
    cache: SortCache,
    rows: SortedRow[],
    sorting: ResolvedSort[]
  ): (table: Table<TableFeatures, RowData>) => SortCache | null
  (table: Table<TableFeatures, RowData>, cache: SortCache, rows: SortedRow[], sorting: ResolvedSort[]): SortCache | null
} = dual(
  4,
  (
    table: Table<TableFeatures, RowData>,
    cache: SortCache,
    rows: SortedRow[],
    sorting: ResolvedSort[]
  ): SortCache | null => {
    if (cache.rows === rows) return cache
    if (cache.rows.length !== rows.length) return null
    if (
      cache.sorting.length !== sorting.length ||
      A.some(cache.sorting, (sort, index) => sort.id !== sorting[index]?.id)
    ) {
      return null
    }

    const columns = A.map(sorting, (sort) => table.getColumn(sort.id))
    if (A.some(columns, (column) => column?.accessorFn == null)) return null
    const readValues = A.map(columns, (column) => getColumnValueReader(column))
    const maxChanged = Math.max(1, Math.floor(rows.length * MAX_RESORTED_SHARE))

    const changed: number[] = []
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index]
      const previousRow = cache.rows[index]
      if (row === previousRow) continue
      if (row === undefined || previousRow === undefined || row.id !== previousRow.id) return null
      const isChanged =
        patchedRows.has(previousRow) ||
        A.some(readValues, (readValue) => !Object.is(readValue(row), readValue(previousRow)))
      if (!isChanged) continue
      changed.push(index)
      if (changed.length > maxChanged) return null
    }
    if (A.isReadonlyArrayEmpty(changed)) return { ...cache, rows }

    const cachedSorting = A.map(sorting, (sort, index) => ({
      ...sort,
      desc: cache.sorting[index]?.desc ?? sort.desc
    }))
    const compare = getLazyRowsComparator(rows, cachedSorting, readValues)
    const compareWithTie: {
      (b: number): (a: number) => number
      (a: number, b: number): number
    } = dual(2, (a: number, b: number): number => compare(a, b) || (rows[a]?.index ?? 0) - (rows[b]?.index ?? 0))

    const changedSet = MutableHashSet.fromIterable(changed)
    const remaining = A.filter(cache.order, (index) => !MutableHashSet.has(changedSet, index))
    const sortedChanged = A.sort(
      changed,
      Order.make((a: number, b: number) => Num.sign(compareWithTie(a, b)))
    )

    const order: number[] = []
    let from = 0
    for (const index of sortedChanged) {
      let low = from
      let high = remaining.length
      while (low < high) {
        const middle = (low + high) >> 1
        if (compareWithTie(remaining[middle] as number, index) <= 0) {
          low = middle + 1
        } else {
          high = middle
        }
      }
      for (; from < low; from++) order.push(remaining[from] as number)
      order.push(index)
    }
    for (; from < remaining.length; from++) order.push(remaining[from] as number)

    return {
      rows,
      sorting: cache.sorting,
      order,
      getIsTie: dual(2, (a: number, b: number): boolean => compare(a, b) === 0)
    }
  }
)

const getLazyRowsComparator: {
  (
    sorting: ResolvedSort[],
    readValues: ((row: SortedRow) => unknown)[]
  ): (rows: SortedRow[]) => (a: number, b: number) => number
  (
    rows: SortedRow[],
    sorting: ResolvedSort[],
    readValues: ((row: SortedRow) => unknown)[]
  ): (a: number, b: number) => number
} = dual(
  3,
  (
    rows: SortedRow[],
    sorting: ResolvedSort[],
    readValues: ((row: SortedRow) => unknown)[]
  ): ((a: number, b: number) => number) =>
    (a: number, b: number) => {
      const rowA = rows[a]
      const rowB = rows[b]
      if (rowA === undefined || rowB === undefined) return 0
      for (let i = 0; i < sorting.length; i++) {
        const sort = sorting[i]
        const readValue = readValues[i]
        if (sort === undefined || readValue === undefined) continue
        let sortInt = 0

        const valueA = readValue(rowA)
        const valueB = readValue(rowB)
        if (sort.sortUndefined !== undefined && sort.sortUndefined !== false) {
          const isAUndefined = valueA === undefined
          const isBUndefined = valueB === undefined
          if (isAUndefined && isBUndefined) continue
          if (isAUndefined || isBUndefined) {
            if (sort.sortUndefined === "first") return isAUndefined ? -1 : 1
            if (sort.sortUndefined === "last") return isAUndefined ? 1 : -1
            sortInt = isAUndefined ? sort.sortUndefined : -sort.sortUndefined
          }
        }

        if (sortInt === 0) {
          if (sort.compareValues != null) {
            const resolve = sort.sortFn.resolveDataValue
            sortInt = sort.compareValues(
              resolve != null ? resolve(valueA) : valueA,
              resolve != null ? resolve(valueB) : valueB,
              rowA,
              rowB,
              sort.id
            )
          } else {
            sortInt = sort.sortFn(rowA, rowB, sort.id)
          }
        }

        if (sortInt !== 0) {
          if (sort.desc) sortInt *= -1
          if (sort.invertSorting) sortInt *= -1
          return sortInt
        }
      }
      return 0
    }
)

const getIsSameSorting: {
  (sorting: ResolvedSort[]): (previous: SortCache["sorting"]) => boolean
  (previous: SortCache["sorting"], sorting: ResolvedSort[]): boolean
} = dual(
  2,
  (previous: SortCache["sorting"], sorting: ResolvedSort[]): boolean =>
    previous.length === sorting.length &&
    A.every(sorting, (sort, index) => sort.id === previous[index]?.id && sort.desc === previous[index]?.desc)
)

const getIsFlippedSorting: {
  (sorting: ResolvedSort[]): (previous: SortCache["sorting"]) => boolean
  (previous: SortCache["sorting"], sorting: ResolvedSort[]): boolean
} = dual(
  2,
  (previous: SortCache["sorting"], sorting: ResolvedSort[]): boolean =>
    previous.length === sorting.length &&
    A.every(sorting, (sort, index) => sort.id === previous[index]?.id && sort.desc !== previous[index]?.desc)
)

const getFlippedOrder: {
  (getIsTie: (a: number, b: number) => boolean): (order: number[]) => number[]
  (order: number[], getIsTie: (a: number, b: number) => boolean): number[]
} = dual(2, (order: number[], getIsTie: (a: number, b: number) => boolean): number[] => {
  const flipped: number[] = []
  let groupEnd = order.length
  for (let index = order.length - 1; index >= 0; index--) {
    const current = order[index]
    const previous = order[index - 1]
    if (current === undefined) continue
    if (previous === undefined || !getIsTie(previous, current)) {
      for (let i = index; i < groupEnd; i++) {
        const rowIndex = order[i]
        if (rowIndex !== undefined) flipped.push(rowIndex)
      }
      groupEnd = index
    }
  }
  return flipped
})

function getAlphanumericSortKeys(values: unknown[]) {
  const keys: string[] = []
  for (const value of values) {
    const key = getAlphanumericSortKey(value)
    if (key === null) return null
    keys.push(key)
  }
  return keys
}

function getAlphanumericSortKey(value: unknown) {
  if (typeof value !== "string") return null
  let key = ""
  let index = 0
  while (index < value.length) {
    const code = O.getOrElse(Str.charCodeAt(value, index), () => Number.NaN)
    if (code === 0 || code >= 0xff) return null
    const isNumeric = getIsDigit(code)
    let end = index + 1
    while (
      end < value.length &&
      Str.charCodeAt(value, end).pipe(
        O.getOrElse(() => Number.NaN),
        getIsDigit
      ) === isNumeric
    ) {
      end++
    }
    if (isNumeric) {
      let start = index
      while (start < end && O.getOrElse(Str.charCodeAt(value, start), () => Number.NaN) === 48) start++
      const digitCount = end - start
      if (digitCount > 15) return null
      key += `\u00ff${String.fromCharCode(48 + digitCount)}${pipe(value, Str.slice(start, end))}`
    } else {
      key += `${pipe(value, Str.slice(index, end))}\u0000`
    }
    index = end
  }
  return key
}

function getIsDigit(code: number) {
  return Num.between(code, { minimum: 48, maximum: 57 })
}

const compareBasic: {
  (b: unknown): (a: unknown) => 0 | 1 | -1
  (a: unknown, b: unknown): 0 | 1 | -1
} = dual(2, (a: unknown, b: unknown): 0 | 1 | -1 => (a === b ? 0 : (a as number) > (b as number) ? 1 : -1))
