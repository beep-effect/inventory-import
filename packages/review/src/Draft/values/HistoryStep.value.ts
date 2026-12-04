/**
 * One step of a review's history as the caller that keeps it supplies it, and the press of one.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/** One recorded step that can be taken back or brought back. */
export class HistoryStep extends S.Opaque<HistoryStep, { readonly brand: unique symbol }>()(
  S.Struct({
    step: S.NonEmptyString.annotateKey({ description: "The recorded step's identity" }),
    change: S.Natural.annotateKey({ description: "The change that recorded the original decision" }),
    label: S.String.annotateKey({ description: "What the step did, as recorded at the press" }),
    kind: S.Literals(["Row", "Group"]).annotateKey({ description: "Whether the decision was on one row or a group" }),
    rows: S.Array(S.String).annotateKey({ description: "The rows the recorded decision named" })
  }).pipe($I.annotate("HistoryStep", { description: "A step in the review's Undo or Redo history" }))
) {}

export declare namespace HistoryStep {
  export interface Encoded {
    readonly step: string
    readonly change: number
    readonly label: string
    readonly kind: "Row" | "Group"
    readonly rows: ReadonlyArray<string>
  }
}

/** The history press the caller should send. */
export interface HistoryPress {
  readonly direction: "Undo" | "Redo"
  readonly step: HistoryStep
}
