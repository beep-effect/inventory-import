import type { ColumnFilter, ColumnSort, DeepKeys, Row, RowData } from "@tanstack/react-table"

import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import type {
  FILTER_OPERATORS,
  FILTER_VARIANTS,
  JOIN_OPERATORS
} from "@inventory/ui/components/data-table/data-table-utils"

/**
 * A selectable column value with its display label and optional icon or count.
 *
 * @category models
 */
export interface ColumnSelectOption {
  label: string
  value: string
  count?: number
  icon?: React.ComponentType<React.ComponentProps<"svg">>
}

/**
 * The optional bounds and display unit for a numeric column.
 *
 * @category models
 */
export interface ColumnNumberOptions {
  min?: number
  max?: number
  unit?: string
}

/**
 * The labels, choices, range and editor details used to build a column filter.
 *
 * @category models
 */
export interface DataTableColumnMeta extends ColumnNumberOptions {
  label?: string
  icon?: React.ComponentType<React.ComponentProps<"svg">>
  placeholder?: string
  variant?: FilterVariant
  options?: ColumnSelectOption[]
  multiple?: boolean
}

/**
 * The sorting permission and filter variant assigned to one column.
 *
 * @category models
 */
export interface DataTableColumnConfig {
  enableSorting?: boolean
  variant?: FilterVariant
}

/**
 * Converts a dotted property path into the underscore-separated column identifier.
 *
 * @category models
 */
export type DataTableColumnPathId<TPath extends string> = TPath extends `${infer THead}.${infer TTail}`
  ? `${THead}_${DataTableColumnPathId<TTail>}`
  : TPath

/**
 * Column identifiers derived from the nested keys of a row type.
 *
 * @category models
 */
export type DataTableColumnId<TData> = DataTableColumnPathId<DeepKeys<TData> & string>

/**
 * Settings keyed by a row’s column identifiers or explicitly named computed columns.
 *
 * @category models
 */
export type DataTableColumnConfigs<TData = never, TComputedId extends string = never> = [TData] extends [never]
  ? Record<string, DataTableColumnConfig>
  : { [K in DataTableColumnId<TData> | TComputedId]?: DataTableColumnConfig }

type KeysWhere<TRecord, TValue> = {
  [K in keyof TRecord]: TRecord[K] extends TValue ? K : never
}[keyof TRecord] &
  string

/**
 * The configured column keys that declare a filter variant.
 *
 * @category models
 */
export type FilterableColumnId<TColumns extends DataTableColumnConfigs> = string extends keyof TColumns
  ? string
  : KeysWhere<TColumns, { variant: FilterVariant }>

/**
 * The configured column keys for which sorting has not been disabled.
 *
 * @category models
 */
export type SortableColumnId<TColumns extends DataTableColumnConfigs> = Exclude<
  keyof TColumns & string,
  KeysWhere<TColumns, { enableSorting: false }>
>

/**
 * One of the supported table filter editors.
 *
 * @category models
 */
export type FilterVariant = (typeof FILTER_VARIANTS)[number]
/**
 * An operation accepted by the table’s filter model.
 *
 * @category models
 */
export type FilterOperator = keyof typeof FILTER_OPERATORS
/**
 * The way the table combines the outcomes of multiple filters.
 *
 * @category models
 */
export type JoinOperator = (typeof JOIN_OPERATORS)[number]

/**
 * A filter operator and its human-readable label.
 *
 * @category models
 */
export interface FilterOperatorOption {
  label: string
  value: FilterOperator
}

/**
 * A sort direction and the typed identifier of the column it orders.
 *
 * @category models
 */
export interface ColumnSortItem<TColumnId extends string = string> extends ColumnSort {
  id: TColumnId
}

/**
 * A filter’s stable identity, target column, operator, input variant and selected value.
 *
 * @category models
 */
export interface ColumnFilterItem<TColumnId extends string = string> extends ColumnFilter {
  id: TColumnId
  value: string | string[]
  variant: FilterVariant
  operator: FilterOperator
  filterId: string
}

declare module "@tanstack/react-table" {
  interface ColumnFilter extends Partial<Pick<ColumnFilterItem, "operator" | "variant" | "filterId">> {}
}

/**
 * The page, ordering, filters and search text for a table query.
 *
 * @category models
 */
export interface DataTableQuery<TFilterColumnId extends string = string, TSortColumnId extends string = string> {
  page: number
  perPage: number
  sorting: ColumnSortItem<TSortColumnId>[]
  filters: ColumnFilterItem<TFilterColumnId>[]
  joinOperator: JoinOperator
  globalFilter: string
}

/**
 * An update or deletion requested for one table row.
 *
 * @category models
 */
export interface DataTableRowAction<TData extends RowData> {
  row: Row<DataTableFeatures, TData>
  variant: "update" | "delete"
}
