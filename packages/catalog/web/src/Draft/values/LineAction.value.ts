/**
 * One press a row's line above the review offers.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Keep } from "./Keep.value.ts"

/**
 * The choice and button label for one decision line
 *
 * **Details**
 *
 * One press a row's line offers: which answer of it stands, and the words on the button.
 *
 * @see {@link LineAction.Encoded} for the `keep` and `label` fields
 * @category models
 */
export class LineAction extends S.Opaque<LineAction, { readonly brand: unique symbol }>()(
  S.Struct({ keep: Keep, label: S.String }).pipe(
    $I.annotate("LineAction", {
      description: "The choice and button label for one decision line"
    })
  )
) {}
export declare namespace LineAction {
  /**
   * The encoded form accepted by the `LineAction` schema, with `keep`, `label`.
   *
   * @see {@link LineAction} for the schema that checks the `keep` and `label` fields
   * @category models
   */
  export interface Encoded {
    readonly keep: Keep.Encoded
    readonly label: string
  }
}
