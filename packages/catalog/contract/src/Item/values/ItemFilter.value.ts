/**
 * One filter of the Items table as the data table kit holds it. The one thing not to break: a column is named only by
 * an id from `ItemFilterColumn`, and a filter whose operator does not suit its column is ignored, never an error.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { FilterOperator } from "./FilterOperator.value.ts"
import { FilterVariant } from "./FilterVariant.value.ts"
import { ItemFilterColumn } from "./ItemFilterColumn.value.ts"

/**
 * The longest text one filter compares with, in characters. The server refuses more.
 *
 * @category constants
 */
export const maxFilterText = 200

const FilterText = S.String.check(S.isMaxLength(maxFilterText))

/**
 * One filter as the data table kit holds it
 *
 * **Details**
 *
 * One filter as the data table kit holds it. `value` is one text, or a list for "any of these" and for a range
 * (two entries, either of which may be empty for an open end). A filter whose operator does not suit its column is
 * ignored, never an error: the table can hold a half-typed filter.
 *
 * {@link ItemFilterColumn} selects the field. {@link FilterOperator} selects the comparison.
 *
 * @see {@link ItemFilter.Encoded} for fields such as `id` and `value`
 * @category models
 */
export class ItemFilter extends S.Opaque<ItemFilter, { readonly brand: unique symbol }>()(
  S.Struct({
    id: ItemFilterColumn,
    value: S.Union([FilterText, S.Array(FilterText).check(S.isMaxLength(50))]).annotateKey({
      description: "One text, or a list: any of these, or the two ends of a range (either may be empty for an open end)"
    }),
    variant: FilterVariant,
    operator: FilterOperator,
    filterId: S.optional(S.String.check(S.isMaxLength(64))).annotateKey({
      description: "The table's own name for this filter. The server does not read it"
    })
  }).pipe($I.annotate("ItemFilter", { description: "One filter as the data table kit holds it" }))
) {}
export declare namespace ItemFilter {
  /**
   * `ItemFilter` on the wire.
   *
   * @see {@link ItemFilter} for the schema that checks fields such as `id` and `value`
   * @category models
   */
  export interface Encoded {
    readonly id: ItemFilterColumn.Encoded
    readonly value: string | ReadonlyArray<string>
    readonly variant: FilterVariant.Encoded
    readonly operator: FilterOperator.Encoded
    readonly filterId?: string | undefined
  }
}
