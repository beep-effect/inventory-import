/**
 * A review's history as supplied by the caller that keeps it: the Undo and Redo offers, and how the caller binds them.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import type * as Atom from "effect/reactivity/Atom"

import { $I } from "../../internal/identity.ts"
import type { HistoryPress } from "./HistoryStep.value.ts"
import { HistoryStep } from "./HistoryStep.value.ts"

/**
 * The review's Undo and Redo offers
 *
 * **Details**
 *
 * Undo and Redo offers, each in newest-first order.
 *
 * @see {@link ReviewHistory.Encoded} for the `undo` and `redo` fields
 * @category models
 */
export class ReviewHistory extends S.Opaque<ReviewHistory, { readonly brand: unique symbol }>()(
  S.Struct({
    undo: S.Array(HistoryStep).annotateKey({ description: "Steps that can be taken back" }),
    redo: S.Array(HistoryStep).annotateKey({ description: "Steps that can be brought back" })
  }).pipe($I.annotate("ReviewHistory", { description: "The review's Undo and Redo offers" }))
) {}

export declare namespace ReviewHistory {
  /**
   * The encoded form accepted by the `ReviewHistory` schema, with `undo`, `redo`.
   *
   * @see {@link ReviewHistory} for the schema that checks the `undo` and `redo` fields
   * @category models
   */
  export interface Encoded {
    readonly undo: ReadonlyArray<HistoryStep.Encoded>
    readonly redo: ReadonlyArray<HistoryStep.Encoded>
  }
}

/**
 * A caller supplies the history it keeps and handles presses against it.
 *
 * @category models
 */
export interface HistoryBinding {
  readonly stacks: Atom.Atom<ReviewHistory>
  readonly onPress: Atom.Writable<unknown, HistoryPress>
}
