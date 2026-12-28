/**
 * How a row of `itemRow` is read as the item it holds: the row the catalog's model keeps of each item, its values one
 * JSON record beside the version and the revision they are on. The Items page, a review, a confirm and the assistants
 * all read an item through this one selection. The one thing not to break: the values and the version come from one
 * row, so an edit is never seen in one of them alone.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"

import type { SQL } from "drizzle-orm"
import { and, eq, sql } from "drizzle-orm"

import { member } from "@inventory/access-host/Member.table"
import { ItemPageRow, Version } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"
import { itemIdOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
import { ItemInstance } from "@inventory/catalog-domain/Item/values/ItemInstance.value"

import { itemRow } from "../ItemRow.table.ts"
import { itemRowCopy } from "../ItemRowCopy.table.ts"
import { $I } from "./identity.ts"
import { stockingColumns } from "./stockingColumns.ts"

/**
 * One key of the row's record, as SQLite's JSON functions read it: a text, a number, JSON `null` as NULL, a list or an
 * object as its JSON text, and `true` and `false` as 1 and 0.
 *
 * **Gotchas**
 *
 * The path is written into the statement, never bound, so give it a literal only.
 *
 * @category getters
 */
export const recorded = (path: string): SQL => sql`json_extract(${itemRow.fields}, ${sql.raw(`'$.${path}'`)})`

/**
 * True for a row whose item is active: inactive and discontinued items are not.
 *
 * @category predicates
 */
export const isActiveRow = sql`(${recorded("stocking.kind")} = 'Active')`

/** The stored item as a row of `itemRow` answers it, the instance in place of the id. */
class ItemRowItem extends S.Opaque<ItemRowItem, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Struct.omit(StoredItem.fields, ["id", "stocking"]),
    ...stockingColumns,
    lotTracked: S.BooleanFromBit,
    // Read through the item's own tags field: tags stored before they were checked read lower case, each once.
    tags: StoredItem.fields.tags.pipe(S.fromJsonString),
    dimensions: Dimensions.pipe(S.fromJsonString, S.OptionFromNullOr),
    vendors: Vendor.pipe(S.Array, S.fromJsonString),
    version: Version.annotateKey({ description: "The version read with these values" }),
    item: ItemInstance.pipe(S.annotateKey({ description: "The item's instance, which its id is worked out from" }))
  }).pipe($I.annotate("ItemRowItem", { description: "A stored item as a row of itemRow answers it" }))
) {}

/**
 * A row of itemRow read as the item it holds
 *
 * **Details**
 *
 * The item carries the version its values are on.
 *
 * @see {@link StoredItemFromItemRow.Encoded} for the selected values it reads the item from
 * @see {@link itemRowSelection} for the columns a statement selects for it
 * @category models
 */
export const StoredItemFromItemRow = ItemRowItem.pipe(
  S.decodeTo(S.toType(ItemPageRow), {
    decode: SchemaGetter.transform(({ item, isActive, discontinuedOn, ...rest }) =>
      ItemPageRow.make({ ...rest, id: itemIdOf(item), stocking: stockingOf({ isActive, discontinuedOn }) })
    ),
    encode: SchemaGetter.forbidden(
      () => "An item row is written by the ItemRows projection, never back into a read row"
    )
  }),
  $I.annotate("StoredItemFromItemRow", { description: "A row of itemRow read as the item it holds" })
)

export type StoredItemFromItemRow = typeof StoredItemFromItemRow.Type

export declare namespace StoredItemFromItemRow {
  /**
   * The selected values of a row, with numeric flags and JSON text for compound values, the item's instance and the
   * version they are on.
   *
   * @see {@link StoredItemFromItemRow} for the schema that reads it as the item
   * @category models
   */
  export interface Encoded extends Omit<
    StoredItem.Encoded,
    "id" | "stocking" | "lotTracked" | "tags" | "dimensions" | "vendors"
  > {
    readonly isActive: 0 | 1
    readonly discontinuedOn: string | null
    readonly lotTracked: 0 | 1
    readonly tags: string
    readonly dimensions: string | null
    readonly vendors: string
    readonly item: ItemInstance.Encoded
    readonly version: Version.Encoded
  }
}

/**
 * The item of a row alone, for a reader that needs no version.
 *
 * @category getters
 */
export const itemOfRow = (row: ItemPageRow): StoredItem => StoredItem.make(Struct.omit(row, ["version"]))

/**
 * What a row answers, each under the name `StoredItemFromItemRow` reads it by.
 *
 * @category constants
 */
export const itemRowSelection = {
  item: itemRow.item,
  sku: recorded("sku").as("sku"),
  name: recorded("name").as("name"),
  description: recorded("description").as("description"),
  category: recorded("category").as("category"),
  uom: recorded("uom").as("uom"),
  unitCost: recorded("unitCost").as("unitCost"),
  quantityOnHand: recorded("quantityOnHand").as("quantityOnHand"),
  reorderPoint: recorded("reorderPoint").as("reorderPoint"),
  isActive: isActiveRow.as("isActive"),
  discontinuedOn: recorded("stocking.on").as("discontinuedOn"),
  lotTracked: recorded("lotTracked").as("lotTracked"),
  tags: recorded("tags").as("tags"),
  firstReceivedOn: recorded("firstReceivedOn").as("firstReceivedOn"),
  dimensions: recorded("dimensions").as("dimensions"),
  vendors: recorded("vendors").as("vendors"),
  aisleLabel: sql`NULLIF(${itemRow.aisle}, '')`.as("aisleLabel"),
  createdAt: itemRow.createdAt,
  // The creator by the name the member record holds now; a removed member keeps their record and their name.
  createdBy: sql`COALESCE((SELECT ${member.name} FROM ${member}
    WHERE ${member.organizationId} = ${itemRow.organizationId} AND ${member.id} = ${itemRow.createdBy}),
    ${itemRow.createdBy})`.as("createdBy"),
  version: itemRow.version,
  revision: itemRow.revision
}

/**
 * True for the organization's rows whose SKU key is in `keys`, one bound JSON list.
 *
 * **Details**
 *
 * An item's instance is its organization's id and its SKU's key with a `/` between, so the keys are looked up in the
 * table's own primary key.
 *
 * @category predicates
 */
export const rowsUnderKeys = ({ org, keys }: { readonly org: string; readonly keys: string }): SQL =>
  sql`(${itemRow.organizationId} = ${org}
    AND ${itemRow.item} IN (SELECT ${org} || '/' || value FROM json_each(${keys})))`

/**
 * True for the row of the item a copy was put aside from, as that item is stored now.
 *
 * @category predicates
 */
export const isItemOfCopy = and(
  eq(itemRow.organizationId, itemRowCopy.organizationId),
  eq(itemRow.item, itemRowCopy.item)
)
