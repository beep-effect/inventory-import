/**
 * Local change: its native Map and Set moved to Effect's collections (collections:check, 2026-11-29); no longer as its
 * registry has it.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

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

const OPERATORS_BY_NAME = HashMap.fromIterable(
  getKeys(FILTER_OPERATORS).flatMap((operator): [string, FilterOperator][] => [
    [FILTER_OPERATORS[operator], operator],
    [operator.toLowerCase(), operator]
  ])
)

const MAX_OPERATOR_PART_COUNT = 3

const LIST_OPERATORS = HashSet.make<ReadonlyArray<FilterOperator>>("inArray", "notInArray", "isBetween")

export function getSortingStateParser<TColumnId extends string = string>(
  columnIds?: readonly TColumnId[] | HashSet.HashSet<TColumnId>
) {
  const validIds = getIdSet(columnIds)

  return createParser<ColumnSortItem<TColumnId>[]>({
    parse: (value) => {
      const sorting = parseSorting(value)
      return sorting && getHasKnownIds(sorting, validIds) ? sorting : null
    },
    serialize: (value) => {
      const compact = value.map((item) => `${item.id}.${item.desc ? "desc" : "asc"}`).join(",")
      const parsed = parseSorting(compact)

      // Ids with a comma, or a first id starting with `[`, don't round-trip.
      return parsed && getIsSameSorting(parsed, value) ? compact : JSON.stringify(value)
    },
    eq: getIsSameSorting
  })
}

export const getColumnFilterParser: {
  (
    variant: FilterVariant
  ): <TColumnId extends string>(id: TColumnId) => ReturnType<typeof parseAsNativeArrayOf<ColumnFilterItem<TColumnId>>>
  <TColumnId extends string>(
    id: TColumnId,
    variant: FilterVariant
  ): ReturnType<typeof parseAsNativeArrayOf<ColumnFilterItem<TColumnId>>>
} = dual(
  2,
  <TColumnId extends string>(
    id: TColumnId,
    variant: FilterVariant
  ): ReturnType<typeof parseAsNativeArrayOf<ColumnFilterItem<TColumnId>>> => {
    return parseAsNativeArrayOf(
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
  }
)

export const parseColumnFilter: {
  (variant: FilterVariant, param: string): <TColumnId extends string>(id: TColumnId) => ColumnFilterItem<TColumnId>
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

export function serializeColumnFilter(filter: ColumnFilterItem) {
  const name = FILTER_OPERATORS[filter.operator]
  if (getIsValuelessOperator(filter.operator)) return name

  const rawValue = Array.isArray(filter.value) ? joinListValue(filter.value) : filter.value

  if (filter.operator === getPlainFilterOperator(filter.variant, Array.isArray(filter.value))) {
    const implicit = parseColumnFilter(filter.id, filter.variant, rawValue)
    if (getIsSameFilter(implicit, filter)) return rawValue
  }

  return `${name}.${rawValue}`
}

export const getColumnFilters: {
  (
    values: Partial<Record<string, unknown>>
  ): <TColumnId extends string>(columnIds: readonly TColumnId[]) => ColumnFilterItem<TColumnId>[]
  <TColumnId extends string>(
    columnIds: readonly TColumnId[],
    values: Partial<Record<string, unknown>>
  ): ColumnFilterItem<TColumnId>[]
} = dual(
  2,
  <TColumnId extends string>(
    columnIds: readonly TColumnId[],
    values: Partial<Record<string, unknown>>
  ): ColumnFilterItem<TColumnId>[] => {
    return columnIds.flatMap((id) => {
      const filters: unknown = values[id]
      if (!Array.isArray(filters)) return []

      return filters.map((filter: ColumnFilterItem<TColumnId>, index) => ({
        ...filter,
        filterId: `${id}-${index}`
      }))
    })
  }
)

export const sortColumnFiltersByIds: {
  (columnIds: readonly string[]): <TFilter extends ColumnFilterItem>(filters: TFilter[]) => TFilter[]
  <TFilter extends ColumnFilterItem>(filters: TFilter[], columnIds: readonly string[]): TFilter[]
} = dual(2, <TFilter extends ColumnFilterItem>(filters: TFilter[], columnIds: readonly string[]): TFilter[] => {
  const positions = HashMap.fromIterable(columnIds.map((id, index): [string, number] => [id, index]))
  const positionOf = (id: string) =>
    O.match(HashMap.get(positions, id), { onNone: () => Number.POSITIVE_INFINITY, onSome: (index) => index })

  return [...filters].sort((a, b) => positionOf(a.id) - positionOf(b.id))
})

export function getColumnFiltersKey(filters: ColumnFilterItem[]) {
  return filters
    .map((filter) => `${filter.id}=${serializeColumnFilter(filter)}`)
    .sort()
    .join("&")
}

// Effect Schema instead of upstream's zod: one schema library in the app. Bad JSON and wrong shapes both read as no sort.
const decodeSortingJson = S.decodeUnknownOption(S.fromJsonString(S.Array(S.Struct({ id: S.String, desc: S.Boolean }))))

function parseSorting(value: string): ColumnSortItem[] | null {
  if (value.startsWith("[")) {
    return O.match(decodeSortingJson(value), {
      onNone: () => null,
      onSome: (items) => items.map(({ id, desc }) => ({ id, desc }))
    })
  }

  const sorting: ColumnSortItem[] = []

  for (const part of value.split(",")) {
    const index = part.lastIndexOf(".")
    const order = part.slice(index + 1)

    if (index <= 0 || (order !== "asc" && order !== "desc")) return null

    sorting.push({ id: part.slice(0, index), desc: order === "desc" })
  }

  return sorting
}

function getIdSet<TColumnId extends string>(ids?: readonly TColumnId[] | HashSet.HashSet<TColumnId>) {
  if (!ids) return null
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
    return knownIds === null || items.every((item) => HashSet.has(knownIds, item.id))
  }
)

const getIsSameSorting: {
  (b: ColumnSortItem[]): (a: ColumnSortItem[]) => boolean
  (a: ColumnSortItem[], b: ColumnSortItem[]): boolean
} = dual(2, (a: ColumnSortItem[], b: ColumnSortItem[]): boolean => {
  return a.length === b.length && a.every((item, index) => item.id === b[index]?.id && item.desc === b[index]?.desc)
})

type SplitFilter = { readonly operator: FilterOperator; readonly rawValue: string }

const splitFilterOperator: {
  (variant: FilterVariant): (param: string) => SplitFilter
  (param: string, variant: FilterVariant): SplitFilter
} = dual(2, (param: string, variant: FilterVariant): SplitFilter => {
  const parts = param.split(".")

  for (let count = Math.min(MAX_OPERATOR_PART_COUNT, parts.length); count > 0; count--) {
    const found = HashMap.get(OPERATORS_BY_NAME, parts.slice(0, count).join(".").toLowerCase())
    if (O.isNone(found) || !getIsVariantOperator(found.value, variant)) continue
    const operator = found.value
    if (count === parts.length && !getIsValuelessOperator(operator)) continue

    return { operator, rawValue: parts.slice(count).join(".") }
  }

  return {
    operator: getPlainFilterOperator(variant, param.includes(",")),
    rawValue: param
  }
})

const getIsVariantOperator: {
  (variant: FilterVariant): (operator: FilterOperator) => boolean
  (operator: FilterOperator, variant: FilterVariant): boolean
} = dual(2, (operator: FilterOperator, variant: FilterVariant): boolean => {
  return getFilterOperators(variant).some((option) => option.value === operator)
})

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
      items.push(wasQuoted ? item : item.trim())
      item = ""
      wasQuoted = false
    } else {
      item += char
    }
  }
  if (Str.isNonEmpty(rawValue)) items.push(wasQuoted ? item : item.trim())

  if (operator === "isBetween") return [items[0] ?? "", items[1] ?? ""]
  return items.filter(Str.isNonEmpty)
})

function joinListValue(values: string[]) {
  return values
    .map((value) => (/[,"]/.test(value) || value !== value.trim() ? `"${value.replaceAll('"', '""')}"` : value))
    .join(",")
}

const getIsSameFilter: {
  (b: ColumnFilterItem): (a: ColumnFilterItem) => boolean
  (a: ColumnFilterItem, b: ColumnFilterItem): boolean
} = dual(2, (a: ColumnFilterItem, b: ColumnFilterItem): boolean => {
  if (a.operator !== b.operator) return false
  if (!Array.isArray(a.value) || !Array.isArray(b.value)) {
    return a.value === b.value
  }
  const otherValue = b.value
  return a.value.length === otherValue.length && a.value.every((item, index) => item === otherValue[index])
})

function getKeys<TKey extends string>(record: Record<TKey, unknown>) {
  return Object.keys(record).filter((key): key is TKey => Object.hasOwn(record, key))
}
