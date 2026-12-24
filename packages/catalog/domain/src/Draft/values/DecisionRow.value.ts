/**
 * One row's decision as it reads now, as `DraftRows` writes it, and whose act last shaped it. The one thing not to
 * break: `decision` is the contract's `RowDecision` as it is, so the stored decision is the one the screens read.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { RowKey } from "../../values/RowKey.id.ts"

/**
 * One row's decision as it reads now, and whose act last shaped it
 *
 * **Details**
 *
 * One row's decision as it reads now: its own decision, then each act on a group in force over it, without the parts a
 * match took back (`outOfForce`). `holds` and `by` name the act that last shaped it: the latest group in force laid
 * over the row, else the row's own decision.
 *
 * **Gotchas**
 *
 * `decision` carries no key annotation: annotating it rebuilds the contract's schema, which is a transformation.
 *
 * @see {@link DecisionRow.Encoded} for fields such as `row` and `decision`
 * @category models
 */
export class DecisionRow extends S.Opaque<DecisionRow, { readonly brand: unique symbol }>()(
  S.Struct({
    row: RowKey.pipe(S.annotateKey({ description: "The row" })),
    decision: RowDecision,
    holds: Change.pipe(S.annotateKey({ description: "The change of the act that last shaped it" })),
    by: S.String.pipe(S.annotateKey({ description: "The member who made that act" }))
  }).pipe(
    $I.annotate("DecisionRow", { description: "One row's decision as it reads now, and whose act last shaped it" })
  )
) {}
export declare namespace DecisionRow {
  /**
   * The `DecisionRow` shape as it is encoded.
   *
   * @see {@link DecisionRow} for the schema that checks fields such as `row` and `decision`
   * @category models
   */
  export interface Encoded {
    readonly row: string
    readonly decision: RowDecisionFlags.Encoded
    readonly holds: number
    readonly by: string
  }
}
