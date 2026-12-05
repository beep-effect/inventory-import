/**
 * One step of the undo or redo history as the saved progress stores it. Its identity is the one it had in
 * `SavedProgress.schema.ts`, `@beep/inventory/review/SavedProgress/StoredStep`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { ReviewActionNotice } from "../../Draft/values/ReviewActionNotice.value.ts"
import { reviewActionNoticeField } from "../../Draft/values/ReviewActionNotice.value.ts"
import { ReviewDecisionFromFlags } from "../../Draft/values/ReviewDecisionFromFlags.value.ts"
import { RowKey } from "../../Draft/values/RowKey.value.ts"
import { undoLabelMax } from "../../Draft/values/UndoStep.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * One step of the undo or redo history
 *
 * **Details**
 *
 * One step of the undo or redo history as stored: the rows' decisions before it, and where focus returns.
 *
 * @category models
 */
export class StoredStep extends S.Opaque<StoredStep, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.String.check(S.isMinLength(1), S.isMaxLength(undoLabelMax)).pipe(
      S.annotateKey({ description: "What the step did, in the words its undo button says" })
    ),
    notice: reviewActionNoticeField,
    before: S.Array(S.Tuple([RowKey, S.OptionFromNullOr(ReviewDecisionFromFlags)])).pipe(
      S.annotateKey({ description: "The decisions the step's rows had before it; null for a row with none" })
    ),
    focus: S.OptionFromNullOr(RowKey).pipe(S.annotateKey({ description: "The row focus returns to; null for none" }))
  }).pipe($I.annotate("StoredStep", { description: "One step of the undo or redo history" }))
) {}
export declare namespace StoredStep {
  /**
   * `StoredStep` as it is stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly label: string
    readonly notice?: ReviewActionNotice.Encoded
    readonly before: ReadonlyArray<readonly [RowKey.Encoded, ReviewDecisionFromFlags.Encoded | null]>
    readonly focus: RowKey.Encoded | null
  }
}
