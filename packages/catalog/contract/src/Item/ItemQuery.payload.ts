/**
 * ONE QUESTION ABOUT THE ITEMS: which page, in what order, and narrowed how. The table on the Items page asks
 * it and the server answers it in SQL, so a list of 50,000 items is never sent to the browser to be sorted there. The
 * shape is the data table kit's own query (page, page size, sorting, filters, how the filters join), so what the
 * table holds is what the server reads.
 *
 * **Details**
 *
 * The one thing not to break: a column is named only by an id from the lists below. The server turns an id into a
 * column through a fixed table and a value into a bound parameter; nothing the browser sends is ever SQL.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { withStatics } from "@beep/schema/SchemaUtils"
import { nullAsNone } from "@beep/schema/Wire"

import { $I } from "../internal/identity.ts"
import { Category, categories } from "../values/Category.value.ts"
import { maxCount } from "./values/Count.value.ts"
import { StoredItem } from "./values/StoredItem.value.ts"
import { UnitCost } from "./values/UnitCost.value.ts"
import { Uom, uoms } from "./values/Uom.value.ts"

/**
 * How each column that can be filtered is compared: `text` is searched, `select` is one of a fixed list, and
 * `number` is a number as the person types it; a unit cost is typed in dollars ("12.50"). Active and Lot tracked are
 * a select of two values, "true" and "false", which the screen words Yes and No.
 *
 * @category constants
 */
export const itemFilterVariants = {
  name: "text",
  sku: "text",
  description: "text",
  category: "select",
  uom: "select",
  isActive: "select",
  lotTracked: "select",
  quantityOnHand: "number",
  unitCost: "number"
} as const

/**
 * The page sizes the table offers. The largest is the most rows one answer carries.
 *
 * @category constants
 */
export const itemPageSizes = [10, 20, 30, 40, 50] as const

/**
 * The id of the change that made an item's record what it is; never a counter
 *
 * **Details**
 *
 * The id of the change that made an item's record what it is: a text its sender gives, new for every create and
 * every replace.
 *
 * A restore puts back the version the replace found, so the import that made that version can still take its own
 * change back. A counter cannot do that: one that restarts would let a late removal naming 1 meet another import's
 * create.
 *
 * @see {@link Version.Encoded} for the change identifier to supply with the item
 * @category models
 */
export const Version = S.String.check(S.isMinLength(1), S.isMaxLength(64)).pipe(
  $I.annotate("Version", {
    description: "The id of the change that made an item's record what it is; never a counter"
  })
)
export type Version = typeof Version.Type
export declare namespace Version {
  /**
   * The `Version` shape as it is encoded.
   *
   * @see {@link Version} for the length limits checked when reading a change identifier
   * @category models
   */
  export type Encoded = string
}

/**
 * A stored item and the version the editor saw
 *
 * **Details**
 *
 * The record and the version come from the same projection row.
 *
 * @see {@link ItemPageRow.Encoded} for the stored fields and version to send together
 * @category models
 */
export class ItemPageRow extends S.Opaque<ItemPageRow, StoredItem>()(
  S.Struct({
    ...StoredItem.fields,
    version: Version.annotateKey({ description: "The version to name when editing this row" })
  }).pipe($I.annotate("ItemPageRow", { description: "A stored item and the version the editor saw" }))
) {
  static readonly is = S.is(this)
}
export declare namespace ItemPageRow {
  /**
   * The row returned by the model.
   *
   * @see {@link ItemPageRow} for how the editor reads the stored fields and their version
   * @category models
   */
  export interface Encoded extends StoredItem.Encoded {
    readonly version: Version.Encoded
  }
}

/**
 * One page of items, and how many pages and items the same filters give in all
 *
 * @see {@link ItemPage.Encoded} for the item rows, page count and total the query supplies
 * @category models
 */
export class ItemPage extends S.Opaque<ItemPage, { readonly brand: unique symbol }>()(
  S.Struct({
    data: S.Array(StoredItem).annotateKey({ description: "The items on this page, in the order asked for" }),
    pageCount: S.Natural.annotateKey({ description: "How many pages the same filters give at this page size" }),
    total: S.Natural.annotateKey({ description: "Items that pass the filters, on every page together" })
  }).pipe(
    $I.annotate("ItemPage", {
      description: "One page of items, and how many pages and items the same filters give in all"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)

  /** Shared page builders preserve the projection token when the source provides it. */
  static readonly fromRows = (page: {
    readonly data: ReadonlyArray<StoredItem>
    readonly total: number
    readonly pageCount: number
  }): ItemPage => (ModelItemPage.is(page) ? page : ItemPage.make(page))
}
export declare namespace ItemPage {
  /**
   * `ItemPage` on the wire.
   *
   * @see {@link ItemPage} for how the query result becomes a page of stored items
   * @category models
   */
  export interface Encoded {
    readonly data: ReadonlyArray<StoredItem.Encoded>
    readonly pageCount: number
    readonly total: number
  }
}

/**
 * The Items page as read from the model projection
 *
 * @see {@link ModelItemPage.Encoded} for the page fields and versioned rows the projection supplies
 * @category models
 */
export class ModelItemPage extends S.Opaque<ModelItemPage, Pick<ItemPage, "brand">>()(
  S.Struct({
    ...ItemPage.fields,
    data: S.Array(ItemPageRow).annotateKey({ description: "The versioned items in query order" })
  }).pipe($I.annotate("ModelItemPage", { description: "The Items page as read from the model projection" }))
) {
  static readonly is = S.is(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}
export declare namespace ModelItemPage {
  /**
   * The page on the wire.
   *
   * @see {@link ModelItemPage} for how the query response is decoded into versioned rows
   * @category models
   */
  export interface Encoded extends ItemPage.Encoded {
    readonly data: ReadonlyArray<ItemPageRow.Encoded>
  }
}

// One value a facet offers: only a value an item can have. The type stays text, the form the host reads from SQL;
// the check holds it to the list, and generates from it.
const facetValue: {
  (description: string): (values: ReadonlyArray<string>) => S.String
  (values: ReadonlyArray<string>, description: string): S.String
} = dual(2, (values: ReadonlyArray<string>, description: string): S.String =>
  S.String.check(S.isPattern(new RegExp(`^(${A.join(values, "|")})$`))).annotateKey({ description })
)

const itemCount = S.Int.check(S.isBetween({ minimum: 1, maximum: maxCount })).annotateKey({
  description: "How many items have it: one at least, since a value no item has is left out"
})

type FacetCountsSchema = S.$Array<S.Struct<{ readonly value: S.String; readonly count: S.Int }>>

// Each value in use and how many items have it. A value is listed once at most (the facets' own check), so the list
// is bounded by the values before that check reads it.
const facetCounts: {
  (description: string): (values: ReadonlyArray<string>) => FacetCountsSchema
  (values: ReadonlyArray<string>, description: string): FacetCountsSchema
} = dual(2, (values: ReadonlyArray<string>, description: string): FacetCountsSchema =>
  S.Array(
    S.Struct({ value: facetValue(values, "The value as stored"), count: itemCount }).annotate({
      description: "One value in use, and how many items have it"
    })
  )
    .check(S.isMaxLength(values.length))
    .annotateKey({ description })
)

const switchValues = ["true", "false"] as const

type RangeSchema<End extends S.Top> = S.Struct<{
  readonly min: S.OptionFromNullOr<End>
  readonly max: S.OptionFromNullOr<End>
}>

// The ends of a range: both there when the organization has items, both null when it has none.
const range: {
  (description: string): <End extends S.Top>(end: End) => RangeSchema<End>
  <End extends S.Top>(end: End, description: string): RangeSchema<End>
} = dual(2, <End extends S.Top>(end: End, description: string): RangeSchema<End> =>
  S.Struct({
    min: end.pipe(nullAsNone({ description: "The lowest value; null when no item has one" })),
    max: end.pipe(nullAsNone({ description: "The highest value; null when no item has one" }))
  }).annotateKey({ description })
)

// A unit cost as the host's range reads it: dollars as a number, never below zero, no higher than a cost can be.
const costEnd = S.Finite.check(S.isBetween({ minimum: 0, maximum: 1_000_000_000_000 }))
const quantityEnd = S.Int.check(S.isBetween({ minimum: 0, maximum: maxCount }))

class ItemFacetsWire extends S.Opaque<ItemFacetsWire, { readonly brand: unique symbol }>()(
  S.Struct({
    total: S.Int.check(S.isBetween({ minimum: 0, maximum: maxCount })).annotateKey({
      description: "How many items the organization has, unfiltered"
    }),
    category: facetCounts(categories, "Each category in use, and how many items have it"),
    uom: facetCounts(uoms, "Each unit of measure in use, and how many items have it"),
    isActive: facetCounts(
      switchValues,
      'How many items are active ("true") and how many are not ("false"); a value no item has is left out'
    ),
    lotTracked: facetCounts(
      switchValues,
      'How many items are lot tracked ("true") and how many are not ("false"); a value no item has is left out'
    ),
    quantityOnHand: range(quantityEnd, "The lowest and highest quantity on hand; null with no items"),
    unitCost: range(costEnd, "The lowest and highest unit cost, in dollars; null with no items")
  }).pipe($I.annotate("ItemFacetsWire", { description: "The counts and ranges sent with a filtered item list." }))
) {
  static readonly is = S.is(this)
}
// The facets as plain values, not the wire class: what `ItemFacets` decodes to, so a store builds them as they are.
type ItemFacetsShape = S.Struct.Type<typeof ItemFacetsWire.fields>
type Listed = ItemFacetsShape["category"]
type Range = ItemFacetsShape["unitCost"]

const isFacetsWire: (input: unknown) => input is ItemFacetsShape = ItemFacetsWire.is

/** True when the list counts every one of `total` items once, each value once. */
const countsAll: {
  (total: number): (listed: Listed) => boolean
  (listed: Listed, total: number): boolean
} = dual(
  2,
  (listed: Listed, total: number): boolean =>
    A.reduce(listed, 0, (n, entry) => n + entry.count) === total &&
    A.dedupe(A.map(listed, (entry) => entry.value)).length === listed.length
)

/**
 * True when the range has both ends exactly when there are items, the lowest first, and one end twice over one item: a
 * single item cannot span two values.
 */
const spans: {
  (total: number): (ends: Range) => boolean
  (ends: Range, total: number): boolean
} = dual(2, ({ min, max }: Range, total: number): boolean => {
  if (total === 0) return O.isNone(min) && O.isNone(max)
  if (O.isNone(min) || O.isNone(max)) return false
  if (total > 1) return min.value <= max.value
  return total > 0 && min.value === max.value
})

/** True when the facets are what some list of items would give: every count adds up, every range in order. */
const describesItems = (facets: ItemFacetsShape): boolean =>
  countsAll(facets.category, facets.total) &&
  countsAll(facets.uom, facets.total) &&
  countsAll(facets.isActive, facets.total) &&
  countsAll(facets.lotTracked, facets.total) &&
  spans(facets.quantityOnHand, facets.total) &&
  spans(facets.unitCost, facets.total)

// What generated facets are counted from: the items themselves, as the host counts them in SQL.
class FacetItem extends S.Opaque<FacetItem, { readonly brand: unique symbol }>()(
  S.Struct({
    category: Category,
    uom: Uom,
    isActive: S.Boolean,
    lotTracked: S.Boolean,
    quantityOnHand: quantityEnd,
    unitCost: UnitCost
  }).pipe(
    $I.annotate("FacetItem", {
      description: "The fields of one item used to count facets and set their ranges"
    })
  )
) {}
const FacetItems = S.Array(FacetItem)

/** Each value the items have, with how many have it: a value no item has is not listed. */
const countsOf: {
  (valueOf: (item: FacetItem) => string): (items: ReadonlyArray<FacetItem>) => Listed
  (items: ReadonlyArray<FacetItem>, valueOf: (item: FacetItem) => string): Listed
} = dual(2, (items: ReadonlyArray<FacetItem>, valueOf: (item: FacetItem) => string): Listed =>
  R.collect(A.groupBy(items, valueOf), (value, group) => ({ value, count: group.length }))
)

const rangeOf = (ends: ReadonlyArray<number>): Range =>
  A.match(ends, {
    onEmpty: () => ({ min: O.none(), max: O.none() }),
    onNonEmpty: (values) => ({ min: O.some(A.min(values, Order.Number)), max: O.some(A.max(values, Order.Number)) })
  })

const facetsOf = (items: ReadonlyArray<FacetItem>): ItemFacetsShape => ({
  total: items.length,
  category: countsOf(items, (item) => item.category),
  uom: countsOf(items, (item) => item.uom),
  isActive: countsOf(items, (item) => `${item.isActive}`),
  lotTracked: countsOf(items, (item) => `${item.lotTracked}`),
  quantityOnHand: rangeOf(A.map(items, (item) => item.quantityOnHand)),
  unitCost: rangeOf(A.map(items, (item) => BigDecimal.toNumberUnsafe(item.unitCost)))
})

const CountedFacets = S.declare(
  (input: unknown): input is ItemFacetsShape => isFacetsWire(input) && describesItems(input)
).pipe(
  $I.annotate("CountedFacets", {
    description: "Facets whose every list counts each item once and whose ranges are there exactly when items are",
    expected:
      "facets whose lists each add up to the total, and whose ranges have both ends, lowest first, when there are items",
    // Arbitrary facets are counted from arbitrary items, as the host counts its own: they always describe items.
    toCodecArbitrary: () =>
      S.link<ItemFacetsShape>()(FacetItems, {
        decode: SchemaGetter.transform(facetsOf),
        encode: SchemaGetter.forbiddenEncoding
      })
  })
)

/**
 * What the filters can offer for this organization's items: each category and unit in use with how many items have it, and the lowest and highest quantity on hand and unit cost
 *
 * **Details**
 *
 * What the filters can offer for this organization's items: each category and unit of measure in use with how many
 * items have it, and the lowest and highest quantity on hand and unit cost (dollars). Counted over all the items, not
 * the filtered ones. Every item has a category, a unit and both switches, so each list adds up to `total`; and a range
 * has both ends exactly when there are items. Facets that say otherwise are refused.
 *
 *
 *
 * @see {@link ItemFacets.Encoded} for the counts and ranges to send with the available filters
 * @category models
 */
export const ItemFacets = ItemFacetsWire.pipe(
  S.decodeTo(CountedFacets),
  $I.annotate("ItemFacets", {
    description:
      "What the filters can offer for this organization's items: each category and unit in use with how many items have it, and the lowest and highest quantity on hand and unit cost"
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    is: S.is(schema)
  }))
)
export type ItemFacets = typeof ItemFacets.Type
export declare namespace ItemFacets {
  /**
   * `ItemFacets` on the wire.
   *
   * @see {@link ItemFacets} for how the filter controls read counts and ranges
   * @category models
   */
  export interface Encoded {
    readonly total: number
    readonly category: ReadonlyArray<{ readonly value: string; readonly count: number }>
    readonly uom: ReadonlyArray<{ readonly value: string; readonly count: number }>
    readonly isActive: ReadonlyArray<{ readonly value: string; readonly count: number }>
    readonly lotTracked: ReadonlyArray<{ readonly value: string; readonly count: number }>
    readonly quantityOnHand: { readonly min: number | null; readonly max: number | null }
    readonly unitCost: { readonly min: number | null; readonly max: number | null }
  }
}
