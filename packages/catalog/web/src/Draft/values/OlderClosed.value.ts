/**
 * A closed tab's decision on a row's line, as an older page of the app kept it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { StoredDecision } from "./StoredDecision.value.ts"
import { StoredSeveral } from "./StoredSeveral.value.ts"

/**
 * A closed tab's decision on a row's line, as an older page kept it
 *
 * @category models
 */
export class OlderClosed extends S.Opaque<OlderClosed, { readonly brand: unique symbol }>()(
  S.Struct({
    decision: StoredDecision,
    madeOn: S.Int,
    seen: S.OptionFromNullOr(StoredSeveral),
    refused: S.OptionFromNullOr(S.String)
  }).pipe(
    $I.annotate("OlderClosed", { description: "A closed tab's decision on a row's line, as an older page kept it" })
  )
) {}
export declare namespace OlderClosed {
  /**
   * The encoded form accepted by the `OlderClosed` schema.
   *
   * @category models
   */
  export interface Encoded {
    readonly decision: StoredDecision.Encoded
    readonly madeOn: number
    readonly seen: StoredSeveral.Encoded | null
    readonly refused: string | null
  }
}
