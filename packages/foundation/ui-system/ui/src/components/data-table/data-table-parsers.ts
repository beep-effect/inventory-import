/**
 * Reads and writes the sort and filter values in a table address. Stable filter keys let callers compare two
 * filter selections without depending on object identity.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { stringify } from "@inventory/ui/Json.rules"
import { createParser, parseAsNativeArrayOf } from "@inventory/ui/components/data-table/data-table-state"
import type {
  ColumnFilterItem,
  ColumnSortItem,
  FilterOperator,
  FilterVariant
} from "@inventory/ui/components/data-table/data-table-types"
import {
  FILTER_OPERATORS,
  getFilterOperators,
  getIsActiveFilter,
  getIsValidFilterValue,
  getIsValuelessOperator,
  getPlainFilterOperator,
  normalizeColumnFilter
} from "@inventory/ui/components/data-table/data-table-utils"

import { $I } from "../../internal/identity.ts"

const OPERATORS_BY_NAME = HashMap.fromIterable(
  A.flatMap(getKeys(FILTER_OPERATORS), (operator): [string, FilterOperator][] => [
    [FILTER_OPERATORS[operator], operator],
    [Str.toLowerCase(operator), operator]
  ])
)

const MAX_OPERATOR_PART_COUNT = 3

const LIST_OPERATORS = HashSet.make<ReadonlyArray<FilterOperator>>("inArray", "notInArray", "isBetween")

/**
 * Build a query parser for sorting by the permitted column identifiers.
 *
 * @category constructors
 */
export function getSortingStateParser<TColumnId extends string = string>(
  columnIds?: readonly TColumnId[] | HashSet.HashSet<TColumnId>
) {
  const validIds = getIdSet(columnIds)

  return createParser<ColumnSortItem<TColumnId>[]>({
    parse: (value) => {
      const sorting = parseSorting(value)
      return sorting !== null && getHasKnownIds(sorting, validIds) ? sorting : null
    },
    serialize: (value) => {
      const compact = A.join(
        A.map(value, (item) => `${item.id}.${item.desc ? "desc" : "asc"}`),
        ","
      )
      const parsed = parseSorting(compact)

      // Ids with a comma, or a first id starting with `[`, don't round-trip.
      return parsed !== null && getIsSameSorting(parsed, value) ? compact : stringify(value)
    },
    eq: getIsSameSorting
  })
}

/**
 * Build the parser for a column’s filter representation.
 *
 * @category constructors
 */
export const getColumnFilterParser: {
  /**
   * Data-last. Dropping an empty search value.
   *
   * **Example** (Dropping an empty search value)
   *
   * ```ts
   * import { getColumnFilterParser } from "@inventory/ui/components/data-table/data-table-parsers"
   *
   * const parser = getColumnFilterParser("text")("sku")
   * parser.parse([""]) // => []
   * ```
   */
  (
    variant: FilterVariant
  ): <TColumnId extends string>(id: TColumnId) => ReturnType<typeof parseAsNativeArrayOf<ColumnFilterItem<TColumnId>>>
  /**
   * Data-first. Reading a search term for a specific column.
   *
   * **Example** (Reading a search term for a specific column)
   *
   * ```ts
   * import { getColumnFilterParser } from "@inventory/ui/components/data-table/data-table-parsers"
   *
   * const parser = getColumnFilterParser("sku", "text")
   * parser.parse(["bolt"])?.[0]?.id // => "sku"
   * ```
   */
  <TColumnId extends string>(
    id: TColumnId,
    variant: FilterVariant
  ): ReturnType<typeof parseAsNativeArrayOf<ColumnFilterItem<TColumnId>>>
} = dual(
  2,
  <TColumnId extends string>(
    id: TColumnId,
    variant: FilterVariant
  ): ReturnType<typeof parseAsNativeArrayOf<ColumnFilterItem<TColumnId>>> =>
    parseAsNativeArrayOf(
      createParser<ColumnFilterItem<TColumnId>>({
        // nuqs drops items that parse to null, so `?title=` reads as no filter.
        parse: (param) => {
          const filter = parseColumnFilter(id, variant, param)
          return getIsActiveFilter(filter) && getIsValidFilterValue(filter) ? filter : null
        },
        serialize: serializeColumnFilter,
        eq: dual(
          2,
          (a: ColumnFilterItem<TColumnId>, b: ColumnFilterItem<TColumnId>): boolean =>
            serializeColumnFilter(a) === serializeColumnFilter(b)
        )
      })
    )
)

/**
 * Read an individual column filter from its serialized representation.
 *
 * @category converting
 */
export const parseColumnFilter: {
  /**
   * Data-last. Keeping the target column when reusing a text filter.
   *
   * **Example** (Keeping the target column when reusing a text filter)
   *
   * ```ts
   * import { parseColumnFilter } from "@inventory/ui/components/data-table/data-table-parsers"
   *
   * parseColumnFilter("text", "blue")("color").id // => "color"
   * ```
   */
  (variant: FilterVariant, param: string): <TColumnId extends string>(id: TColumnId) => ColumnFilterItem<TColumnId>
  /**
   * Data-first. Reading a plain text search term.
   *
   * **Example** (Reading a plain text search term)
   *
   * ```ts
   * import { parseColumnFilter } from "@inventory/ui/components/data-table/data-table-parsers"
   *
   * parseColumnFilter("sku", "text", "box").value // => "box"
   * ```
   */
  <TColumnId extends string>(id: TColumnId, variant: FilterVariant, param: string): ColumnFilterItem<TColumnId>
} = dual(
  3,
  <TColumnId extends string>(id: TColumnId, variant: FilterVariant, param: string): ColumnFilterItem<TColumnId> => {
    const { operator, rawValue } = splitFilterOperator(param, variant)

    const filter = normalizeColumnFilter(
      {
        id,
        variant,
        operator,
        value: getIsValuelessOperator(operator)
          ? ""
          : HashSet.has(LIST_OPERATORS, operator)
            ? parseListValue(rawValue, operator)
            : rawValue
      },
      variant
    )

    return { ...filter, id }
  }
)

/**
 * Encode an individual column filter for query state.
 *
 * @category converting
 */
export function serializeColumnFilter(filter: ColumnFilterItem) {
  const name = FILTER_OPERATORS[filter.operator]
  if (getIsValuelessOperator(filter.operator)) return name

  const rawValue = A.isArray(filter.value) ? joinListValue(filter.value) : filter.value

  if (filter.operator === getPlainFilterOperator(filter.variant, A.isArray(filter.value))) {
    const implicit = parseColumnFilter(filter.id, filter.variant, rawValue)
    if (getIsSameFilter(implicit, filter)) return rawValue
  }

  return `${name}.${rawValue}`
}

/**
 * Read the column filters represented by the supplied state.
 *
 * @category getters
 */
export const getColumnFilters: {
  /**
   * Data-last. Ignoring filters on columns outside the table.
   *
   * **Example** (Ignoring filters on columns outside the table)
   *
   * ```ts
   * import { getColumnFilters } from "@inventory/ui/components/data-table/data-table-parsers"
   * import { parseColumnFilter } from "@inventory/ui/components/data-table/data-table-parsers"
   *
   * const sku = parseColumnFilter("sku", "text", "box")
   *
   * getColumnFilters({ sku: [sku] })(["price"]) // => []
   * ```
   */
  (
    values: Partial<Record<string, unknown>>
  ): <TColumnId extends string>(columnIds: readonly TColumnId[]) => ColumnFilterItem<TColumnId>[]
  /**
   * Data-first. Numbering multiple filters for one column.
   *
   * **Example** (Numbering multiple filters for one column)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { getColumnFilters } from "@inventory/ui/components/data-table/data-table-parsers"
   * import { parseColumnFilter } from "@inventory/ui/components/data-table/data-table-parsers"
   *
   * const sku = parseColumnFilter("sku", "text", "box")
   *
   * A.map(getColumnFilters(["sku"], { sku: [sku, sku] }), (f) => f.filterId) // => ["sku-0", "sku-1"]
   * ```
   */
  <TColumnId extends string>(
    columnIds: readonly TColumnId[],
    values: Partial<Record<string, unknown>>
  ): ColumnFilterItem<TColumnId>[]
} = dual(
  2,
  <TColumnId extends string>(
    columnIds: readonly TColumnId[],
    values: Partial<Record<string, unknown>>
  ): ColumnFilterItem<TColumnId>[] =>
    A.flatMap(columnIds, (id) => {
      const filters: unknown = values[id]
      if (!getIsFilterList<TColumnId>(filters)) return []

      return A.map(filters, (filter, index) => ({
        ...filter,
        filterId: `${id}-${index}`
      }))
    })
)

// A filter key's value is the list its column parser read (`getColumnFilterParser`), as upstream trusts it.
function getIsFilterList<TColumnId extends string>(value: unknown): value is ColumnFilterItem<TColumnId>[] {
  return A.isArray(value)
}

/**
 * Order the column filters according to the supplied identifiers.
 *
 * @category combinators
 */
export const sortColumnFiltersByIds: {
  /**
   * Data-last. Placing unlisted columns after the named column.
   *
   * **Example** (Placing unlisted columns after the named column)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { sortColumnFiltersByIds } from "@inventory/ui/components/data-table/data-table-parsers"
   * import { parseColumnFilter } from "@inventory/ui/components/data-table/data-table-parsers"
   *
   * const sku = parseColumnFilter("sku", "text", "box")
   * const color = parseColumnFilter("color", "text", "blue")
   *
   * A.map(sortColumnFiltersByIds(["color"])([sku, color]), (f) => f.id) // => ["color", "sku"]
   * ```
   */
  (columnIds: readonly string[]): <TFilter extends ColumnFilterItem>(filters: TFilter[]) => TFilter[]
  /**
   * Data-first. Following the table column order.
   *
   * **Example** (Following the table column order)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { sortColumnFiltersByIds } from "@inventory/ui/components/data-table/data-table-parsers"
   * import { parseColumnFilter } from "@inventory/ui/components/data-table/data-table-parsers"
   *
   * const sku = parseColumnFilter("sku", "text", "box")
   * const color = parseColumnFilter("color", "text", "blue")
   *
   * A.map(sortColumnFiltersByIds([color, sku], ["sku", "color"]), (f) => f.id) // => ["sku", "color"]
   * ```
   */
  <TFilter extends ColumnFilterItem>(filters: TFilter[], columnIds: readonly string[]): TFilter[]
} = dual(2, <TFilter extends ColumnFilterItem>(filters: TFilter[], columnIds: readonly string[]): TFilter[] => {
  const positions = HashMap.fromIterable(A.map(columnIds, (id, index): [string, number] => [id, index]))
  const positionOf = (id: string) =>
    positions.pipe(HashMap.get(id), O.match({ onNone: () => Number.POSITIVE_INFINITY, onSome: (index) => index }))

  return A.sort(
    filters,
    Order.mapInput(Order.Number, (filter: ColumnFilterItem) => positionOf(filter.id))
  )
})

/**
 * Local change: the filters as a comparison key, the sorted pairs of column and serialized value written as JSON, so
 * one filter whose value holds the delimiter (`brass&name=steel`) never has the key of two filters (`brass`, `steel`).
 * The order of the filters still does not count; the address keeps its own format.
 *
 * @category converting
 */
export function getColumnFiltersKey(filters: ColumnFilterItem[]) {
  return stringify(
    A.sort(
      A.map(filters, (filter): readonly [string, string] => [filter.id, serializeColumnFilter(filter)]),
      Order.Tuple([Order.String, Order.String])
    )
  )
}

/** A column and its direction in a saved JSON sort. */
class LegacyColumnSort extends S.Opaque<LegacyColumnSort, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The sorted column" })),
    desc: S.Boolean.pipe(S.annotateKey({ description: "Whether rows sort in descending order" }))
  }).pipe($I.annotate("LegacyColumnSort", { description: "A column and its direction in a saved JSON sort." }))
) {
  static readonly Collection = S.Array(LegacyColumnSort).pipe(
    withStatics((collection) => ({
      FromJson: S.fromJsonString(collection).pipe(withStatics((schema) => ({ decodeOption: S.decodeOption(schema) })))
    }))
  )
}

function parseSorting(value: string): ColumnSortItem[] | null {
  if (pipe(value, Str.startsWith("["))) {
    return O.match(LegacyColumnSort.Collection.FromJson.decodeOption(value), {
      onNone: () => null,
      onSome: (items) => A.map(items, ({ id, desc }) => ({ id, desc }))
    })
  }

  const sorting: ColumnSortItem[] = []

  for (const part of Str.split(value, ",")) {
    const index = O.getOrElse(pipe(part, Str.lastIndexOf(".")), () => -1)
    const order = pipe(part, Str.slice(index + 1))

    if (index <= 0 || (order !== "asc" && order !== "desc")) return null

    sorting.push({ id: pipe(part, Str.slice(0, index)), desc: order === "desc" })
  }

  return sorting
}

function getIdSet<TColumnId extends string>(ids?: readonly TColumnId[] | HashSet.HashSet<TColumnId>) {
  if (ids === undefined) return null
  return HashSet.isHashSet(ids) ? ids : HashSet.fromIterable(ids)
}

const getHasKnownIds: {
  <TColumnId extends string>(
    ids: HashSet.HashSet<TColumnId> | null
  ): <TColumnItem extends { readonly id: string }>(
    items: TColumnItem[]
  ) => items is (TColumnItem & { readonly id: TColumnId })[]
  <TColumnItem extends { readonly id: string }, TColumnId extends string>(
    items: TColumnItem[],
    ids: HashSet.HashSet<TColumnId> | null
  ): items is (TColumnItem & { readonly id: TColumnId })[]
} = dual(
  2,
  <TColumnItem extends { readonly id: string }, TColumnId extends string>(
    items: TColumnItem[],
    ids: HashSet.HashSet<TColumnId> | null
  ): items is (TColumnItem & { readonly id: TColumnId })[] => {
    const knownIds: HashSet.HashSet<string> | null = ids
    return knownIds === null || A.every(items, (item) => HashSet.has(knownIds, item.id))
  }
)

const getIsSameSorting: {
  (b: ColumnSortItem[]): (a: ColumnSortItem[]) => boolean
  (a: ColumnSortItem[], b: ColumnSortItem[]): boolean
} = dual(
  2,
  (a: ColumnSortItem[], b: ColumnSortItem[]): boolean =>
    a.length === b.length && A.every(a, (item, index) => item.id === b[index]?.id && item.desc === b[index]?.desc)
)

type SplitFilter = { readonly operator: FilterOperator; readonly rawValue: string }

const splitFilterOperator: {
  (variant: FilterVariant): (param: string) => SplitFilter
  (param: string, variant: FilterVariant): SplitFilter
} = dual(2, (param: string, variant: FilterVariant): SplitFilter => {
  const parts = Str.split(param, ".")

  for (let count = Math.min(MAX_OPERATOR_PART_COUNT, parts.length); count > 0; count--) {
    const found = HashMap.get(OPERATORS_BY_NAME, Str.toLowerCase(A.join(A.take(parts, count), ".")))
    if (O.isNone(found) || !getIsVariantOperator(found.value, variant)) continue
    const operator = found.value
    if (count === parts.length && !getIsValuelessOperator(operator)) continue

    return { operator, rawValue: A.join(A.drop(parts, count), ".") }
  }

  return {
    operator: getPlainFilterOperator(variant, pipe(param, Str.includes(","))),
    rawValue: param
  }
})

const getIsVariantOperator: {
  (variant: FilterVariant): (operator: FilterOperator) => boolean
  (operator: FilterOperator, variant: FilterVariant): boolean
} = dual(2, (operator: FilterOperator, variant: FilterVariant): boolean =>
  A.some(getFilterOperators(variant), (option) => option.value === operator)
)

const parseListValue: {
  (operator: FilterOperator): (rawValue: string) => string[]
  (rawValue: string, operator: FilterOperator): string[]
} = dual(2, (rawValue: string, operator: FilterOperator): string[] => {
  const items: string[] = []
  let item = ""
  let isQuoted = false
  let wasQuoted = false

  for (let index = 0; index < rawValue.length; index++) {
    const char = rawValue[index]

    if (char === '"') {
      if (isQuoted && rawValue[index + 1] === '"') {
        item += char
        index++
      } else {
        isQuoted = !isQuoted
        wasQuoted = true
      }
    } else if (char === "," && !isQuoted) {
      items.push(wasQuoted ? item : Str.trim(item))
      item = ""
      wasQuoted = false
    } else {
      item += char
    }
  }
  if (Str.isNonEmpty(rawValue)) items.push(wasQuoted ? item : Str.trim(item))

  if (operator === "isBetween") return [items[0] ?? "", items[1] ?? ""]
  return A.filter(items, Str.isNonEmpty)
})

function joinListValue(values: string[]) {
  return A.join(
    A.map(values, (value) =>
      /[,"]/.test(value) || value !== Str.trim(value) ? `"${pipe(value, Str.replaceAll('"', '""'))}"` : value
    ),
    ","
  )
}

const getIsSameFilter: {
  (b: ColumnFilterItem): (a: ColumnFilterItem) => boolean
  (a: ColumnFilterItem, b: ColumnFilterItem): boolean
} = dual(2, (a: ColumnFilterItem, b: ColumnFilterItem): boolean => {
  if (a.operator !== b.operator) return false
  if (!A.isArray(a.value) || !A.isArray(b.value)) {
    return a.value === b.value
  }
  const otherValue = b.value
  return a.value.length === otherValue.length && A.every(a.value, (item, index) => item === otherValue[index])
})

function getKeys<TKey extends string>(record: Record<TKey, unknown>) {
  return A.filter(R.keys(record), (key) => R.has(record, key))
}
