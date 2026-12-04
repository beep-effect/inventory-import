/**
 * An item row as SQLite stores it, and its reading into an item: shared by the two stores of this host.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"
import * as SqlClient from "effect/sql/SqlClient"

import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { Stocking, stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"

import { item } from "../Item.table.ts"
import { $I } from "./identity.ts"
import { stockingColumns, stockingToColumns } from "./stockingColumns.ts"

const fields = {
  ...Struct.omit(StoredItem.fields, ["stocking"]),
  lotTracked: S.BooleanFromBit,
  // Read through the item's own tags field: tags stored before they were checked read lower case, each once.
  tags: StoredItem.fields.tags.pipe(S.fromJsonString),
  dimensions: Dimensions.pipe(S.fromJsonString, S.OptionFromNullOr),
  vendors: Vendor.pipe(S.Array, S.fromJsonString)
}
class StoredColumns extends S.Opaque<StoredColumns, { readonly brand: unique symbol }>()(
  S.Struct({
    ...fields,
    ...stockingColumns
  }).pipe($I.annotate("StoredColumns", { description: "An item as stored by SQLite" }))
) {}

/**
 * The stored fields selected by both item readers.
 *
 * @category constants
 */
export const itemReadFields = StoredColumns.fields

class StockedRow extends S.Opaque<StockedRow, { readonly brand: unique symbol }>()(
  S.Struct({ ...Struct.map(fields, S.toType), stocking: Stocking }).pipe(
    $I.annotate("StockedRow", {
      description: "An item drawn from one of the allowed stocking states"
    })
  )
) {}

type RowValues = Omit<StoredColumns, "brand">
const GeneratedRow = S.declare<RowValues>(S.is(StoredColumns), {
  description: "An item row generated from the stocking states the table allows",
  toCodecArbitrary: () =>
    S.link<RowValues>()(StockedRow, {
      decode: SchemaGetter.transform(({ stocking, ...row }: StockedRow) =>
        StoredColumns.make({
          ...row,
          ...stockingToColumns(stocking)
        })
      ),
      encode: SchemaGetter.forbiddenEncoding
    })
})

/**
 * An item row as SQLite stores it
 *
 * **Details**
 *
 * An item as SQLite stores it, decoded by both item readers. The compatibility reader accepts the stored columns
 * independently. Generation projects a valid Stocking case to the two columns the table checks together.
 *
 * @category models
 */
export class ItemRow extends S.Opaque<ItemRow, { readonly brand: unique symbol }>()(
  StoredColumns.pipe(
    S.decodeTo(GeneratedRow),
    $I.annotate("ItemRow", { description: "An item row as SQLite stores it" })
  )
) {}

export declare namespace ItemRow {
  /**
   * Selected item columns with numeric flags and JSON text for compound values.
   *
   * @category models
   */
  export interface Encoded extends Omit<
    StoredItem.Encoded,
    "stocking" | "lotTracked" | "tags" | "dimensions" | "vendors"
  > {
    readonly isActive: 0 | 1
    readonly discontinuedOn: string | null
    readonly lotTracked: 0 | 1
    readonly tags: string
    readonly dimensions: string | null
    readonly vendors: string
  }
}

/**
 * The item a row holds: its two stocking columns read as one value (the table's CHECK refuses the impossible pair).
 *
 * @category converting
 */
export const storedItem = (row: ItemRow): StoredItem => {
  const { discontinuedOn, isActive, ...rest } = row
  return StoredItem.make({ ...rest, stocking: stockingOf({ isActive, discontinuedOn }) })
}

/**
 * An item row read as the item it holds
 *
 * **Details**
 *
 * An item row read as the item it holds, in one decode: every reader of items takes it as its result. Items are
 * written by their own insert and edit schemas, so this codec does not encode.
 *
 * @category models
 */
export const StoredItemFromRow = ItemRow.pipe(
  S.decodeTo(S.toType(StoredItem), {
    decode: SchemaGetter.transform(storedItem),
    encode: SchemaGetter.forbidden(() => "An item is written by its insert or edit, never back into a read row")
  }),
  $I.annotate("StoredItemFromRow", { description: "An item row read as the item it holds" })
)

export type StoredItemFromRow = typeof StoredItemFromRow.Type

export declare namespace StoredItemFromRow {
  /**
   * The selected item as SQLite stores it, before the item row is decoded.
   *
   * @category models
   */
  export type Encoded = ItemRow.Encoded
}

/**
 * The columns of `item` that `ItemRow` reads, in one place for every query that answers items.
 *
 * @category getters
 */
export const itemColumns = (sql: SqlClient.SqlClient) =>
  sql`id, sku, name, description, category, uom, unitCost, quantityOnHand, reorderPoint, isActive, lotTracked, tags,
    firstReceivedOn, discontinuedOn, dimensions, vendors, createdAt, createdBy, revision`

/**
 * The columns of `item` that `ItemRow` reads, as a Drizzle selection keyed by their stored names, so a select or a
 * RETURNING built with Drizzle answers each under the name `ItemRow` decodes.
 *
 * @category constants
 */
export const itemSelection = {
  id: item.id,
  sku: item.sku,
  name: item.name,
  description: item.description,
  category: item.category,
  uom: item.uom,
  unitCost: item.unitCost,
  quantityOnHand: item.quantityOnHand,
  reorderPoint: item.reorderPoint,
  isActive: item.isActive,
  lotTracked: item.lotTracked,
  tags: item.tags,
  firstReceivedOn: item.firstReceivedOn,
  discontinuedOn: item.discontinuedOn,
  dimensions: item.dimensions,
  vendors: item.vendors,
  createdAt: item.createdAt,
  createdBy: item.createdBy,
  revision: item.revision
}
