/**
 * The parts of a table's view the assistant may change: its order, filters, columns and search.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Sort } from "./Sort.value.ts"
import { ViewFilter } from "./ViewFilter.value.ts"

/**
 * The sorting, filters, visibility and search of the table
 *
 * **Details**
 *
 * The parts of a table's state the assistant may change. A column missing from `visibility` is shown.
 *
 * @see {@link ViewState.Encoded} for fields such as `sorting` and `filters`
 * @category models
 */
export class ViewState extends S.Opaque<ViewState, { readonly brand: unique symbol }>()(
  S.Struct({
    sorting: S.Array(Sort),
    filters: S.Array(ViewFilter),
    visibility: S.Record(S.String, S.Boolean),
    search: S.String
  }).pipe($I.annotate("ViewState", { description: "The sorting, filters, visibility and search of the table" }))
) {
  static readonly sameVisibility = S.toEquivalence(this.fields.visibility)
  static readonly sameSorting = S.toEquivalence(this.fields.sorting)
  static readonly sameFilters = S.toEquivalence(this.fields.filters)
}
export declare namespace ViewState {
  /**
   * The encoded form accepted by the `ViewState` schema.
   *
   * @see {@link ViewState} for the schema that checks fields such as `sorting` and `filters`
   * @category models
   */
  export interface Encoded {
    readonly sorting: ReadonlyArray<Sort.Encoded>
    readonly filters: ReadonlyArray<ViewFilter.Encoded>
    readonly visibility: R.ReadonlyRecord<string, boolean>
    readonly search: string
  }
}
