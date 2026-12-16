/**
 * The request retained when the reader moves between the supplier pages.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../../internal/identity.ts"

/**
 * The purchase request selected in the exercise
 *
 * **Details**
 *
 * Opening a page without a recognized request starts with the almond flour order.
 *
 * @see {@link QualificationSelection.Encoded} for the request number supplied by a page link.
 * @category models
 */
export class QualificationSelection extends S.Opaque<QualificationSelection, { readonly brand: unique symbol }>()(
  S.Struct({
    selected: S.String.pipe(S.check(S.isPattern(/^RQ-104[2-5]$/u)), S.withConstructorDefault(Effect.succeed("RQ-1042")))
  }).pipe($I.annotate("QualificationSelection", { description: "The purchase request selected in the exercise" }))
) {}

export declare namespace QualificationSelection {
  /**
   * The selected fictional request number.
   *
   * @see {@link QualificationSelection} for the schema that accepts RQ-1042 through RQ-1045.
   * @category models
   */
  export interface Encoded {
    readonly selected: string
  }
}
