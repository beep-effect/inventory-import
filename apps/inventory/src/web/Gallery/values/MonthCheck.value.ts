/**
 * The month and stock count needed to recheck one monthly record.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../../internal/identity.ts"

/**
 * The complete monthly stock comparison requested by the review
 *
 * **Details**
 *
 * The monthly recheck's two cells; missing sparse input retains the gallery's existing empty-cell policy.
 *
 * @see {@link MonthCheck.Encoded} for the `month` and `onHand` fields
 * @category models
 */
export class MonthCheck extends S.Opaque<MonthCheck, { readonly brand: unique symbol }>()(
  S.Struct({
    month: S.String.pipe(
      S.annotateKey({ description: "Month supplied by the recheck, empty when absent" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    onHand: S.String.pipe(
      S.annotateKey({ description: "New stock cell, otherwise the row's stock cell, empty when both are absent" }),
      S.withConstructorDefault(Effect.succeed(""))
    )
  }).pipe($I.annotate("MonthCheck", { description: "The complete monthly stock comparison requested by the review" }))
) {}

export declare namespace MonthCheck {
  /**
   * The month and on-hand count supplied for a recheck.
   *
   * @see {@link MonthCheck} for the schema that checks the `month` and `onHand` fields
   * @category models
   */
  export interface Encoded {
    readonly month: string
    readonly onHand: string
  }
}
