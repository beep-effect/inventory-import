/**
 * `DraftStep`, as `ReviewRegion.schema.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import * as HashMap from "effect/HashMap"
import * as S from "effect/Schema"

import { $ReviewId } from "../../internal/identity.ts"
import type { ReviewActionNotice } from "./ReviewActionNotice.value.ts"
import { reviewActionNoticeField } from "./ReviewActionNotice.value.ts"
import { ReviewDecision } from "./ReviewDecision.value.ts"
import { RowKey } from "./RowKey.value.ts"
import { UndoStep } from "./UndoStep.value.ts"

const $I = $ReviewId.create("ReviewRegion")

/**
 * One step of the history as JSON-safe data (`toDraft`, `fromDraft`): what survives a refresh, so "Undo last step"
 * still takes back the step before it. `null` stands for "no decision" and "no row".
 */
export class DraftStep extends S.Opaque<DraftStep, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.String.pipe(S.annotateKey({ description: "What the step did, in the words its undo button says" })),
    notice: reviewActionNoticeField,
    before: S.Array(S.Tuple([RowKey, S.OptionFromNullOr(ReviewDecision)])).pipe(
      S.annotateKey({
        description: "The decisions these rows had before the step (for a redo step: before it was undone)."
      })
    ),
    focus: S.OptionFromNullOr(RowKey).pipe(
      S.annotateKey({ description: "The row focus returns to when the step is undone or redone." })
    )
  }).pipe($I.annoteSchema("DraftStep", { description: "One step of the history as JSON-safe data" }))
) {
  /** The JSON-safe form of a step in a live undo or redo stack. */
  static readonly fromUndo = (step: UndoStep): DraftStep =>
    DraftStep.make({
      label: step.label,
      notice: step.notice,
      before: HashMap.toEntries(step.before),
      focus: step.focus
    })

  /** The live step restored from a saved draft. */
  static readonly toUndo = (step: DraftStep): UndoStep => ({
    label: step.label,
    notice: step.notice,
    before: HashMap.fromIterable(step.before),
    focus: step.focus
  })
}
/** `DraftStep` as it is encoded. */
export declare namespace DraftStep {
  export interface Encoded {
    readonly label: string
    readonly notice?: ReviewActionNotice.Encoded
    readonly before: ReadonlyArray<readonly [RowKey.Encoded, ReviewDecision.Encoded | null]>
    readonly focus: RowKey.Encoded | null
  }
}
