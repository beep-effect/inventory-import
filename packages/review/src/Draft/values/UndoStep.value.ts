/**
 * `UndoStep`, as `ReviewRegion.schema.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"
import { ReviewDecision } from "./ReviewDecision.value.ts"
import { RowKey } from "./RowKey.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/** One thing the person did, as undo holds it: the decisions its rows had before, and where focus returns. */
export const UndoStep = S.Struct({
  label: S.String.pipe(S.annotateKey({ description: "What the step did, in the words its undo button says" })),
  before: S.HashMap(RowKey, S.Option(ReviewDecision)).pipe(
    S.annotateKey({ description: "The decisions these rows had before the step; none for a row that had none." })
  ),
  focus: S.Option(RowKey).pipe(S.annotateKey({ description: "The row to return focus to when the step is undone." }))
}).pipe($I.annoteSchema("UndoStep", { description: "One step of the undo or redo history, as the region holds it" }))

/** The decoded value of `UndoStep`. */
export type UndoStep = typeof UndoStep.Type
/** `UndoStep` as it is encoded. */
export declare namespace UndoStep {
  export interface Encoded {
    readonly label: string
    readonly before: HashMap.HashMap<RowKey.Encoded, O.Option<ReviewDecision.Encoded>>
    readonly focus: O.Option<RowKey.Encoded>
  }
}
