/**
 * One row's outcome in a confirm, as `ImportBatches` writes it once the confirm's items are written: what the row came
 * to and why. The one thing not to break: every row of the file gets one, so the outcomes add up to the file's rows.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"

/**
 * Which item of the file a confirm's row is: the file's row, which of that row's items, and its SKU as the review read
 * it. A row's outcome and a value a confirm changed both carry these fields.
 *
 * @category models
 */
export const fileItem = () => ({
  rowNumber: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description: "The row of the file" })),
  part: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
    S.annotateKey({ description: "Which of its row's items it is: 0 when the row is one item" })
  ),
  sku: S.String.pipe(S.annotateKey({ description: "The row's SKU as the review read it" }))
})

/**
 * What became of one item of the file, counted from what is stored
 *
 * **Details**
 *
 * What became of one item of the file, as stored: today's `importOutcome` row.
 *
 * @see {@link BatchOutcome.Encoded} for fields such as `importId` and `rowNumber`
 * @category models
 */
export class BatchOutcome extends S.Opaque<BatchOutcome, { readonly brand: unique symbol }>()(
  S.Struct({
    importId: ImportKey.pipe(S.annotateKey({ description: "The import the row is of" })),
    ...fileItem(),
    name: S.String.pipe(S.annotateKey({ description: "The row's name as the review read it" })),
    outcome: OutcomeKind.pipe(S.annotateKey({ description: "What became of the row" })),
    reason: S.Union([S.String, OutcomeReason]).pipe(
      S.annotateKey({ description: "Why it was not created or replaced; empty when it was" })
    ),
    decidedBy: DecidedBy.pipe(S.annotateKey({ description: "Who left it out; nobody for every other row" }))
  }).pipe(
    $I.annotate("BatchOutcome", { description: "What became of one item of the file, counted from what is stored" })
  )
) {}
export declare namespace BatchOutcome {
  /**
   * The `BatchOutcome` shape as it is encoded.
   *
   * @see {@link BatchOutcome} for the schema that checks fields such as `importId` and `rowNumber`
   * @category models
   */
  export interface Encoded {
    readonly importId: string
    readonly rowNumber: number
    readonly part: number
    readonly sku: string
    readonly name: string
    readonly outcome: OutcomeKind.Encoded
    readonly reason: string | OutcomeReason.Encoded
    readonly decidedBy: DecidedBy.Encoded
  }
}
