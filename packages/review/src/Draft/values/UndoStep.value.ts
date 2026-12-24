/**
 * `UndoStep`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as HashMap from "effect/HashMap"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import type { ReviewActionNotice } from "./ReviewActionNotice.value.ts"
import { reviewActionNoticeField } from "./ReviewActionNotice.value.ts"
import { ReviewDecision } from "./ReviewDecision.value.ts"
import { RowKey } from "./RowKey.value.ts"

/**
 * How many undo steps the review keeps, live and saved: the newest 200. Row decisions are kept apart from history, so
 * nothing decided is lost past it, only the undo of older steps.
 *
 * @category constants
 */
export const undoStepsKept = 200

/**
 * The most characters a step's label has, live and saved: a label that names a value shortens it (`labelValue`).
 *
 * @category constants
 */
export const undoLabelMax = 200

/**
 * One step of the undo or redo history, as the region holds it
 *
 * **Details**
 *
 * One thing the person did, as undo holds it: the decisions its rows had before, and where focus returns.
 *
 * @see {@link UndoStep.Encoded} for fields such as `label` and `notice`
 * @category models
 */
export const UndoStep = S.Struct({
  label: S.String.pipe(S.annotateKey({ description: "What the step did, in the words its undo button says" })),
  notice: reviewActionNoticeField,
  before: S.HashMap(RowKey, S.Option(ReviewDecision)).pipe(
    S.annotateKey({ description: "The decisions these rows had before the step; none for a row that had none." })
  ),
  focus: S.Option(RowKey).pipe(S.annotateKey({ description: "The row to return focus to when the step is undone." }))
}).pipe($I.annotate("UndoStep", { description: "One step of the undo or redo history, as the region holds it" }))

export type UndoStep = typeof UndoStep.Type
export declare namespace UndoStep {
  /**
   * `UndoStep` as it is encoded.
   *
   * @see {@link UndoStep} for the schema that checks fields such as `label` and `notice`
   * @category models
   */
  export interface Encoded {
    readonly label: string
    readonly notice?: ReviewActionNotice.Encoded
    readonly before: HashMap.HashMap<RowKey.Encoded, O.Option<ReviewDecision.Encoded>>
    readonly focus: O.Option<RowKey.Encoded>
  }
}
