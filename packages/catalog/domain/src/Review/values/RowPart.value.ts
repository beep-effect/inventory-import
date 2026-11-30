/**
 * The number and source label of one item in a file row that holds multiple items.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { maxPart } from "@inventory/catalog-contract/Staging/Staged.read"

/** One item of a row that contains several items. */
export class RowPart extends S.Opaque<RowPart, { readonly brand: unique symbol }>()(
  S.Struct({ number: S.Int.check(S.isBetween({ minimum: 1, maximum: maxPart })), label: S.String }).annotate({
    identifier: "RowPart",
    description: "The position and source label of an item within a multi-item row."
  })
) {}
/** A row part on the wire. */
export declare namespace RowPart {
  export interface Encoded {
    readonly number: number
    readonly label: string
  }
}
