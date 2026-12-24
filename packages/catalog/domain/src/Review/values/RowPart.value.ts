/**
 * The number and source label of one item in a file row that holds multiple items.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { maxPart } from "@inventory/catalog-contract/Staging/Staged.read"

import { $I } from "../../internal/identity.ts"

/**
 * The position and source label of an item within a multi-item row.
 *
 * **Details**
 *
 * `number` counts the row's items from 1 up to `maxPart`. `label` is the file's own word for the item.
 *
 * @see {@link RowPart.Encoded} for the `number` and `label` fields
 * @category models
 */
export class RowPart extends S.Opaque<RowPart, { readonly brand: unique symbol }>()(
  S.Struct({ number: S.Int.check(S.isBetween({ minimum: 1, maximum: maxPart })), label: S.String }).pipe(
    $I.annotate("RowPart", {
      description: "The position and source label of an item within a multi-item row."
    })
  )
) {}
export declare namespace RowPart {
  /**
   * The `RowPart` shape as it is encoded.
   *
   * @see {@link RowPart} for the schema that checks the `number` and `label` fields
   * @category models
   */
  export interface Encoded {
    readonly number: number
    readonly label: string
  }
}
