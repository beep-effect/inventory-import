/**
 * Builds a table configuration from its columns and query options. It associates column IDs with parsers and
 * reports configuration IDs that do not match a column.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { ColumnDef, RowData } from "@tanstack/react-table"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { stringify } from "@inventory/ui/Json.rules"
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
  FilterVariants,
  JOIN_OPERATORS,
  getColumnId,
  getFilterVariant
} from "@inventory/ui/components/data-table/data-table-utils"

import { $I } from "../../internal/identity.ts"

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

/**
 * Column settings and query defaults used to configure a table.
 *
 * @category models
 */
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

/**
 * The configured column metadata and query parser shared by table consumers.
 *
 * @category models
 */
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

/**
 * Table configuration options supplied independently of the column definitions.
 *
 * @category models
 */
export type DataTableConfigInput = Omit<DataTableConfigOptions<DataTableColumnConfigs>, "columns">

/**
 * The query type produced by a particular table configuration’s parser.
 *
 * @category models
 */
export type InferDataTableQuery<TConfig extends { parse: (search: never) => unknown }> = ReturnType<TConfig["parse"]>

/**
 * Build column-aware query parsers and defaults for a records table.
 *
 * @category constructors
 */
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
  const reservedId = A.findFirst(filterableIds, getIsDataTableKey)
  if (O.isSome(reservedId)) {
    throw new Error(
      `Data table column id "${reservedId.value}" is reserved for the ${reservedId.value} query key. Rename the column or turn off its filter.`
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
        sorting: A.flatMap(values.sort, ({ id, desc }) => (getIsOneOf(id, sortableIds) ? [{ id, desc }] : [])),
        filters: getColumnFilters(filterableIds, values),
        joinOperator: values.joinOperator,
        globalFilter: enableGlobalFilter ? values.search : ""
      }
    }
  })
}

/**
 * Recognize a prepared table configuration.
 *
 * @category predicates
 */
export function getIsDataTableConfig(
  config: DataTableConfigInput | undefined
): config is DataTableConfigInput & Omit<DataTableConfig, "parse"> {
  return config !== undefined && "stateParsers" in config
}

/**
 * Apply the configured sorting and filter settings to a column definition.
 *
 * @category combinators
 */
export const applyColumnConfig: {
  /**
   * Data-last. Enabling a configured text filter.
   *
   * **Example** (Enabling a configured text filter)
   *
   * ```ts
   * import { applyColumnConfig } from "@inventory/ui/components/data-table/data-table-config"
   *
   * const column = applyColumnConfig({ sku: { variant: "text" } })({ id: "sku" })
   * column.enableColumnFilter // => true
   * ```
   */
  (
    configs: DataTableColumnConfigs
  ): <TData extends RowData>(column: ColumnDef<DataTableFeatures, TData>) => ColumnDef<DataTableFeatures, TData>
  /**
   * Data-first. Disabling sorting for an unconfigured column.
   *
   * **Example** (Disabling sorting for an unconfigured column)
   *
   * ```ts
   * import { applyColumnConfig } from "@inventory/ui/components/data-table/data-table-config"
   *
   * applyColumnConfig({ id: "price" }, {}).enableSorting // => false
   * ```
   */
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
        columns: A.map(column.columns, (child) => applyColumnConfig(child, configs))
      }
    }

    const columnId = getColumnId(column)
    const config = columnId === undefined ? undefined : O.getOrUndefined(R.get(configs, columnId))
    if (config === undefined) {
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

/**
 * Read the table settings represented by its column definitions.
 *
 * @category getters
 */
export function getColumnConfigs<TData extends RowData>(columns: readonly ColumnDef<DataTableFeatures, TData>[]) {
  const configs: DataTableColumnConfigs = R.empty<string, DataTableColumnConfig>()

  for (const column of getLeafColumns(columns)) {
    const columnId = getColumnId(column)
    if (columnId === undefined || Str.isEmpty(columnId)) continue
    configs[columnId] = getColumnConfig(column)
  }

  return configs
}

/**
 * Encode table options and column settings in a reusable configuration key.
 *
 * @category converting
 */
export const getConfigInputKey: {
  /**
   * Data-last. Distinguishing two table identities.
   *
   * **Example** (Distinguishing two table identities)
   *
   * ```ts
   * import { getConfigInputKey } from "@inventory/ui/components/data-table/data-table-config"
   *
   * getConfigInputKey({ id: "items" })([]) === getConfigInputKey({ id: "vendors" })([]) // => false
   * ```
   */
  (
    config: DataTableConfigInput
  ): <TData extends RowData>(columns: readonly ColumnDef<DataTableFeatures, TData>[]) => string
  /**
   * Data-first. Writing an empty configuration with an empty column map.
   *
   * **Example** (Writing an empty configuration with an empty column map)
   *
   * ```ts
   * import { getConfigInputKey } from "@inventory/ui/components/data-table/data-table-config"
   *
   * getConfigInputKey([], {}) // => '{"columns":{}}'
   * ```
   */
  <TData extends RowData>(columns: readonly ColumnDef<DataTableFeatures, TData>[], config: DataTableConfigInput): string
} = dual(
  2,
  <TData extends RowData>(
    columns: readonly ColumnDef<DataTableFeatures, TData>[],
    config: DataTableConfigInput
  ): string => stringify({ ...config, columns: getColumnConfigs(columns) })
)

const JoinOperators = LiteralKit(JOIN_OPERATORS)

/** What `getConfigInputKey` writes: a config input with its columns' configs, read back as JSON. */
class ConfigInputKey extends S.Opaque<ConfigInputKey, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.optionalKey(S.String),
    columns: S.Record(
      S.String,
      S.Struct({ enableSorting: S.optionalKey(S.Boolean), variant: S.optionalKey(FilterVariants) })
    ),
    defaultSorting: S.Struct({ id: S.String, desc: S.Boolean }).pipe(S.Array, S.mutable, S.optionalKey),
    // JSON holds finite numbers only.
    defaultPageSize: S.optionalKey(S.Finite),
    pageSizeOptions: S.Finite.pipe(S.Array, S.optionalKey),
    defaultJoinOperator: S.optionalKey(JoinOperators),
    enableGlobalFilter: S.optionalKey(S.Boolean)
  }).pipe(
    $I.annotate("ConfigInputKey", {
      description: "A data table's config input and its columns' configs, as its key holds them."
    })
  )
) {
  static readonly FromJson = S.fromJsonString(ConfigInputKey).pipe(
    withStatics((codec) => ({
      decodeResult: S.decodeResult(codec)
    }))
  )
}

/**
 * Reconstruct a table configuration from its encoded key.
 *
 * @category converting
 */
export function createConfigFromInputKey(key: string) {
  // The key is only ever written by `getConfigInputKey`; one it did not write throws, as `JSON.parse` threw.
  const options: DataTableConfigOptions<DataTableColumnConfigs> = Result.getOrThrowWith(
    ConfigInputKey.FromJson.decodeResult(key),
    identity
  )
  return createDataTableConfig(options)
}

/**
 * Find configured column identifiers without a corresponding column.
 *
 * @category getters
 */
export const getUnmatchedConfigIds: {
  /**
   * Data-last. Ignoring an entry whose column exists.
   *
   * **Example** (Ignoring an entry whose column exists)
   *
   * ```ts
   * import { getUnmatchedConfigIds } from "@inventory/ui/components/data-table/data-table-config"
   *
   * getUnmatchedConfigIds([{ id: "sku" }])({ sku: {} }) // => []
   * ```
   */
  <TData extends RowData>(
    columns: readonly ColumnDef<DataTableFeatures, TData>[]
  ): (configs: DataTableColumnConfigs) => string[]
  /**
   * Data-first. Reporting a removed column still present in the configuration.
   *
   * **Example** (Reporting a removed column still present in the configuration)
   *
   * ```ts
   * import { getUnmatchedConfigIds } from "@inventory/ui/components/data-table/data-table-config"
   *
   * getUnmatchedConfigIds({ sku: {}, price: {} }, [{ id: "sku" }]) // => ["price"]
   * ```
   */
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
    const columnIds = HashSet.fromIterable(A.map(getLeafColumns(columns), (column) => getColumnId(column)))
    return A.filter(R.keys(configs), (columnId) => !HashSet.has(columnIds, columnId))
  }
)

function getFilterVariants<TColumns extends DataTableColumnConfigs>(columns: TColumns) {
  const variants = R.empty<string, FilterVariant>()

  for (const [columnId, config] of R.toEntries(columns)) {
    if (config.variant !== undefined) variants[columnId] = config.variant
  }

  return variants as Record<FilterableColumnId<TColumns>, FilterVariant>
}

function getSortableIds<TColumns extends DataTableColumnConfigs>(columns: TColumns) {
  return A.filter(
    R.keys(columns),
    (columnId) => columns[columnId]?.enableSorting !== false
  ) as SortableColumnId<TColumns>[]
}

function getKeys<TKey extends string>(record: Record<TKey, unknown>) {
  return R.keys(record)
}

const fromKeys: {
  <TKey extends string, TValue>(
    getValue: (key: TKey) => TValue
  ): (keys: readonly TKey[]) => Record<R.ReadonlyRecord.NonLiteralKey<TKey>, TValue>
  <TKey extends string, TValue>(
    keys: readonly TKey[],
    getValue: (key: TKey) => TValue
  ): Record<R.ReadonlyRecord.NonLiteralKey<TKey>, TValue>
} = dual(2, <TKey extends string, TValue>(keys: readonly TKey[], getValue: (key: TKey) => TValue) =>
  R.fromIterableWith(keys, (key) => [key, getValue(key)])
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
} = dual(2, (min: number, { max = Number.POSITIVE_INFINITY }: IntegerParserOptions): SingleParser<number> =>
  createParser({
    parse: (value) => {
      const number = parseAsInteger.parse(value)
      return number !== null && number >= min && number <= max ? number : null
    },
    serialize: String
  })
)

function getIsDataTableKey(key: string): key is DataTableKey {
  return getIsOneOf(key, DATA_TABLE_KEYS)
}

const getIsOneOf: {
  <TValue extends string>(values: readonly TValue[]): (value: string) => value is TValue
  <TValue extends string>(value: string, values: readonly TValue[]): value is TValue
} = dual(2, <TValue extends string>(value: string, values: readonly TValue[]): value is TValue =>
  A.some(values, (item) => item === value)
)

function getLeafColumns<TData extends RowData>(
  columns: readonly ColumnDef<DataTableFeatures, TData>[]
): ColumnDef<DataTableFeatures, TData>[] {
  return A.flatMap(columns, (column) => (getIsGroupColumn(column) ? getLeafColumns(column.columns) : [column]))
}

function getColumnConfig<TData extends RowData>(column: ColumnDef<DataTableFeatures, TData>): DataTableColumnConfig {
  const hasAccessor = "accessorKey" in column || "accessorFn" in column
  const enableSorting = hasAccessor && column.enableSorting !== false
  if (column.enableColumnFilter !== true) return { enableSorting }

  return { enableSorting, variant: getFilterVariant(column.meta) }
}

function getIsGroupColumn<TData extends RowData>(
  column: ColumnDef<DataTableFeatures, TData>
): column is ColumnDef<DataTableFeatures, TData> & {
  columns: ColumnDef<DataTableFeatures, TData>[]
} {
  return "columns" in column && A.isArray(column.columns)
}
