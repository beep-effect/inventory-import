/**
 * The Items table's questions answered over a list of items, as the memory stores answer them: one page searched,
 * filtered and sorted, with its total and page count, and what the filters can offer. One more rule of a read: the id
 * a page names an item of the catalog's model by.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { ItemFacets } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { FilterOperator } from "@inventory/catalog-contract/Item/values/FilterOperator.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemFilterColumn } from "@inventory/catalog-contract/Item/values/ItemFilterColumn.value"
import type { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import type { ItemSort } from "@inventory/catalog-contract/Item/values/ItemSort.value"
import { ItemSortColumn } from "@inventory/catalog-contract/Item/values/ItemSortColumn.value"
import { isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { Category, categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"

import { searchWords } from "./ItemSearch.rules.ts"
import type { ItemInstance } from "./values/ItemInstance.value.ts"
import type { ItemRow } from "./values/ItemRow.value.ts"

const textOf: {
  (item: StoredItem, column: ItemFilter["id"]): O.Option<string>
  (column: ItemFilter["id"]): (item: StoredItem) => O.Option<string>
} = dual(2, (item: StoredItem, column: ItemFilter["id"]): O.Option<string> =>
  ItemFilterColumn.match(column, {
    name: () => O.some(item.name),
    sku: () => O.some(item.sku),
    description: () => item.description,
    category: () => O.some(categoryWords[item.category]),
    uom: () => O.some(item.uom),
    isActive: () => O.some(`${isActive(item.stocking)}`),
    lotTracked: () => O.some(`${item.lotTracked}`),
    quantityOnHand: () => O.some(`${item.quantityOnHand}`),
    unitCost: () => item.unitCost.pipe(costDigits, O.some)
  })
)

const numberOf: {
  (item: StoredItem, column: ItemFilter["id"]): O.Option<number>
  (column: ItemFilter["id"]): (item: StoredItem) => O.Option<number>
} = dual(2, (item: StoredItem, column: ItemFilter["id"]): O.Option<number> =>
  ItemFilterColumn.matchOrElse(
    column,
    {
      quantityOnHand: () => O.some(item.quantityOnHand),
      unitCost: () => O.some(Number(costDigits(item.unitCost)))
    },
    () => O.none()
  )
)

const listOf = (value: ItemFilter["value"]): ReadonlyArray<string> => (P.isString(value) ? [value] : value)

const asNumber = (text: string): O.Option<number> =>
  Str.isEmpty(Str.trim(text)) || !Number.isFinite(Number(text)) ? O.none() : O.some(Number(text))

/**
 * The text a value an item leaves out is compared as: empty, as the adapter's `IS NULL OR ... NOT LIKE` and
 * `IS NULL OR = ''` treat a column with no value.
 */
const leftOutText = ""

// None: the filter is half-typed or does not suit its column, and is left out, as the adapter leaves it out.
const passes: {
  (item: StoredItem, filter: ItemFilter): O.Option<boolean>
  (filter: ItemFilter): (item: StoredItem) => O.Option<boolean>
} = dual(2, (item: StoredItem, filter: ItemFilter): O.Option<boolean> => {
  const has = O.filter(textOf(item, filter.id), Str.isNonEmpty)
  const supplied = listOf(filter.value)
  const values = ItemFilterColumn.is.category(filter.id)
    ? A.map(supplied, (value) => (Category.is(value) ? categoryWords[value] : value))
    : supplied
  const typed = O.filter(A.head(values), Str.isNonEmpty)
  const filled = O.isSome(has)
  const text = O.match(has, { onNone: () => leftOutText, onSome: Str.toLowerCase })
  const number = numberOf(item, filter.id)
  // On a column of numbers each comparison reads the typed value as a number; on any other only eq and ne compare, as
  // text.
  const asNumbers = (compare: (n: number, wanted: number) => boolean): O.Option<boolean> =>
    O.flatMap(number, (n) =>
      typed.pipe(
        O.flatMap(asNumber),
        O.map((wanted) => compare(n, wanted))
      )
    )
  const equal = (same: boolean): O.Option<boolean> =>
    O.match(number, {
      onNone: () => O.map(typed, (first) => (Str.toLowerCase(first) === text) === same),
      onSome: (n) =>
        typed.pipe(
          O.flatMap(asNumber),
          O.map((wanted) => (n === wanted) === same)
        )
    })
  return FilterOperator.match(filter.operator, {
    isEmpty: () => O.some(!filled),
    isNotEmpty: () => O.some(filled),
    iLike: () => O.map(typed, (first) => Str.includes(Str.toLowerCase(first))(text)),
    notILike: () => O.map(typed, (first) => !Str.includes(Str.toLowerCase(first))(text)),
    inArray: () =>
      A.isReadonlyArrayEmpty(values) ? O.none() : O.some(A.some(values, (value) => Str.toLowerCase(value) === text)),
    notInArray: () =>
      A.isReadonlyArrayEmpty(values) ? O.none() : O.some(!A.some(values, (value) => Str.toLowerCase(value) === text)),
    eq: () => equal(true),
    ne: () => equal(false),
    lt: () => asNumbers((n, wanted) => n < wanted),
    lte: () => asNumbers((n, wanted) => n <= wanted),
    gt: () => asNumbers((n, wanted) => n > wanted),
    gte: () => asNumbers((n, wanted) => n >= wanted),
    isBetween: () =>
      O.flatMap(number, (n) => {
        const low = O.flatMap(A.get(values, 0), asNumber)
        const high = O.flatMap(A.get(values, 1), asNumber)
        if (O.isNone(low) && O.isNone(high)) return O.none()
        return O.some(!O.exists(low, (min) => n < min) && !O.exists(high, (max) => n > max))
      })
  })
})

const sortOrder = ItemSortColumn.match({
  name: () => Order.mapInput(Order.String, (item: StoredItem) => Str.toLowerCase(item.name)),
  sku: () => Order.mapInput(Order.String, (item: StoredItem) => item.sku),
  category: () => Order.mapInput(Order.String, (item: StoredItem) => item.category),
  uom: () => Order.mapInput(Order.String, (item: StoredItem) => item.uom),
  unitCost: () => Order.mapInput(Order.Number, (item: StoredItem) => Number(costDigits(item.unitCost))),
  quantityOnHand: () => Order.mapInput(Order.Number, (item: StoredItem) => item.quantityOnHand),
  reorderPoint: () => Order.mapInput(O.makeOrder(Order.Number), (item: StoredItem) => item.reorderPoint),
  firstReceivedOn: () => Order.mapInput(O.makeOrder(DateTime.Order), (item: StoredItem) => item.firstReceivedOn),
  createdAt: () => Order.mapInput(DateTime.Order, (item: StoredItem) => item.createdAt)
})

const compareBy = (sorting: ReadonlyArray<ItemSort>): Order.Order<StoredItem> =>
  Order.combineAll([
    ...A.map(sorting, (sort) => (sort.desc ? Order.flip(sortOrder(sort.id)) : sortOrder(sort.id))),
    Order.mapInput(Order.String, (item: StoredItem) => item.sku)
  ])

/**
 * One page of items, read over a list of them as the D1 adapters read it over a table: every search word held, the
 * filters passed (one that is half-typed or does not suit its column left out), sorted as asked with the SKU last,
 * and how many items and pages the same narrowing gives.
 *
 * **Details**
 *
 * The memory stores' read: the search finds a word only as it is typed, never with one letter different, and ranks
 * nothing; the D1 adapters do both, which their slow tests hold.
 *
 * @category getters
 */
export const pageOf: {
  /**
   * Data-first: the items, then the query.
   *
   * **Example** (No items give an empty page)
   *
   * ```ts
   * import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
   * import { pageOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
   *
   * const query = ItemQuery.make({ page: 1, perPage: 10, sorting: [], filters: [], joinOperator: "and", search: "" })
   *
   * pageOf([], query).total
   * // => 0
   * ```
   */
  (items: ReadonlyArray<StoredItem>, query: ItemQuery): ItemPage
  /**
   * Data-last: the query first, for a pipe.
   *
   * **Example** (Reading the first page of no items in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
   * import { pageOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
   *
   * const query = ItemQuery.make({ page: 1, perPage: 10, sorting: [], filters: [], joinOperator: "and", search: "" })
   *
   * pipe([], pageOf(query)).pageCount
   * // => 0
   * ```
   */
  (query: ItemQuery): (items: ReadonlyArray<StoredItem>) => ItemPage
} = dual(2, (items: ReadonlyArray<StoredItem>, query: ItemQuery): ItemPage => {
  const words = A.map(searchWords(query.search), Str.toLowerCase)
  const haystack = (item: StoredItem): string =>
    Str.toLowerCase(
      A.join(
        [item.sku, item.name, ...A.fromOption(item.description), categoryWords[item.category], A.join(item.tags, " ")],
        " "
      )
    )
  const searched = A.filter(items, (item) => A.every(words, (word) => Str.includes(word)(haystack(item))))
  const narrowed = A.filter(searched, (item) => {
    const verdicts = A.filterMap(
      query.filters,
      Filter.fromPredicateOption((filter) => passes(item, filter))
    )
    if (A.isReadonlyArrayEmpty(verdicts)) return true
    return query.joinOperator === "and" ? A.every(verdicts, (ok) => ok) : A.some(verdicts, (ok) => ok)
  })
  const sorted = A.sort(narrowed, Order.make(compareBy(query.sorting)))
  const from = (query.page - 1) * query.perPage
  return ItemPage.make({
    data: A.take(A.drop(sorted, from), query.perPage),
    pageCount: Math.ceil(sorted.length / query.perPage),
    total: sorted.length
  })
})

/**
 * What the Items table's filters can offer over a list of items: each category, unit, active flag and lot-tracked flag
 * in use with how many items have it, and the lowest and highest quantity on hand and unit cost.
 *
 * @category getters
 */
export const facetsOf = (items: ReadonlyArray<StoredItem>): ItemFacets => {
  // A category or unit in its stored order; a flag with "true" first, as D1 orders 1 before 0.
  const counts = (count: { readonly read: (item: StoredItem) => string; readonly order: Order.Order<string> }) =>
    A.map(
      A.sort(
        R.toEntries(A.groupBy(items, count.read)),
        Order.mapInput(count.order, ([value]: readonly [string, unknown]) => value)
      ),
      ([value, group]) => ({ value, count: group.length })
    )
  const range = (read: (item: StoredItem) => number) => {
    const values = A.map(items, read)
    return A.isReadonlyArrayNonEmpty(values)
      ? { min: O.some(A.min(values, Order.Number)), max: O.some(A.max(values, Order.Number)) }
      : { min: O.none<number>(), max: O.none<number>() }
  }
  return {
    total: items.length,
    category: counts({ read: (item) => item.category, order: Order.String }),
    uom: counts({ read: (item) => item.uom, order: Order.String }),
    isActive: counts({ read: (item) => `${isActive(item.stocking)}`, order: Order.flip(Order.String) }),
    lotTracked: counts({ read: (item) => `${item.lotTracked}`, order: Order.flip(Order.String) }),
    quantityOnHand: range((item) => item.quantityOnHand),
    unitCost: range((item) => Number(costDigits(item.unitCost)))
  }
}

// -- The id a page names an item of the model by --------------------------------------------------------------------

// Four 32-bit lanes of FNV-1a over the instance's characters, each started apart and finished by MurmurHash3's mix.
const offsets = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35] as const
const fnvPrime = 0x01000193

const mixed = (hash: number): number => {
  const first = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b)
  const second = Math.imul(first ^ (first >>> 13), 0xc2b2ae35)
  return (second ^ (second >>> 16)) >>> 0
}

// One lane: eight hex digits.
const laneOf = (lane: {
  readonly offset: number
  readonly index: number
  readonly codes: ReadonlyArray<number>
}): string =>
  Str.padStart(
    mixed(A.reduce(lane.codes, lane.offset, (hash, code) => Math.imul(hash ^ (code + lane.index), fnvPrime))).toString(
      16
    ),
    8,
    "0"
  )

/**
 * The id a page of the catalog's model names an item by: a version 4 UUID made from the item's instance, the same for
 * the same organization and SKU on every host and in every read.
 *
 * **Details**
 *
 * The model keeps no id of its own for an item: its instance (`<organization>/<SKU key>`) is its identity. A page
 * answers `StoredItem`, whose id is a UUID, so the instance is hashed into one: 128 bits from four lanes, with the
 * version and variant bits a version 4 UUID has. It is not drawn at random, so it is not the id today's `item` table
 * gave the item at its confirm; nothing writes it, and nothing looks an item up by it.
 *
 * **Gotchas**
 *
 * A SKU removed and created again in one organization gets the same id: it is the same instance.
 *
 * **Example** (The same instance names the same id)
 *
 * ```ts
 * import { itemIdOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
 *
 * const first = itemIdOf("org-1/SHH-9574")
 * const again = itemIdOf("org-1/SHH-9574")
 *
 * first === again // => true
 * ```
 *
 * @category converting
 */
export const itemIdOf = (instance: ItemInstance): ItemId => {
  const codes = A.flatMap(Str.split(instance, ""), (unit) => A.fromOption(Str.charCodeAt(unit, 0)))
  const hex = A.join(
    A.map(offsets, (offset, index) => laneOf({ offset, index, codes })),
    ""
  )
  // The variant's two top bits are 10: the digit is 8, 9, a or b, chosen by the hashed digit's two low bits.
  const variant = (8 + (Number.parseInt(Str.slice(hex, 16, 17), 16) % 4)).toString(16)
  return ItemId.make(
    `${Str.slice(hex, 0, 8)}-${Str.slice(hex, 8, 12)}-4${Str.slice(hex, 13, 16)}-${variant}${Str.slice(hex, 17, 20)}-${Str.slice(hex, 20, 32)}`
  )
}

/**
 * One row of the catalog's model read as the item it holds: its record decoded from the one text the row keeps, the
 * id `itemIdOf` makes, its aisle label (none when empty), when it was created, who created it and its revision.
 *
 * **Details**
 *
 * `createdBy` is the name a page shows: the D1 adapter reads it from the member record by the id the row keeps, and
 * the memory store, which has no member record, gives the id itself.
 *
 * @category converting
 */
export const storedItemOf = Effect.fn("ItemPage.storedItemOf")(function* (read: {
  readonly row: ItemRow
  readonly createdAt: DateTime.Utc
  readonly createdBy: string
  readonly revision: number
}): Effect.fn.Return<StoredItem, S.SchemaError> {
  const fields = yield* ItemFields.FromJson.decodeEffect(read.row.fields)
  return StoredItem.make(
    Struct.assign(fields, {
      id: itemIdOf(read.row.item),
      aisleLabel: O.liftPredicate(read.row.aisle, Str.isNonEmpty),
      shelfCode: O.liftPredicate(read.row.shelfCode, Str.isNonEmpty),
      createdAt: read.createdAt,
      createdBy: read.createdBy,
      revision: read.revision
    })
  )
})
