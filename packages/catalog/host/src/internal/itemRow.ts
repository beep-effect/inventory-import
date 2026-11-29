/**
 * An item row as SQLite stores it, and its reading into an item: shared by the two stores of this host.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as SqlClient from "effect/sql/SqlClient"

import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"

/**
 * An item as SQLite stores it, decoded by the services that read `item` (here and `Items`): the two switches are 0 or
 * 1, and tags, dimensions and vendors are JSON text, each checked against its Schema on the way out as on the way in.
 * Whether it is in use is two columns here, `isActive` and `discontinuedOn`; `storedItem` reads them as one `stocking`.
 */
export class ItemRow extends S.Opaque<ItemRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Struct.omit(StoredItem.fields, ["stocking"]),
    isActive: S.BooleanFromBit,
    discontinuedOn: S.OptionFromNullOr(S.String),
    lotTracked: S.BooleanFromBit,
    tags: S.String.pipe(S.Array, S.fromJsonString),
    dimensions: Dimensions.pipe(S.fromJsonString, S.OptionFromNullOr),
    vendors: Vendor.pipe(S.Array, S.fromJsonString)
  }).annotate({ description: "An item row as SQLite stores it" })
) {}

export declare namespace ItemRow {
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

/** The item a row holds: its two stocking columns read as one value (the table's CHECK refuses the impossible pair). */
export const storedItem = (row: ItemRow): StoredItem => {
  const { discontinuedOn, isActive, ...rest } = row
  // Decoded from the row: not checked again.
  return StoredItem.make({ ...rest, stocking: stockingOf({ isActive, discontinuedOn }) }, { disableChecks: true })
}

/** The columns of `item` that `ItemRow` reads, in one place for every query that answers items. */
export const itemColumns = (sql: SqlClient.SqlClient) =>
  sql`id, sku, name, description, category, uom, unitCost, quantityOnHand, reorderPoint, isActive, lotTracked, tags,
    firstReceivedOn, discontinuedOn, dimensions, vendors, createdAt, createdBy, revision`
