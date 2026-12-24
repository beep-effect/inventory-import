/**
 * The history a command brings to undo the row's current decision.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Below } from "../../values/Below.value.ts"
import { Level } from "../../values/Level.value.ts"
import { RowKey } from "../../values/RowKey.id.ts"

/**
 * The history to bring to an undo of a row's decision
 *
 * **Details**
 *
 * The level that goes under the restored decision and the history sealed below it.
 *
 * @see {@link UndoLevel.Encoded} for fields such as `row` and `next`
 * @category models
 */
export class UndoLevel extends S.Opaque<UndoLevel, { readonly brand: unique symbol }>()(
  S.Struct({
    row: RowKey.annotateKey({ description: "The row the step decided" }),
    next: Level,
    below: Below.annotateKey({ description: "The history sealed below the level the undo brings" })
  }).pipe($I.annotate("UndoLevel", { description: "The history to bring to an undo of a row's decision" }))
) {}

export declare namespace UndoLevel {
  /**
   * The `UndoLevel` shape as it is encoded.
   *
   * @see {@link UndoLevel} for the schema that checks fields such as `row` and `next`
   * @category models
   */
  export interface Encoded {
    readonly row: string
    readonly next: Level.Encoded
    readonly below: string
  }
}
