/**
 * How the item table stores stocking as a flag and a nullable date.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { Stocking, discontinuedOn, isActive, stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"

/** The columns that store a stocking value. */
export const stockingColumns = {
  isActive: S.BooleanFromBit,
  discontinuedOn: S.OptionFromNullOr(S.String)
}

/** The values both item writes give to the stocking columns. */
export const stockingToColumns = (stocking: Stocking) => ({
  isActive: isActive(stocking),
  discontinuedOn: discontinuedOn(stocking)
})

/**
 * The two stocking columns read as one stocking value, and written back as the two columns (the table's CHECK refuses
 * the impossible pair). The item edit's projection reads and writes the same pair inside its own transformation.
 */
class StockingColumnValues extends S.Opaque<StockingColumnValues, { readonly brand: unique symbol }>()(
  S.Struct(stockingColumns).annotate({ description: "The stocking flag and date as the item table stores them" })
) {}

export const StockingColumns = StockingColumnValues.pipe(
  S.decodeTo(
    S.toType(Stocking),
    SchemaTransformation.transform({
      decode: stockingOf,
      encode: (stocking) => StockingColumnValues.make(stockingToColumns(stocking))
    })
  ),
  S.annotate({ identifier: "StockingColumns", description: "The stocking flag and date read as one stocking value" })
)

/** The decoded value of `StockingColumns`. */
export type StockingColumns = typeof StockingColumns.Type

/** `StockingColumns` as the table stores it. */
export declare namespace StockingColumns {
  export interface Encoded {
    readonly isActive: 0 | 1
    readonly discontinuedOn: string | null
  }
}
