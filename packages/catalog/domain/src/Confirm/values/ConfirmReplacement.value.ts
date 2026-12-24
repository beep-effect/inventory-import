/**
 * The stored item a row was reviewed against for a replacement.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"

import { $I } from "../../internal/identity.ts"

/**
 * The row and the stored item revision it would replace
 *
 * **Details**
 *
 * The row, stored item and revision that a future batch must still find before it replaces the item.
 *
 * @see {@link ConfirmReplacement.Encoded} for fields such as `row` and `itemId`
 * @category models
 */
export class ConfirmReplacement extends S.Opaque<ConfirmReplacement, { readonly brand: unique symbol }>()(
  S.Struct({
    row: RowId,
    itemId: ItemId,
    revision: S.Int
  }).pipe($I.annotate("ConfirmReplacement", { description: "The row and the stored item revision it would replace" }))
) {}

export declare namespace ConfirmReplacement {
  /**
   * The `ConfirmReplacement` shape as it is encoded.
   *
   * @see {@link ConfirmReplacement} for the schema that checks fields such as `row` and `itemId`
   * @category models
   */
  export interface Encoded {
    readonly row: RowId.Encoded
    readonly itemId: string
    readonly revision: number
  }
}
