/**
 * One filter of a table, as the assistant sets it and its undo patches keep it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { FilterOperator } from "@inventory/catalog-contract/Item/values/FilterOperator.value"
import { FilterVariant } from "@inventory/catalog-contract/Item/values/FilterVariant.value"

import { $I } from "../../internal/identity.ts"

/**
 * A table filter captured for the assistant and its undo patches
 *
 * **Details**
 *
 * A table filter, in the table's own shape.
 *
 * @see {@link ViewFilter.Encoded} for fields such as `id` and `value`
 * @category models
 */
export class ViewFilter extends S.Opaque<ViewFilter, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "The filtered column" }),
    value: S.Union([S.String, S.Array(S.String)]).pipe(
      S.annotateKey({ description: "The filter value or selected list of values" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    variant: FilterVariant.pipe(S.withConstructorDefault(Effect.succeed("text" as const))),
    operator: FilterOperator.annotateKey({ description: "The comparison applied by the table" }),
    filterId: S.String.annotateKey({ description: "The table filter instance identifier" })
  }).pipe($I.annotate("ViewFilter", { description: "A table filter captured for the assistant and its undo patches" }))
) {
  static readonly is = S.is(this)
}
export declare namespace ViewFilter {
  /**
   * The encoded form accepted by the `ViewFilter` schema.
   *
   * @see {@link ViewFilter} for the schema that checks fields such as `id` and `value`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly value: string | ReadonlyArray<string>
    readonly variant: FilterVariant.Encoded
    readonly operator: FilterOperator.Encoded
    readonly filterId: string
  }
}
