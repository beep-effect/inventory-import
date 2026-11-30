/**
 * Local change: its native Map and Set moved to Effect's collections (collections:check, 2026-11-29); no longer as its
 * registry has it.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { ColumnDef, RowData } from "@tanstack/react-table"

import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import {
  getColumnFilterParser,
  getColumnFilters,
  getSortingStateParser
} from "@inventory/ui/components/data-table/data-table-parsers"
import type { LoaderInput, SingleParser } from "@inventory/ui/components/data-table/data-table-state"
import {
  createLoader,
  createParser,
  parseAsInteger,
  parseAsString,
  parseAsStringEnum
} from "@inventory/ui/components/data-table/data-table-state"
import type {
  ColumnSortItem,
  DataTableColumnConfig,
  DataTableColumnConfigs,
  DataTableQuery,
  FilterVariant,
  FilterableColumnId,
  JoinOperator,
  SortableColumnId
} from "@inventory/ui/components/data-table/data-table-types"
import {
  DEFAULT_PAGE_SIZE_OPTIONS,
  JOIN_OPERATORS,
  getColumnId,
  getFilterVariant
} from "@inventory/ui/components/data-table/data-table-utils"

const DEFAULT_PAGE_SIZE = 10

const DATA_TABLE_KEYS = ["page", "perPage", "sort", "joinOperator", "search"] as const

type DataTableKey = (typeof DATA_TABLE_KEYS)[number]

type KnownColumnConfigs<TColumns> = {
  [K in keyof TColumns]: Record<Exclude<keyof TColumns[K], keyof DataTableColumnConfig>, never>
}

type ConfigQuery<TColumns extends DataTableColumnConfigs> = DataTableQuery<
  FilterableColumnId<TColumns>,
  SortableColumnId<TColumns>
>

type ColumnFilterParser<TColumnId extends string> = ReturnType<typeof getColumnFilterParser<TColumnId>>

export interface DataTableConfigOptions<TColumns extends DataTableColumnConfigs> {
  // Local change: `| undefined`, so a config built by `createDataTableConfig` (whose `id` is `string | undefined`)
  // can be handed to `useDataTable` under this repo's exact optional property types.
  id?: string | undefined
  columns: TColumns & KnownColumnConfigs<TColumns>
  defaultSorting?: ColumnSortItem<NoInfer<SortableColumnId<TColumns>>>[]
  defaultPageSize?: number
  pageSizeOptions?: readonly number[]
  defaultJoinOperator?: JoinOperator
  enableGlobalFilter?: boolean
}

export interface DataTableConfig<TColumns extends DataTableColumnConfigs = DataTableColumnConfigs> {
  readonly id: string | undefined
  readonly columns: TColumns
  readonly defaultSorting: ColumnSortItem<SortableColumnId<TColumns>>[]
  readonly defaultPageSize: number
  readonly pageSizeOptions: readonly number[]
  readonly defaultJoinOperator: JoinOperator
  readonly enableGlobalFilter: boolean
  readonly filterVariants: Record<FilterableColumnId<TColumns>, FilterVariant>
  readonly stateParsers: ReturnType<typeof getStateParsers>
  readonly filterParsers: Record<string, ColumnFilterParser<string>>
  readonly urlKeys: Record<DataTableKey | FilterableColumnId<TColumns>, string>
  parse(search: LoaderInput): ConfigQuery<TColumns>
}

export type DataTableConfigInput = Omit<DataTableConfigOptions<DataTableColumnConfigs>, "columns">

export type InferDataTableQuery<TConfig extends { parse: (search: never) => unknown }> = ReturnType<TConfig["parse"]>

export function createDataTableConfig<const TColumns extends DataTableColumnConfigs>({
  id,
  columns,
  defaultSorting = [],
  defaultPageSize = DEFAULT_PAGE_SIZE,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
  defaultJoinOperator = "and",
  enableGlobalFilter = true
}: DataTableConfigOptions<TColumns>): DataTableConfig<TColumns> {
  if (P.isString(id) && Str.isEmpty(id)) {
    throw new Error("Data table id must not be empty.")
  }

  const filterVariants = getFilterVariants<TColumns>(columns)
  const filterableIds = getKeys(filterVariants)
  const reservedId = filterableIds.find(getIsDataTableKey)
  if (reservedId !== undefined) {
    throw new Error(
      `Data table column id "${reservedId}" is reserved for the ${reservedId} query key. Rename the column or turn off its filter.`
    )
  }

  const sortableIds = getSortableIds<TColumns>(columns)
  const stateParsers = getStateParsers({
    sortableIds,
    defaultSorting,
    defaultPageSize,
    pageSizeOptions,
    defaultJoinOperator
  })
  const filterParsers: Record<string, ColumnFilterParser<string>> = fromKeys(filterableIds, (columnId) =>
    getColumnFilterParser<string>(columnId, filterVariants[columnId])
  )

  const prefix = id === undefined ? "" : `${id}.`
  const urlKeys = fromKeys([...DATA_TABLE_KEYS, ...filterableIds], (key) => `${prefix}${key}`)

  const load = createLoader({ ...stateParsers, ...filterParsers }, { urlKeys })

  return Object.freeze({
    id,
    columns,
    defaultSorting,
    defaultPageSize,
    pageSizeOptions,
    defaultJoinOperator,
    enableGlobalFilter,
    filterVariants,
    stateParsers,
    filterParsers,
    urlKeys,
    parse(search: LoaderInput) {
      const values = load(search)
      return {
        page: values.page,
        perPage: values.perPage,
        sorting: values.sort.flatMap(({ id, desc }) => (getIsOneOf(id, sortableIds) ? [{ id, desc }] : [])),
        filters: getColumnFilters(filterableIds, values),
        joinOperator: values.joinOperator,
        globalFilter: enableGlobalFilter ? values.search : ""
      }
    }
  })
}

export function getIsDataTableConfig(
  config: DataTableConfigInput | undefined
): config is DataTableConfigInput & Omit<DataTableConfig, "parse"> {
  return config !== undefined && "stateParsers" in config
}

export const applyColumnConfig: {
  (
    configs: DataTableColumnConfigs
  ): <TData extends RowData>(column: ColumnDef<DataTableFeatures, TData>) => ColumnDef<DataTableFeatures, TData>
  <TData extends RowData>(
    column: ColumnDef<DataTableFeatures, TData>,
    configs: DataTableColumnConfigs
  ): ColumnDef<DataTableFeatures, TData>
} = dual(
  2,
  <TData extends RowData>(
    column: ColumnDef<DataTableFeatures, TData>,
    configs: DataTableColumnConfigs
  ): ColumnDef<DataTableFeatures, TData> => {
    if (getIsGroupColumn(column)) {
      return {
        ...column,
        columns: column.columns.map((child) => applyColumnConfig(child, configs))
      }
    }

    const columnId = getColumnId(column)
    const config = columnId !== undefined && Object.hasOwn(configs, columnId) ? configs[columnId] : undefined
    if (!config) {
      return { ...column, enableColumnFilter: false, enableSorting: false }
    }
    const { enableSorting, ...meta } = config

    return {
      ...column,
      enableColumnFilter: config.variant !== undefined,
      enableSorting: enableSorting !== false,
      meta: { ...column.meta, ...meta }
    }
  }
)

export function getColumnConfigs<TData extends RowData>(columns: readonly ColumnDef<DataTableFeatures, TData>[]) {
  const configs: DataTableColumnConfigs = {}

  for (const column of getLeafColumns(columns)) {
    const columnId = getColumnId(column)
    if (!columnId) continue
    configs[columnId] = getColumnConfig(column)
  }

  return configs
}

export const getConfigInputKey: {
  (
    config: DataTableConfigInput
  ): <TData extends RowData>(columns: readonly ColumnDef<DataTableFeatures, TData>[]) => string
  <TData extends RowData>(columns: readonly ColumnDef<DataTableFeatures, TData>[], config: DataTableConfigInput): string
} = dual(
  2,
  <TData extends RowData>(
    columns: readonly ColumnDef<DataTableFeatures, TData>[],
    config: DataTableConfigInput
  ): string => {
    return JSON.stringify({ ...config, columns: getColumnConfigs(columns) })
  }
)

export function createConfigFromInputKey(key: string) {
  const options: DataTableConfigOptions<DataTableColumnConfigs> = JSON.parse(key)
  return createDataTableConfig(options)
}

export const getUnmatchedConfigIds: {
  <TData extends RowData>(
    columns: readonly ColumnDef<DataTableFeatures, TData>[]
  ): (configs: DataTableColumnConfigs) => string[]
  <TData extends RowData>(
    configs: DataTableColumnConfigs,
    columns: readonly ColumnDef<DataTableFeatures, TData>[]
  ): string[]
} = dual(
  2,
  <TData extends RowData>(
    configs: DataTableColumnConfigs,
    columns: readonly ColumnDef<DataTableFeatures, TData>[]
  ): string[] => {
    const columnIds = HashSet.fromIterable(getLeafColumns(columns).map((column) => getColumnId(column)))
    return Object.keys(configs).filter((columnId) => !HashSet.has(columnIds, columnId))
  }
)

function getFilterVariants<TColumns extends DataTableColumnConfigs>(columns: TColumns) {
  const variants: Record<string, FilterVariant> = {}

  for (const [columnId, config] of Object.entries(columns)) {
    if (config.variant) variants[columnId] = config.variant
  }

  return variants as Record<FilterableColumnId<TColumns>, FilterVariant>
}

function getSortableIds<TColumns extends DataTableColumnConfigs>(columns: TColumns) {
  return Object.keys(columns).filter(
    (columnId) => columns[columnId]?.enableSorting !== false
  ) as SortableColumnId<TColumns>[]
}

function getKeys<TKey extends string>(record: Record<TKey, unknown>) {
  return Object.keys(record) as TKey[]
}

const fromKeys: {
  <TKey extends string, TValue>(getValue: (key: TKey) => TValue): (keys: readonly TKey[]) => Record<TKey, TValue>
  <TKey extends string, TValue>(keys: readonly TKey[], getValue: (key: TKey) => TValue): Record<TKey, TValue>
} = dual(
  2,
  <TKey extends string, TValue>(keys: readonly TKey[], getValue: (key: TKey) => TValue): Record<TKey, TValue> => {
    return Object.fromEntries(keys.map((key) => [key, getValue(key)])) as Record<TKey, TValue>
  }
)

interface StateParsersOptions {
  sortableIds: string[]
  defaultSorting: ColumnSortItem[]
  defaultPageSize: number
  pageSizeOptions: readonly number[]
  defaultJoinOperator: JoinOperator
}

function getStateParsers({
  sortableIds,
  defaultSorting,
  defaultPageSize,
  pageSizeOptions,
  defaultJoinOperator
}: StateParsersOptions) {
  const maxPageSize = Math.max(defaultPageSize, ...pageSizeOptions)

  return {
    page: getIntegerParser(1, {}).withDefault(1),
    perPage: getIntegerParser(1, { max: maxPageSize }).withDefault(defaultPageSize),
    sort: getSortingStateParser(sortableIds).withDefault(defaultSorting),
    joinOperator: parseAsStringEnum([...JOIN_OPERATORS]).withDefault(defaultJoinOperator),
    search: parseAsString.withDefault("")
  } satisfies Record<DataTableKey, unknown>
}

type IntegerParserOptions = { readonly max?: number | undefined }

const getIntegerParser: {
  (options: IntegerParserOptions): (min: number) => SingleParser<number>
  (min: number, options: IntegerParserOptions): SingleParser<number>
} = dual(2, (min: number, { max = Number.POSITIVE_INFINITY }: IntegerParserOptions): SingleParser<number> => {
  return createParser({
    parse: (value) => {
      const number = parseAsInteger.parse(value)
      return number !== null && number >= min && number <= max ? number : null
    },
    serialize: String
  })
})

function getIsDataTableKey(key: string): key is DataTableKey {
  return getIsOneOf(key, DATA_TABLE_KEYS)
}

const getIsOneOf: {
  <TValue extends string>(values: readonly TValue[]): (value: string) => value is TValue
  <TValue extends string>(value: string, values: readonly TValue[]): value is TValue
} = dual(2, <TValue extends string>(value: string, values: readonly TValue[]): value is TValue => {
  return values.some((item) => item === value)
})

function getLeafColumns<TData extends RowData>(
  columns: readonly ColumnDef<DataTableFeatures, TData>[]
): ColumnDef<DataTableFeatures, TData>[] {
  return columns.flatMap((column) => (getIsGroupColumn(column) ? getLeafColumns(column.columns) : [column]))
}

function getColumnConfig<TData extends RowData>(column: ColumnDef<DataTableFeatures, TData>): DataTableColumnConfig {
  const hasAccessor = "accessorKey" in column || "accessorFn" in column
  const enableSorting = hasAccessor && column.enableSorting !== false
  if (!column.enableColumnFilter) return { enableSorting }

  return { enableSorting, variant: getFilterVariant(column.meta) }
}

function getIsGroupColumn<TData extends RowData>(
  column: ColumnDef<DataTableFeatures, TData>
): column is ColumnDef<DataTableFeatures, TData> & {
  columns: ColumnDef<DataTableFeatures, TData>[]
} {
  return "columns" in column && Array.isArray(column.columns)
}
