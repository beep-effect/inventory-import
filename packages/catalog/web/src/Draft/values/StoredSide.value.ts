/**
 * One decision of one row, as this browser keeps it.
 *
 * @packageDocumentation
 */

import * as R from "effect/Record"
import * as S from "effect/Schema"

import { emptyWhenLeftOut } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { StoredDecision } from "./StoredDecision.value.ts"
import { StoredSeveral } from "./StoredSeveral.value.ts"

/**
 * One decision of a row of the person's the server has not taken, as this browser keeps it
 *
 * **Details**
 *
 * One decision of one row, as this browser keeps it.
 *
 * @see {@link StoredSide.Encoded} for fields such as `decision` and `madeOn`
 * @category models
 */
export class StoredSide extends S.Opaque<StoredSide, { readonly brand: unique symbol }>()(
  S.Struct({
    decision: StoredDecision,
    madeOn: S.Int,
    dates: emptyWhenLeftOut(S.Record(S.String, S.Int), { empty: {}, isEmpty: R.isEmptyReadonlyRecord }),
    seen: StoredSeveral,
    here: S.Boolean,
    overtaken: S.Boolean,
    refused: S.OptionFromNullOr(S.String)
  }).pipe(
    $I.annotate("StoredSide", {
      description: "One decision of a row of the person's the server has not taken, as this browser keeps it"
    })
  )
) {}
export declare namespace StoredSide {
  /**
   * The encoded form accepted by the `StoredSide` schema.
   *
   * @see {@link StoredSide} for the schema that checks fields such as `decision` and `madeOn`
   * @category models
   */
  export interface Encoded {
    readonly decision: StoredDecision.Encoded
    readonly madeOn: number
    readonly dates?: R.ReadonlyRecord<string, number>
    readonly seen: StoredSeveral.Encoded
    readonly here: boolean
    readonly overtaken: boolean
    readonly refused: string | null
  }
}
