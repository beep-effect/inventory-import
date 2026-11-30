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

const fields = {
  ...Struct.omit(StoredItem.fields, ["stocking"]),
  lotTracked: S.BooleanFromBit,
  tags: S.String.pipe(S.Array, S.fromJsonString),
  dimensions: Dimensions.pipe(S.fromJsonString, S.OptionFromNullOr),
  vendors: Vendor.pipe(S.Array, S.fromJsonString)
}
class StoredColumns extends S.Opaque<StoredColumns, { readonly brand: unique symbol }>()(
  S.Struct({
    ...fields,
    isActive: S.BooleanFromBit,
    discontinuedOn: S.OptionFromNullOr(S.String)
  }).annotate({ description: "An item as stored by SQLite" })
) {}

class StockedRow extends S.Opaque<StockedRow, { readonly brand: unique symbol }>()(
  S.Struct({ ...Struct.map(fields, S.toType), stocking: Stocking }).annotate({
    description: "An item drawn from one of the allowed stocking states"
  })
) {}

type RowValues = Omit<StoredColumns, "brand">
const GeneratedRow = S.declare<RowValues>(S.is(StoredColumns), {
  description: "An item row generated from the stocking states the table allows",
  toCodecArbitrary: () =>
    S.link<RowValues>()(StockedRow, {
      decode: SchemaGetter.transform(({ stocking, ...row }: StockedRow) =>
        StoredColumns.make({
          ...row,
          isActive: Stocking.guards.active(stocking),
          discontinuedOn: Stocking.discontinuedOn(stocking)
        })
      ),
      encode: SchemaGetter.forbiddenEncoding
    })
})

/**
 * An item as SQLite stores it, decoded by both item readers. The compatibility reader accepts the stored columns
 * independently. Generation projects a valid Stocking case to the two columns the table checks together.
 */
export class ItemRow extends S.Opaque<ItemRow, { readonly brand: unique symbol }>()(
  StoredColumns.pipe(S.decodeTo(GeneratedRow)).annotate({ description: "An item row as SQLite stores it" })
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
