/**
 * One item read from a file row before review.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { Field } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../../internal/identity.ts"
import { RowPart } from "./RowPart.value.ts"

/**
 * One item held by a row of the file.
 *
 * **Details**
 *
 * One item a row of the file holds: which of the row's items it is, with the file's own word for it, and its values
 * by field. A row that is one item has no part.
 *
 * @see {@link RowItem.Encoded} for the `part` and `file` fields
 * @category models
 */
export class RowItem extends S.Opaque<RowItem, { readonly brand: unique symbol }>()(
  S.Struct({
    part: S.Option(RowPart),
    file: S.Record(Field, S.String)
  }).pipe($I.annotate("RowItem", { description: "One item held by a row of the file." }))
) {}
export declare namespace RowItem {
  /**
   * The `RowItem` shape as it is encoded.
   *
   * @see {@link RowItem} for the schema that checks the `part` and `file` fields
   * @category models
   */
  export interface Encoded {
    /** Which of the row's several items it is; none when the row is one item. */
    readonly part: O.Option<RowPart.Encoded>
    /** The item's values by field, read from the row. */
    readonly file: R.ReadonlyRecord<Field.Encoded, string>
  }
}
