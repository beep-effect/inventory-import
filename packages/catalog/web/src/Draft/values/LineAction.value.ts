/**
 * One press a row's line above the review offers.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Keep } from "./Keep.value.ts"

/** One press a row's line offers: which answer of it stands, and the words on the button. */
export class LineAction extends S.Opaque<LineAction, { readonly brand: unique symbol }>()(
  S.Struct({ keep: Keep, label: S.String }).pipe(
    $I.annotate("LineAction", {
      description: "The choice and button label for one decision line"
    })
  )
) {}
export declare namespace LineAction {
  export interface Encoded {
    readonly keep: Keep.Encoded
    readonly label: string
  }
}
