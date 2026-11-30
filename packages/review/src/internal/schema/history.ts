/**
 * A review's history as supplied by the caller that keeps it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import type * as Atom from "effect/reactivity/Atom"

/** One recorded step that can be taken back or brought back. */
export class HistoryStep extends S.Opaque<HistoryStep, { readonly brand: unique symbol }>()(
  S.Struct({
    step: S.NonEmptyString.annotateKey({ description: "The recorded step's identity" }),
    change: S.Natural.annotateKey({ description: "The change that recorded the original decision" }),
    label: S.String.annotateKey({ description: "What the step did, as recorded at the press" }),
    kind: S.Literals(["row", "group"]).annotateKey({ description: "Whether the decision was on one row or a group" }),
    rows: S.Array(S.String).annotateKey({ description: "The rows the recorded decision named" })
  }).annotate({ description: "A step in the review's Undo or Redo history" })
) {}

export declare namespace HistoryStep {
  export interface Encoded {
    readonly step: string
    readonly change: number
    readonly label: string
    readonly kind: "row" | "group"
    readonly rows: ReadonlyArray<string>
  }
}

/** Undo and Redo offers, each in newest-first order. */
export class ReviewHistory extends S.Opaque<ReviewHistory, { readonly brand: unique symbol }>()(
  S.Struct({
    undo: S.Array(HistoryStep).annotateKey({ description: "Steps that can be taken back" }),
    redo: S.Array(HistoryStep).annotateKey({ description: "Steps that can be brought back" })
  }).annotate({ description: "The review's Undo and Redo offers" })
) {}

export declare namespace ReviewHistory {
  export interface Encoded {
    readonly undo: ReadonlyArray<HistoryStep.Encoded>
    readonly redo: ReadonlyArray<HistoryStep.Encoded>
  }
}

/** The history press the caller should send. */
export interface HistoryPress {
  readonly direction: "undo" | "redo"
  readonly step: HistoryStep
}

/** A caller supplies the history it keeps and handles presses against it. */
export interface HistoryBinding {
  readonly stacks: Atom.Atom<ReviewHistory>
  readonly onPress: Atom.Writable<unknown, HistoryPress>
}
