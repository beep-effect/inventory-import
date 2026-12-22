import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type {
  Column,
  ColumnDef,
  ColumnFilter,
  ColumnPinningPosition,
  RowData,
  SortingState,
  Table
} from "@tanstack/react-table"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { readBrowserDateText } from "@inventory/ui/Dates.rules"
import { stringify } from "@inventory/ui/Json.rules"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import type {
  ColumnFilterItem,
  ColumnNumberOptions,
  ColumnSelectOption,
  DataTableColumnMeta,
  FilterOperator,
  FilterOperatorOption,
  FilterVariant
} from "@inventory/ui/components/data-table/data-table-types"
import { formatDate } from "@inventory/ui/components/data-table/format"

import { $I } from "../../internal/identity.ts"

/**
 * The supported kinds of column filter controls.
 *
 * @category constants
 */
export const FILTER_VARIANTS = ["text", "number", "date", "boolean", "select"] as const

/**
 * Maps the filter editor’s operator keys to their query spellings.
 *
 * @category constants
 */
export const FILTER_OPERATORS = {
  iLike: "ilike",
  notILike: "not.ilike",
  eq: "eq",
  ne: "neq",
  inArray: "in",
  notInArray: "not.in",
  isEmpty: "is.empty",
  isNotEmpty: "not.is.empty",
  lt: "lt",
  lte: "lte",
  gt: "gt",
  gte: "gte",
  isBetween: "between"
} as const

/**
 * The available ways to combine column filters.
 *
 * @category constants
 */
export const JOIN_OPERATORS = ["and", "or"] as const

// Local change: the variants and the operators as LiteralKits, so the data table branches on them with
// `FilterVariants.match` and `FilterOperators.match` (every case named, checked by the compiler), not a `switch`.
/**
 * The kinds of controls a data table uses to filter a column.
 *
 * @see {@link FilterVariants.Encoded} for the `FilterVariant` input
 * @category models
 */
export const FilterVariants = LiteralKit(FILTER_VARIANTS).pipe(
  $I.annotate("FilterVariants", { description: "The kinds of controls a data table uses to filter a column." })
)
export type FilterVariants = typeof FilterVariants.Type

export declare namespace FilterVariants {
  /**
   * The filter names used in table configuration.
   *
   * @see {@link FilterVariants} for the schema that checks the `FilterVariant` input
   * @category models
   */
  export type Encoded = FilterVariant
}

/**
 * The comparisons a data table can apply to a cell when filtering.
 *
 * @see {@link FilterOperators.Encoded} for the `FilterOperator` input
 * @category models
 */
export const FilterOperators = LiteralKit([
  "iLike",
  "notILike",
  "eq",
  "ne",
  "inArray",
  "notInArray",
  "isEmpty",
  "isNotEmpty",
  "lt",
  "lte",
  "gt",
  "gte",
  "isBetween"
]).pipe(
  $I.annotate("FilterOperators", { description: "The comparisons a data table can apply to a cell when filtering." })
)
export type FilterOperators = typeof FilterOperators.Type

export declare namespace FilterOperators {
  /**
   * The operator names used in table configuration.
   *
   * @see {@link FilterOperators} for the schema that checks the `FilterOperator` input
   * @category models
   */
  export type Encoded = FilterOperator
}

/**
 * The four operators that put a cell before or after a value.
 *
 * @see {@link OrderingOperators.Encoded} for the four ordering comparisons
 * @see {@link FilterOperators} for the full set from which the ordering operators are selected
 * @category models
 */
export const OrderingOperators = FilterOperators.pick(["lt", "lte", "gt", "gte"]).pipe(
  $I.annotate("OrderingOperators", { description: "The four operators that put a cell before or after a value." })
)
export type OrderingOperators = typeof OrderingOperators.Type

export declare namespace OrderingOperators {
  /**
   * The four ordering operators used in table configuration.
   *
   * @see {@link OrderingOperators} for the schema that checks the four ordering comparisons
   * @category models
   */
  // literal-case: The operator names in the data table's configuration.
  export type Encoded = Extract<FilterOperator, "lt" | "lte" | "gt" | "gte">
}

/**
 * The row counts offered by the default page-size selector.
 *
 * @category constants
 */
export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 30, 40, 50] as const

/**
 * The labels and values for ascending and descending order.
 *
 * @category constants
 */
export const SORT_ORDERS = [
  { label: "Asc", value: "asc" },
  { label: "Desc", value: "desc" }
] as const

const TEXT_OPERATORS = [
  { label: "Contains", value: "iLike" },
  { label: "Does not contain", value: "notILike" },
  { label: "Is", value: "eq" },
  { label: "Is not", value: "ne" },
  { label: "Is empty", value: "isEmpty" },
  { label: "Is not empty", value: "isNotEmpty" }
] satisfies FilterOperatorOption[]

const NUMERIC_OPERATORS = [
  { label: "Is", value: "eq" },
  { label: "Is not", value: "ne" },
  { label: "Is less than", value: "lt" },
  { label: "Is less than or equal to", value: "lte" },
  { label: "Is greater than", value: "gt" },
  { label: "Is greater than or equal to", value: "gte" },
  { label: "Is between", value: "isBetween" },
  { label: "Is empty", value: "isEmpty" },
  { label: "Is not empty", value: "isNotEmpty" }
] satisfies FilterOperatorOption[]

const DATE_OPERATORS = [
  { label: "Is", value: "eq" },
  { label: "Is not", value: "ne" },
  { label: "Is before", value: "lt" },
  { label: "Is after", value: "gt" },
  { label: "Is on or before", value: "lte" },
  { label: "Is on or after", value: "gte" },
  { label: "Is between", value: "isBetween" },
  { label: "Is empty", value: "isEmpty" },
  { label: "Is not empty", value: "isNotEmpty" }
] satisfies FilterOperatorOption[]

const SELECT_OPERATORS = [
  { label: "Has any of", value: "inArray" },
  { label: "Has none of", value: "notInArray" },
  { label: "Is", value: "eq" },
  { label: "Is not", value: "ne" },
  { label: "Is empty", value: "isEmpty" },
  { label: "Is not empty", value: "isNotEmpty" }
] satisfies FilterOperatorOption[]

const BOOLEAN_OPERATORS = [
  { label: "Is", value: "eq" },
  { label: "Is not", value: "ne" }
] satisfies FilterOperatorOption[]

const FILTER_OPERATORS_BY_VARIANT: Record<FilterVariant, FilterOperatorOption[]> = {
  text: TEXT_OPERATORS,
  number: NUMERIC_OPERATORS,
  date: DATE_OPERATORS,
  boolean: BOOLEAN_OPERATORS,
  select: SELECT_OPERATORS
}

const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const UNBOUNDED_RANGE: [number, number] = [-Infinity, Infinity]

const DATA_TABLE_SELECTOR = '[data-slot="data-table"]'

/**
 * Resolve a column’s identifier from its explicit ID, dotted accessor key or text header.
 *
 * @category getters
 */
export function getColumnId<TData extends RowData>(column: ColumnDef<DataTableFeatures, TData>) {
  const accessorKey = "accessorKey" in column ? column.accessorKey : undefined
  return (
    column.id ??
    (accessorKey === undefined ? undefined : pipe(String(accessorKey), Str.replaceAll(".", "_"))) ??
    (typeof column.header === "string" ? column.header : undefined)
  )
}

/**
 * Read the column’s filter variant, defaulting to text.
 *
 * @category getters
 */
export function getFilterVariant(meta: DataTableColumnMeta | undefined): FilterVariant {
  return filterVariantNamed(meta?.variant)
}

/**
 * The filter variant a column's meta names, read from meta of any shape, or text when it names none.
 *
 * @category getters
 */
export function filterVariantOfMeta(meta: unknown): FilterVariant {
  return filterVariantNamed(P.isObject(meta) && P.hasProperty(meta, "variant") ? meta.variant : undefined)
}

/**
 * The filter variant a column names, or text when it names none the kit knows.
 *
 * @category getters
 */
export function filterVariantNamed(variant: unknown): FilterVariant {
  return O.getOrElse(
    A.findFirst(FILTER_VARIANTS, (item) => item === variant),
    (): FilterVariant => "text"
  )
}

/**
 * Read numeric bounds and units when the column uses a number filter.
 *
 * @category getters
 */
export function getColumnNumberOptions(meta: DataTableColumnMeta | undefined): ColumnNumberOptions | undefined {
  return meta?.variant === "number" ? meta : undefined
}

/**
 * Determine whether the table can offer a numeric range using configured or client-derived bounds.
 *
 * @category predicates
 */
export function getIsNumberRangeColumn<TData extends RowData>(column: Column<DataTableFeatures, TData>) {
  const options = getColumnNumberOptions(column.columnDef.meta)
  if (typeof options?.min === "number" && typeof options.max === "number") {
    return true
  }
  return column.table.options.manualFiltering !== true
}

/**
 * Read the choices for a select filter, or an empty list for other variants.
 *
 * @category getters
 */
export function getColumnSelectOptions(meta: DataTableColumnMeta | undefined): ColumnSelectOption[] {
  return meta?.variant === "select" ? (meta.options ?? []) : []
}

/**
 * Create the initial filter condition for a column using its configured editor.
 *
 * @category constructors
 */
export function getDefaultFilter<TData extends RowData>(column: Column<DataTableFeatures, TData>) {
  const variant = getFilterVariant(column.columnDef.meta)

  return {
    id: column.id,
    variant,
    operator: getDefaultFilterOperator(variant),
    value: ""
  }
}

/**
 * List the comparison operators available for a filter variant.
 *
 * @category getters
 */
export function getFilterOperators(filterVariant: FilterVariant) {
  return FILTER_OPERATORS_BY_VARIANT[filterVariant] ?? []
}

/**
 * Choose the initial comparison operator for the specified filter editor.
 *
 * @category getters
 */
export function getDefaultFilterOperator(filterVariant: FilterVariant) {
  const operators = getFilterOperators(filterVariant)

  return operators[0]?.value ?? (filterVariant === "text" ? "iLike" : "eq")
}

/**
 * Choose the comparison for a basic filter according to its variant and whether its value is a list.
 *
 * @category getters
 */
export const getPlainFilterOperator: {
  /**
   * Data-last. Choosing a text search for a scalar input.
   *
   * **Example** (Choosing a text search for a scalar input)
   *
   * ```ts
   * import { getPlainFilterOperator } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * getPlainFilterOperator(false)("text") // => "iLike"
   * ```
   */
  (isList: boolean): (variant: FilterVariant) => FilterOperator
  /**
   * Data-first. Choosing a range comparison for two numeric bounds.
   *
   * **Example** (Choosing a range comparison for two numeric bounds)
   *
   * ```ts
   * import { getPlainFilterOperator } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * getPlainFilterOperator("number", true) // => "isBetween"
   * ```
   */
  (variant: FilterVariant, isList: boolean): FilterOperator
} = dual(2, (variant: FilterVariant, isList: boolean): FilterOperator => {
  if (variant === "select") return "inArray"
  if (isList && (variant === "number" || variant === "date")) {
    return "isBetween"
  }
  return variant === "text" ? "iLike" : "eq"
})

/**
 * Tell whether the condition tests emptiness without a comparison value.
 *
 * @category predicates
 */
export function getIsValuelessOperator(operator: FilterOperator) {
  return operator === "isEmpty" || operator === "isNotEmpty"
}

/**
 * Adapt a comparison value to the scalar, list or empty form required by an operator.
 *
 * @category converting
 */
export const coerceFilterValue: {
  /**
   * Data-last. Dropping the comparison value for an emptiness check.
   *
   * **Example** (Dropping the comparison value for an emptiness check)
   *
   * ```ts
   * import { coerceFilterValue } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * coerceFilterValue("isEmpty")("old") // => ""
   * ```
   */
  (operator: FilterOperator): (value: string | string[]) => string | string[]
  /**
   * Data-first. Turning one selected value into a membership list.
   *
   * **Example** (Turning one selected value into a membership list)
   *
   * ```ts
   * import { coerceFilterValue } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * coerceFilterValue("EA", "inArray") // => ["EA"]
   * ```
   */
  (value: string | string[], operator: FilterOperator): string | string[]
} = dual(2, (value: string | string[], operator: FilterOperator): string | string[] => {
  if (getIsValuelessOperator(operator)) return ""

  if (operator === "inArray" || operator === "notInArray") {
    if (A.isArray(value)) return value
    return Str.isNonEmpty(value) ? [value] : []
  }

  if (operator === "isBetween") {
    return A.isArray(value) ? value : [value, ""]
  }

  if (A.isArray(value)) return O.getOrElse(A.findFirst(value, Str.isNonEmpty), () => "")

  return value
})

/**
 * Read a selectable filter’s scalar or multiple-choice value according to its operator.
 *
 * @category getters
 */
export function getSelectFilterValue(filter: ColumnFilterItem) {
  if (filter.operator === "inArray" || filter.operator === "notInArray") {
    return A.isArray(filter.value) ? filter.value : []
  }

  return typeof filter.value === "string" ? filter.value : undefined
}

/**
 * Convert a filter input to text suitable for the table’s filter state.
 *
 * @category converting
 */
export function stringifyFilterValue(value: unknown): string {
  if (value == null) return ""
  if (value instanceof Date) return value.toISOString()
  if (typeof value === "object") return stringify(value)
  // oxlint-disable-next-line typescript/no-unnecessary-type-assertion -- narrows `unknown` for no-base-to-string
  return String(value as string | number | boolean | bigint)
}

/**
 * Derive the stable identifier for a column’s basic filter.
 *
 * @category converting
 */
export function getPlainFilterId(columnId: string) {
  return `${columnId}-filter`
}

/**
 * Recognize the filter identity reserved for a column’s basic control.
 *
 * @category predicates
 */
export function getIsPlainFilter(filter: ColumnFilterItem) {
  return filter.operator === getPlainFilterOperator(filter.variant, A.isArray(filter.value))
}

/**
 * Build a filter item for a basic column control from its identifier, variant and value.
 *
 * @category constructors
 */
export const createPlainFilter: {
  /**
   * Data-last. Ignoring an empty search.
   *
   * **Example** (Ignoring an empty search)
   *
   * ```ts
   * import { createPlainFilter } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * createPlainFilter("text", "")("sku") // => null
   * ```
   */
  (
    variant: FilterVariant,
    value: unknown
  ): <TColumnId extends string>(id: TColumnId) => ColumnFilterItem<TColumnId> | null
  /**
   * Data-first. Matching the description text.
   *
   * **Example** (Matching the description text)
   *
   * ```ts
   * import { createPlainFilter } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * const filter = createPlainFilter("description", "text", "bolts")
   * filter?.operator // => "iLike"
   * filter?.value // => "bolts"
   * ```
   */
  <TColumnId extends string>(id: TColumnId, variant: FilterVariant, value: unknown): ColumnFilterItem<TColumnId> | null
} = dual(
  3,
  <TColumnId extends string>(
    id: TColumnId,
    variant: FilterVariant,
    value: unknown
  ): ColumnFilterItem<TColumnId> | null => {
    if (value === undefined || value === null || (P.isString(value) && Str.isEmpty(value))) return null

    if (variant === "boolean" && A.isArray(value)) {
      if (value.length !== 1) return null
      return createPlainFilter(id, variant, value[0])
    }

    const operator = getPlainFilterOperator(variant, A.isArray(value))
    const filterId = getPlainFilterId(id)
    const toText = getFilterValueStringifier(variant)

    if (operator === "inArray" || operator === "isBetween") {
      const values = normalizeFilterValues(A.map(A.isArray(value) ? value : [value], toText), variant, operator)
      if (A.every(values, Str.isEmpty)) return null
      return { id, variant, operator, value: values, filterId }
    }

    if (A.isArray(value)) return null

    return { id, variant, operator, value: toText(value), filterId }
  }
)

/**
 * Convert a table filter into the editor’s identified condition with its operator and variant.
 *
 * @category converting
 */
export const normalizeColumnFilter: {
  /**
   * Data-last. Identifying the basic filter for a column.
   *
   * **Example** (Identifying the basic filter for a column)
   *
   * ```ts
   * import { normalizeColumnFilter } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * normalizeColumnFilter("text")({ id: "sku", value: "A1" }).filterId // => "sku-filter"
   * ```
   */
  (variant: FilterVariant): (filter: ColumnFilter) => ColumnFilterItem
  /**
   * Data-first. Retaining a named condition.
   *
   * **Example** (Retaining a named condition)
   *
   * ```ts
   * import { normalizeColumnFilter } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * const filter = normalizeColumnFilter({ id: "sku", value: "A1", filterId: "warehouse-sku" }, "text")
   * filter.filterId // => "warehouse-sku"
   * ```
   */
  (filter: ColumnFilter, variant: FilterVariant): ColumnFilterItem
} = dual(2, (filter: ColumnFilter, variant: FilterVariant): ColumnFilterItem => {
  const filterId = filter.filterId ?? getPlainFilterId(filter.id)

  if (filter.operator !== undefined) {
    const filterVariant = filter.variant ?? variant
    const toText = getFilterValueStringifier(filterVariant)

    return {
      id: filter.id,
      variant: filterVariant,
      operator: filter.operator,
      value: A.isArray(filter.value)
        ? normalizeFilterValues(A.map(filter.value, toText), filterVariant, filter.operator)
        : toText(filter.value),
      filterId
    }
  }

  const item = createPlainFilter(filter.id, variant, filter.value)
  if (item !== null) return { ...item, filterId }

  return {
    id: filter.id,
    variant,
    operator: getPlainFilterOperator(variant, false),
    value: variant === "select" ? [] : "",
    filterId
  }
})

/**
 * Recover the value expected by the column’s basic filter control.
 *
 * @category getters
 */
export function getPlainFilterValue(filter: ColumnFilterItem): unknown {
  const { variant, value } = filter

  if (variant === "select") {
    return A.isArray(value) ? value : [value]
  }

  if (variant === "number") {
    return A.isArray(value) ? A.map(value, (item) => (Str.isEmpty(item) ? undefined : Number(item))) : value
  }

  if (variant === "date") {
    const timestamp = (item: unknown) => parseFilterInstant(item).pipe(O.map(DateTime.toEpochMillis), O.getOrUndefined)
    return A.isArray(value) ? A.map(value, timestamp) : timestamp(value)
  }

  if (variant === "boolean") return [value]

  return value
}

const isFilterItemShape = S.is(
  S.Struct({
    id: S.String,
    value: S.Union([S.String, S.Array(S.String)]),
    variant: FilterVariants,
    operator: FilterOperators,
    filterId: S.String
  })
)
const isFilterItem = (filter: ColumnFilter): filter is ColumnFilterItem => isFilterItemShape(filter)

/**
 * The filters as the kit's items. The feature's `setColumnFilters` makes every filter an item on the way in, but
 * TanStack also takes filters straight from `initialState`. Local change: an entry that is not an item yet (no operator,
 * variant or filter id) is made one by its column's variant here, before anything reads it, in place of a cast.
 *
 * @category converting
 */
export const asFilterItems: {
  /**
   * Data-last. Normalizing text filters in display order.
   *
   * **Example** (Normalizing text filters in display order)
   *
   * ```ts
   * import { asFilterItems } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * import * as A from "effect/Array"
   *
   * const values = asFilterItems(() => "text")([{ id: "name", value: "washer" }, { id: "sku", value: "A1" }])
   * A.map(values, (item) => item.filterId) // => ["name-filter", "sku-filter"]
   * ```
   */
  (variantOf: (columnId: string) => FilterVariant): (filters: ColumnFilter[]) => ColumnFilterItem[]
  /**
   * Data-first. Choosing the comparison from the column variant.
   *
   * **Example** (Choosing the comparison from the column variant)
   *
   * ```ts
   * import { asFilterItems } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * const items = asFilterItems([{ id: "name", value: "washer" }], () => "text")
   * items[0]?.operator // => "iLike"
   * ```
   */
  (filters: ColumnFilter[], variantOf: (columnId: string) => FilterVariant): ColumnFilterItem[]
} = dual(2, (filters: ColumnFilter[], variantOf: (columnId: string) => FilterVariant): ColumnFilterItem[] =>
  A.map(filters, (filter) => (isFilterItem(filter) ? filter : normalizeColumnFilter(filter, variantOf(filter.id))))
)

/**
 * Tell whether the condition tests emptiness or supplies a nonempty comparison value.
 *
 * @category predicates
 */
export function getIsActiveFilter(filter: ColumnFilterItem) {
  return (
    getIsValuelessOperator(filter.operator) ||
    (A.isArray(filter.value) ? A.some(filter.value, Str.isNonEmpty) : Str.isNonEmpty(filter.value))
  )
}

/**
 * Keep the conditions that can affect the visible rows.
 *
 * @category getters
 */
export function getActiveFilters<TFilterItem extends ColumnFilterItem>(filters: TFilterItem[]): TFilterItem[] {
  return A.filter(filters, getIsActiveFilter)
}

/**
 * Encode active conditions in a key independent of their order.
 *
 * @category converting
 */
export function getActiveFiltersKey(filters: ColumnFilterItem[]) {
  return stringify(
    A.sort(
      A.map(getActiveFilters(filters), (filter) => stringify([filter.id, filter.operator, filter.value])),
      Order.String
    )
  )
}

/**
 * Check that a condition supplies a value accepted by its operator and filter variant.
 *
 * @category predicates
 */
export function getIsValidFilterValue(filter: ColumnFilterItem) {
  if (getIsValuelessOperator(filter.operator)) return true

  const values = A.isArray(filter.value) ? filter.value : [filter.value]

  return FilterVariants.matchOrElse(
    filter.variant,
    {
      number: () => A.every(values, (value) => Str.isEmpty(Str.trim(value)) || Number.isFinite(Number(value))),
      date: () => A.every(values, (value) => Str.isEmpty(value) || O.isSome(parseFilterInstant(value))),
      boolean: () => A.every(values, (value) => value === "true" || value === "false")
    },
    () => true
  )
}

/**
 * Reads a table filter value as an instant. Legacy date strings keep the browser's local calendar semantics.
 *
 * @category converting
 */
export function parseFilterInstant(value: unknown): O.Option<DateTime.Utc> {
  if (value instanceof Date) return S.decodeOption(S.DateTimeUtcFromDate)(value)
  if (DateTime.isDateTime(value)) return value.pipe(DateTime.toUtc, O.some)
  if (P.isNumber(value)) return S.decodeOption(S.DateTimeUtcFromMillis)(Math.trunc(value))
  if (!P.isString(value) || Str.isEmpty(Str.trim(value))) return O.none()

  const text = Str.trim(value)
  const match = CALENDAR_DATE_PATTERN.exec(text)
  if (match !== null) {
    const [, year, month, day] = A.map(match, Number)
    // The native calendar constructor treated years below 100 as 19xx and this filter refused them.
    if (year === undefined || month === undefined || day === undefined || year < 100) return O.none()
    return O.filter(readBrowserDateText(`${text}T00:00:00`), (at) =>
      DateTime.withDateUtc(
        at,
        (date) => date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
      )
    )
  }

  return Num.parse(text).pipe(
    O.filter((number) => !Number.isNaN(number)),
    O.match({
      onNone: () => readBrowserDateText(text),
      onSome: (number) => S.decodeOption(S.DateTimeUtcFromMillis)(Math.trunc(number))
    })
  )
}

/**
 * Returns a native Date for the calendar and other browser display adapters.
 *
 * @category converting
 */
export function parseFilterDate(value: unknown): Date | undefined {
  return parseFilterInstant(value).pipe(O.map(DateTime.toDateUtc), O.getOrUndefined)
}

/**
 * Encode a local calendar date as a year, month and day for a filter.
 *
 * @category converting
 */
export function formatFilterDate(date: Date) {
  const month = pipe(String(date.getMonth() + 1), Str.padStart(2, "0"))
  const day = pipe(String(date.getDate()), Str.padStart(2, "0"))
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * Read the parseable dates from a filter value in their original order.
 *
 * @category converting
 */
export function getFilterDates(value: ColumnFilterItem["value"]) {
  return A.flatMap(A.isArray(value) ? value : [value], (item) => {
    const date = parseFilterDate(item)
    return date === undefined ? [] : [date]
  })
}

/**
 * Write the selected calendar date to filter state, using empty text for an absent date.
 *
 * @category converting
 */
export function getFilterDateValue(date: Date | undefined) {
  return date === undefined ? "" : formatFilterDate(date)
}

/**
 * Display a date or date interval in the filter control.
 *
 * @category formatting
 */
export function getDateFilterLabel(filter: ColumnFilterItem) {
  const [startDate, endDate] = getFilterDates(filter.value)
  if (startDate === undefined) return undefined

  const start = formatDate(startDate, { month: "short" })
  if (filter.operator !== "isBetween" || endDate === undefined || startDate.toDateString() === endDate.toDateString()) {
    return start
  }

  return `${start} - ${formatDate(endDate, { month: "short" })}`
}

type RangeFilterOptions = { readonly bounds?: readonly [number, number] | undefined }

/**
 * Read the lower and upper numeric limits from their input fields.
 *
 * @category converting
 */
export const getRangeFilterBounds: {
  /**
   * Data-last. Sorting numeric endpoints entered in reverse.
   *
   * **Example** (Sorting numeric endpoints entered in reverse)
   *
   * ```ts
   * import { getRangeFilterBounds } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * getRangeFilterBounds({})(["8", "2"]) // => [2, 8]
   * ```
   */
  (options: RangeFilterOptions): (values: [string, string]) => [number | undefined, number | undefined]
  /**
   * Data-first. Clamping endpoints to the allowed range.
   *
   * **Example** (Clamping endpoints to the allowed range)
   *
   * ```ts
   * import { getRangeFilterBounds } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * getRangeFilterBounds(["-3", "22"], { bounds: [0, 10] }) // => [0, 10]
   * ```
   */
  (values: [string, string], options: RangeFilterOptions): [number | undefined, number | undefined]
} = dual(
  2,
  (
    values: [string, string],
    { bounds: [min, max] = UNBOUNDED_RANGE }: RangeFilterOptions
  ): [number | undefined, number | undefined] => {
    const [start, end] = A.map(values, (value) =>
      Num.parse(value).pipe(
        O.filter((number) => !Number.isNaN(number)),
        O.map((number) => {
          const lowerBounded = Math.max(number, min)
          return Math.min(lowerBounded, max)
        }),
        O.getOrUndefined
      )
    )

    return start !== undefined && end !== undefined && start > end ? [end, start] : [start, end]
  }
)

/**
 * Read the numeric range when its endpoints satisfy the configured constraints.
 *
 * @category converting
 */
export const getValidRangeFilterBounds: {
  /**
   * Data-last. Accepting a range with no upper endpoint.
   *
   * **Example** (Accepting a range with no upper endpoint)
   *
   * ```ts
   * import { getValidRangeFilterBounds } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * getValidRangeFilterBounds({})(["2", ""]) // => [2, undefined]
   * ```
   */
  (options: RangeFilterOptions): (values: [string, string]) => [number | undefined, number | undefined] | null
  /**
   * Data-first. Rejecting an endpoint outside the configured range.
   *
   * **Example** (Rejecting an endpoint outside the configured range)
   *
   * ```ts
   * import { getValidRangeFilterBounds } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * getValidRangeFilterBounds(["2", "20"], { bounds: [0, 10] }) // => null
   * ```
   */
  (values: [string, string], options: RangeFilterOptions): [number | undefined, number | undefined] | null
} = dual(
  2,
  (
    values: [string, string],
    { bounds: [min, max] = UNBOUNDED_RANGE }: RangeFilterOptions
  ): [number | undefined, number | undefined] | null => {
    const [start, end] = A.map(values, (value) => (Str.isEmpty(Str.trim(value)) ? undefined : Number(value)))

    for (const bound of [start, end]) {
      if (bound === undefined) continue
      if (Number.isNaN(bound) || bound < min || bound > max) return null
    }
    if (start !== undefined && end !== undefined && start > end) return null

    return [start, end]
  }
)

/**
 * Return the accessible sort direction for the primary sort column.
 *
 * @category getters
 */
export const getAriaSort: {
  /**
   * Data-last. Leaving a secondary sort column unannounced.
   *
   * **Example** (Leaving a secondary sort column unannounced)
   *
   * ```ts
   * import { getAriaSort } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * getAriaSort("sku")([{ id: "qty", desc: true }, { id: "sku", desc: false }]) // => undefined
   * ```
   */
  (columnId: string): (sorting: SortingState) => React.AriaAttributes["aria-sort"]
  /**
   * Data-first. Announcing a descending primary sort.
   *
   * **Example** (Announcing a descending primary sort)
   *
   * ```ts
   * import { getAriaSort } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * getAriaSort([{ id: "qty", desc: true }], "qty") // => "descending"
   * ```
   */
  (sorting: SortingState, columnId: string): React.AriaAttributes["aria-sort"]
} = dual(2, (sorting: SortingState, columnId: string): React.AriaAttributes["aria-sort"] => {
  const sort = sorting[0]
  if (sort?.id !== columnId) return undefined
  return sort.desc ? "descending" : "ascending"
})

/**
 * Read selected rows from the currently displayed row model.
 *
 * @category getters
 */
export function getVisibleSelectedRows<TData extends RowData>(table: Table<DataTableFeatures, TData>) {
  return A.filter(table.getRowModel().rows, (row) => row.getIsSelected())
}

type ColumnPinningOptions = { readonly isPinned?: ColumnPinningPosition | undefined }

/**
 * Compute sticky positioning for a column pinned to the start or end of the table.
 *
 * @category getters
 */
export const getColumnPinningStyle: {
  /**
   * Data-last. Keeping an unpinned column in normal table flow.
   *
   * **Example** (Keeping an unpinned column in normal table flow)
   *
   * ```ts
   * import { getColumnPinningStyle } from "@inventory/ui/components/data-table/data-table-utils"
   * import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   * import * as O from "effect/Option"
   *
   * const table = makeTable({ features: dataTableFeatures, data: [{ sku: "A1" }], columns: [{ id: "sku", accessorKey: "sku" }] })
   * const column = O.getOrThrow(O.fromUndefinedOr(table.getColumn("sku")))
   *
   * getColumnPinningStyle({ isPinned: false })(column).position // => "relative"
   * ```
   */
  (
    options: ColumnPinningOptions
  ): <TData extends RowData>(column: Column<DataTableFeatures, TData>) => React.CSSProperties
  /**
   * Data-first. Raising a pinned column above scrolling cells.
   *
   * **Example** (Raising a pinned column above scrolling cells)
   *
   * ```ts
   * import { getColumnPinningStyle } from "@inventory/ui/components/data-table/data-table-utils"
   * import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
   * import { makeTable } from "../../../test/support/Table.twin.ts"
   * import * as O from "effect/Option"
   *
   * const table = makeTable({ features: dataTableFeatures, data: [{ sku: "A1" }], columns: [{ id: "sku", accessorKey: "sku" }] })
   * const column = O.getOrThrow(O.fromUndefinedOr(table.getColumn("sku")))
   *
   * const style = getColumnPinningStyle(column, { isPinned: "start" })
   * style.position // => "sticky"
   * style.zIndex // => 20
   * ```
   */
  <TData extends RowData>(column: Column<DataTableFeatures, TData>, options: ColumnPinningOptions): React.CSSProperties
} = dual(
  2,
  <TData extends RowData>(
    column: Column<DataTableFeatures, TData>,
    { isPinned = column.getIsPinned() }: ColumnPinningOptions
  ): React.CSSProperties => ({
    insetInlineStart: isPinned === "start" ? `var(${getColumnVar(column.id, "offset")})` : undefined,
    insetInlineEnd: isPinned === "end" ? `var(${getColumnVar(column.id, "offset")})` : undefined,
    position: isPinned === false ? "relative" : "sticky",
    width: `var(${getColumnVar(column.id, "size")})`,
    zIndex: isPinned === false ? undefined : 20
  })
)

/**
 * Collect the header and column size variables used to lay out the table.
 *
 * @category getters
 */
export function getColumnSizingStyle<TData extends RowData>(
  table: Table<DataTableFeatures, TData>
): React.CSSProperties {
  const style: Record<string, string> = R.singleton("minWidth", `${table.getTotalSize()}px`)

  for (const header of table.getFlatHeaders()) {
    R.assignProperty(style, getColumnVar(header.column.id, "size"), `${header.getSize()}px`)
  }

  for (const { column } of table.getLeafHeaders()) {
    const isPinned = column.getIsPinned()
    if (isPinned === false) continue

    const offset = isPinned === "start" ? column.getStart("start") : column.getAfter("end")
    R.assignProperty(style, getColumnVar(column.id, "offset"), `${offset}px`)
  }

  return style
}

/**
 * Recognize a target that accepts text so table shortcuts can yield to editing.
 *
 * @category predicates
 */
export function getIsEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false

  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  )
}

/**
 * Determine whether the focused target belongs to the table that owns a keyboard shortcut.
 *
 * @category predicates
 */
export const getIsTableShortcutTarget: {
  /**
   * Data-last. Checking a shortcut before the table mounts.
   *
   * **Example** (Checking a shortcut before the table mounts)
   *
   * ```ts
   * import { getIsTableShortcutTarget } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * const accepts = getIsTableShortcutTarget(new EventTarget())
   * accepts(null) // => true
   * ```
   */
  (target: EventTarget | null): (element: Element | null) => boolean
  /**
   * Data-first. Accepting a shortcut without a mounted table or target.
   *
   * **Example** (Accepting a shortcut without a mounted table or target)
   *
   * ```ts
   * import { getIsTableShortcutTarget } from "@inventory/ui/components/data-table/data-table-utils"
   *
   * getIsTableShortcutTarget(null, null) // => true
   * ```
   */
  (element: Element | null, target: EventTarget | null): boolean
} = dual(2, (element: Element | null, target: EventTarget | null): boolean => {
  const root = element?.closest(DATA_TABLE_SELECTOR)
  if (P.isNullish(root)) return true

  const targetRoot = target instanceof Element ? target.closest(DATA_TABLE_SELECTOR) : null
  if (targetRoot !== null) return targetRoot === root

  return document.querySelector(DATA_TABLE_SELECTOR) === root
})

const getColumnVar: {
  (property: "size" | "offset"): (columnId: string) => string
  (columnId: string, property: "size" | "offset"): string
} = dual(2, (columnId: string, property: "size" | "offset"): string => {
  // Each UTF-16 unit outside the allowed set becomes `_<hex>_`, as the global regular expression replaced them.
  const name = A.join(
    A.map(Str.split(columnId, ""), (unit) =>
      CSS_NAME_UNSAFE_UNIT.test(unit) ? `_${O.getOrUndefined(Str.codePointAt(unit, 0))?.toString(16)}_` : unit
    ),
    ""
  )
  return `--column-${name}-${property}`
})

const CSS_NAME_UNSAFE_UNIT = /[^a-zA-Z0-9-]/

const normalizeFilterValues: {
  (variant: FilterVariant, operator: FilterOperator): (values: string[]) => string[]
  (values: string[], variant: FilterVariant, operator: FilterOperator): string[]
} = dual(3, (values: string[], variant: FilterVariant, operator: FilterOperator): string[] => {
  if (operator !== "isBetween") return values

  if (variant === "date") {
    const [start = "", end = ""] = values
    const startTime = parseFilterInstant(start)
    const endTime = parseFilterInstant(end)
    return O.isSome(startTime) && O.isSome(endTime) && DateTime.isGreaterThan(startTime.value, endTime.value)
      ? [end, start]
      : [start, end]
  }

  if (variant !== "number") return values

  const [start = "", end = ""] = A.map(values, (value) => {
    const trimmed = Str.trim(value)
    return Num.parse(trimmed).pipe(
      O.filter((number) => !Number.isNaN(number)),
      O.isSome
    )
      ? trimmed
      : ""
  })

  return Str.isNonEmpty(start) && Str.isNonEmpty(end) && Number(start) > Number(end) ? [end, start] : [start, end]
})

function getFilterValueStringifier(variant: FilterVariant) {
  return variant === "date" ? stringifyFilterDate : stringifyFilterValue
}

function stringifyFilterDate(value: unknown) {
  const date = parseFilterDate(value)
  return date === undefined ? "" : formatFilterDate(date)
}
