/**
 * One column of a table's order, as the assistant's undo patches keep it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * One column in the table sort order
 *
 * **Details**
 *
 * One sort as captured by an undo patch.
 *
 * @see {@link Sort.Encoded} for the `id` and `desc` fields
 * @category models
 */
export class Sort extends S.Opaque<Sort, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String, desc: S.Boolean }).pipe(
    $I.annotate("Sort", { description: "One column in the table sort order" })
  )
) {}
export declare namespace Sort {
  /**
   * The encoded form accepted by the `Sort` schema, with `id`, `desc`.
   *
   * @see {@link Sort} for the schema that checks the `id` and `desc` fields
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly desc: boolean
  }
}
