/**
 * A row of a save that waited and was decided otherwise since: not written, with what is stored of it. The one
 * thing not to break: such a row is never written over unasked.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { nullAsNone } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { RowDecision } from "./RowDecision.value.ts"

/**
 * A row that waited and was decided otherwise since: not written, with what is stored of it
 *
 * **Details**
 *
 * A row of a save that was not written: it waited, and what is stored of it is none of the decisions named in `over`.
 *
 * @category models
 */
export class DecidedSince extends S.Opaque<DecidedSince, { readonly brand: unique symbol }>()(
  S.Struct({
    rowId: S.String.annotateKey({ description: "The row (`row-7`)" }),
    theirs: RowDecision.pipe(nullAsNone({ description: "The decision stored of it now; null for none" }))
  }).pipe(
    $I.annotate("DecidedSince", {
      description: "A row that waited and was decided otherwise since: not written, with what is stored of it"
    })
  )
) {}
export declare namespace DecidedSince {
  /**
   * `DecidedSince` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly rowId: string
    readonly theirs: RowDecision.Encoded | null
  }
}
