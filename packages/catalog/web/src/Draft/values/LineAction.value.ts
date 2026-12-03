/**
 * One press a row's line above the review offers.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as DraftState from "../../Draft.state.ts"

/** One press a row's line offers: which answer of it stands, and the words on the button. */
export class LineAction extends S.Opaque<LineAction, { readonly brand: unique symbol }>()(
  S.Struct({ keep: DraftState.Keep, label: S.String }).annotate({
    identifier: "LineAction",
    description: "The choice and button label for one decision line"
  })
) {}
export declare namespace LineAction {
  export interface Encoded {
    readonly keep: DraftState.Keep.Encoded
    readonly label: string
  }
}
