/**
 * How the item table stores stocking as a flag and a nullable date.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { IsoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
import { Stocking, discontinuedOn, isActive, stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"

import { $I } from "./identity.ts"

/**
 * The columns that store a stocking value.
 *
 * @category constants
 */
export const stockingColumns = {
  isActive: S.BooleanFromBit.pipe(
    $I.annotate("IsActive", { description: "Whether an item is active, as a stored bit." })
  ),
  discontinuedOn: S.OptionFromNullOr(IsoDate).pipe(
    $I.annotate("DiscontinuedOn", { description: "The stored date an item was discontinued, when available." })
  )
}

/**
 * The values both item writes give to the stocking columns.
 *
 * @category converting
 */
export const stockingToColumns = (stocking: Stocking) => ({
  isActive: isActive(stocking),
  discontinuedOn: discontinuedOn(stocking)
})

/**
 * The two stocking columns read as one stocking value, and written back as the two columns (the table's CHECK refuses
 * the impossible pair). The item edit's projection reads and writes the same pair inside its own transformation.
 */
class StockingColumnValues extends S.Opaque<StockingColumnValues, { readonly brand: unique symbol }>()(
  S.Struct(stockingColumns).pipe(
    $I.annotate("StockingColumnValues", { description: "The stocking flag and date as the item table stores them" })
  )
) {}

/**
 * The stocking flag and date read as one stocking value
 *
 * @see {@link StockingColumns.Encoded} for the `isActive` and `discontinuedOn` fields
 * @category models
 */
export const StockingColumns = StockingColumnValues.pipe(
  S.decodeTo(
    S.toType(Stocking),
    SchemaTransformation.transform({
      decode: stockingOf,
      encode: (stocking) => StockingColumnValues.make(stockingToColumns(stocking))
    })
  ),
  $I.annotate("StockingColumns", { description: "The stocking flag and date read as one stocking value" })
)

export type StockingColumns = typeof StockingColumns.Type

export declare namespace StockingColumns {
  /**
   * The database row's stocking fields before decoding.
   *
   * @see {@link StockingColumns} for the schema that checks the `isActive` and `discontinuedOn` fields
   * @category models
   */
  export interface Encoded {
    readonly isActive: 0 | 1
    readonly discontinuedOn: string | null
  }
}
