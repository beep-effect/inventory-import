/**
 * One decision of one row, the person's, that the server is not known to have.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { RowDecision as DecisionValue } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../../internal/identity.ts"

/**
 * One decision of the person's that the server is not known to hold
 *
 * **Details**
 *
 * One decision of one row, the person's, that the server is not known to have.
 *
 * @see {@link Side.Encoded} for fields such as `decision` and `madeOn`
 * @category models
 */
export class Side extends S.Opaque<Side, { readonly brand: unique symbol }>()(
  S.Struct({
    decision: S.Option(DecisionValue).annotateKey({ description: "The person's decision, or its take-back" }),
    madeOn: S.Int.annotateKey({ description: "The draft revision this decision was made on" }),
    dates: S.Record(S.String, S.Int).pipe(
      S.annotateKey({ description: "Parts made on other revisions" }),
      S.withConstructorDefault(Effect.succeed(R.empty<string, number>()))
    ),
    seen: DecisionValue.pipe(
      S.Option,
      S.Array,
      S.annotateKey({ description: "What the server may hold; older unknown sides allow no decision" }),
      S.withConstructorDefault(Effect.succeed([O.none()]))
    ),
    live: S.Boolean.pipe(
      S.annotateKey({ description: "Pressed on the picture now shown, without waiting" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    here: S.Boolean.annotateKey({ description: "Decided in this tab" }),
    overtaken: S.Boolean.annotateKey({ description: "Somebody decided the row since" }),
    refused: S.Option(S.String).annotateKey({ description: "The server's refusal sentence" })
  }).pipe($I.annotate("Side", { description: "One decision of the person's that the server is not known to hold" }))
) {
  /** Whether the server has left this side without a refusal. */
  static isGood(side: Side): boolean {
    return O.isNone(side.refused)
  }
}
export declare namespace Side {
  /**
   * The encoded form accepted by the `Side` schema.
   *
   * @see {@link Side} for the schema that checks fields such as `decision` and `madeOn`
   * @category models
   */
  export interface Encoded {
    readonly decision: O.Option<DecisionValue.Encoded>
    readonly madeOn: number
    readonly dates: R.ReadonlyRecord<string, number>
    readonly seen: ReadonlyArray<O.Option<DecisionValue.Encoded>>
    readonly live: boolean
    readonly here: boolean
    readonly overtaken: boolean
    readonly refused: O.Option<string>
  }
}

/**
 * The person's decisions, one a row.
 *
 * @category models
 */
export type Sides = R.ReadonlyRecord<string, Side>
