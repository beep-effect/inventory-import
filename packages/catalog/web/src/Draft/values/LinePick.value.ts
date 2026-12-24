/**
 * One pick on one row's line.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Keep } from "./Keep.value.ts"

/**
 * One choice for one row’s decision line
 *
 * **Details**
 *
 * One pick on one row's line.
 *
 * @see {@link LinePick.Encoded} for the `rowId` and `keep` fields
 * @category models
 */
export class LinePick extends S.Opaque<LinePick, { readonly brand: unique symbol }>()(
  S.Struct({ rowId: S.String, keep: Keep }).pipe(
    $I.annotate("LinePick", { description: "One choice for one row’s decision line" })
  )
) {}
export declare namespace LinePick {
  /**
   * The encoded form accepted by the `LinePick` schema, with `rowId`, `keep`.
   *
   * @see {@link LinePick} for the schema that checks the `rowId` and `keep` fields
   * @category models
   */
  export interface Encoded {
    readonly rowId: string
    readonly keep: Keep.Encoded
  }
}
