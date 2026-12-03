/**
 * The stored item a row was reviewed against for a replacement.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"

import { $I } from "../../internal/identity.ts"

/** The row, stored item and revision that a future batch must still find before it replaces the item. */
export class ConfirmReplacement extends S.Opaque<ConfirmReplacement, { readonly brand: unique symbol }>()(
  S.Struct({
    row: RowId,
    itemId: ItemId,
    revision: S.Int
  }).pipe($I.annotate("ConfirmReplacement", { description: "The row and the stored item revision it would replace" }))
) {}

/** A replacement in the staged plan's wire format. */
export declare namespace ConfirmReplacement {
  export interface Encoded {
    readonly row: RowId.Encoded
    readonly itemId: string
    readonly revision: number
  }
}
