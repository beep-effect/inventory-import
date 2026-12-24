/**
 * A decision the server did not apply because a column it rests on was matched again after it was made. The one
 * thing not to break: a stored answer from before `kind` existed reads as an accept.
 *
 * **Details**
 *
 * decision: 2026-11-20-refuse-stale-sku-decisions
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { TakenBackKind } from "./TakenBackKind.value.ts"

/**
 * A decision made before a column it rests on was matched again: not applied
 *
 * **Details**
 *
 * A decision the server did not apply because a column it rests on was matched again after it was made. An accept or an undone fix rests on its field's column; a Replace,
 * a Keep-stored and a keep-one-of-two rest on the SKU's column, and a Replace or Keep-stored also on another field's
 * column when the re-match changed how the row compares with the stored item. `field` is the field whose column was
 * matched again. Stored answers from before `kind` existed decode as accepts.
 *
 * @see {@link StaleAccept.Encoded} for fields such as `rowId` and `field`
 * @see {@link TakenBackKind} for the decisions that can be taken back
 * @category models
 */
export class StaleAccept extends S.Opaque<StaleAccept, { readonly brand: unique symbol }>()(
  S.Struct({
    rowId: S.String.annotateKey({ description: "The row (`row-7`)" }),
    field: S.String.annotateKey({
      description: "The field whose column was matched again (`unitCost`); for an accept, the field accepted"
    }),
    kind: TakenBackKind.annotateKey({
      description: "What was taken back: an accept, a Replace or Keep-stored, a keep-one-of-two, or an undone fix"
    }).pipe(S.withDecodingDefaultKey(Effect.succeed("Accept" as const)))
  }).pipe(
    $I.annotate("StaleAccept", {
      description: "A decision made before a column it rests on was matched again: not applied"
    })
  )
) {
  static readonly equivalence = S.toEquivalence(this)
}
export declare namespace StaleAccept {
  /**
   * `StaleAccept` on the wire.
   *
   * @see {@link StaleAccept} for the schema that checks fields such as `rowId` and `field`
   * @category models
   */
  export interface Encoded {
    readonly rowId: string
    readonly field: string
    readonly kind?: TakenBackKind.Encoded
  }
}
