/**
 * One row on hold, as an older page of the app kept it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { OlderClosed } from "./OlderClosed.value.ts"
import { OlderHold } from "./OlderHold.value.ts"
import { StoredDecision } from "./StoredDecision.value.ts"

/**
 * One of the person's rows on hold, as an older page kept it
 *
 * **Details**
 *
 * One row on hold, as an older page kept it.
 *
 * @category models
 */
export class OlderHeld extends S.Opaque<OlderHeld, { readonly brand: unique symbol }>()(
  S.Struct({
    mine: StoredDecision,
    madeOn: S.Int,
    why: OlderHold,
    closed: OlderClosed.pipe(S.Array, S.OptionFromOptionalKey)
  }).pipe($I.annotate("OlderHeld", { description: "One of the person's rows on hold, as an older page kept it" }))
) {}
export declare namespace OlderHeld {
  /**
   * The encoded form accepted by the `OlderHeld` schema.
   *
   * @category models
   */
  export interface Encoded {
    readonly mine: StoredDecision.Encoded
    readonly madeOn: number
    readonly why: OlderHold.Encoded
    readonly closed?: ReadonlyArray<OlderClosed.Encoded>
  }
}
