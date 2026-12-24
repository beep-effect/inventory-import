/**
 * The last undo a row took, which it keeps whatever is decided there afterwards, and the undo a row holds until it
 * takes one.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"

/**
 * The last undo a row took
 *
 * **Details**
 *
 * A row keeps its last undo whatever is decided there afterwards, so the same undo sent again (its answer was lost on
 * the way) is known and answered as the first time, not refused as an undo of a decision the row no longer holds.
 *
 * @see {@link Undone.Encoded} for fields such as `change` and `step`
 * @category models
 */
export class Undone extends S.Opaque<Undone, { readonly brand: unique symbol }>()(
  S.Struct({
    change: Change.pipe(S.annotateKey({ description: "The change the undo took back; 0 when the row took no undo" })),
    step: S.String.pipe(S.annotateKey({ description: "The step the undo was pressed in" })),
    by: S.String.pipe(S.annotateKey({ description: "The member who pressed it" }))
  }).pipe($I.annotate("RowUndone", { description: "The last undo a row took" }))
) {}
export declare namespace Undone {
  /**
   * The `Undone` shape as it is encoded.
   *
   * @see {@link Undone} for the schema that checks fields such as `change` and `step`
   * @category models
   */
  export interface Encoded {
    readonly change: number
    readonly step: string
    readonly by: string
  }
}

/**
 * No undo: what a row holds until one is taken. No press can match it: a step is never empty.
 *
 * @category constants
 */
export const noUndo: Undone = Undone.make({ change: 0, step: "", by: "" })
