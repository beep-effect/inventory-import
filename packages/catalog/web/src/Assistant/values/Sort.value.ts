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
 * @category models
 */
export class Sort extends S.Opaque<Sort, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String, desc: S.Boolean }).pipe(
    $I.annotate("Sort", { description: "One column in the table sort order" })
  )
) {}
export declare namespace Sort {
  export interface Encoded {
    readonly id: string
    readonly desc: boolean
  }
}
