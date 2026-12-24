/**
 * One step of a review's history as the caller that keeps it supplies it, and the press of one.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ReviewActionNotice, reviewActionNoticeField } from "./ReviewActionNotice.value.ts"

/**
 * A step in the review's Undo or Redo history
 *
 * **Details**
 *
 * One recorded step that can be taken back or brought back.
 *
 * @see {@link HistoryStep.Encoded} for fields such as `step` and `change`
 * @category models
 */
export class HistoryStep extends S.Opaque<HistoryStep, { readonly brand: unique symbol }>()(
  S.Struct({
    step: S.NonEmptyString.annotateKey({ description: "The recorded step's identity" }),
    change: S.Natural.annotateKey({ description: "The change that recorded the original decision" }),
    label: S.String.annotateKey({ description: "What the step did, as recorded at the press" }),
    notice: reviewActionNoticeField,
    kind: S.Literals(["Row", "Group"]).annotateKey({ description: "Whether the decision was on one row or a group" }),
    rows: S.Array(S.String).annotateKey({ description: "The rows the recorded decision named" })
  }).pipe($I.annotate("HistoryStep", { description: "A step in the review's Undo or Redo history" }))
) {}

export declare namespace HistoryStep {
  /**
   * The encoded form accepted by the `HistoryStep` schema.
   *
   * @see {@link HistoryStep} for the schema that checks fields such as `step` and `change`
   * @category models
   */
  export interface Encoded {
    readonly step: string
    readonly change: number
    readonly label: string
    readonly notice?: ReviewActionNotice.Encoded
    readonly kind: "Row" | "Group"
    readonly rows: ReadonlyArray<string>
  }
}

/**
 * Decode the message carried over the history transport.
 *
 * @category converting
 */
export const decodeActionNotice = (input: unknown): O.Option<ReviewActionNotice> =>
  ReviewActionNotice.decodeUnknownOption(input)

/**
 * The history press the caller should send.
 *
 * @category models
 */
export interface HistoryPress {
  readonly direction: "Undo" | "Redo"
  readonly step: HistoryStep
}
