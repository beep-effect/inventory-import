/**
 * One item read from a file row before review.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { Field } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../../internal/identity.ts"
import { RowPart } from "./RowPart.value.ts"

/**
 * One item a row of the file holds: which of the row's items it is, with the file's own word for it, and its values
 * by field. A row that is one item has no part.
 */
export class RowItem extends S.Opaque<RowItem, { readonly brand: unique symbol }>()(
  S.Struct({
    part: S.Option(RowPart),
    file: S.Record(Field, S.String)
  }).pipe($I.annotate("RowItem", { description: "The review's RowItem record." }))
) {}
/** The RowItem record on the wire. */
export declare namespace RowItem {
  export interface Encoded {
    /** Which of the row's several items it is; none when the row is one item. */
    readonly part: O.Option<RowPart.Encoded>
    /** The item's values by field, read from the row. */
    readonly file: Readonly<Record<Field.Encoded, string>>
  }
}
