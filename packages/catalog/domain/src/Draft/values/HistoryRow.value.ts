/**
 * One act on one row as the import counted it, a line of the history `DraftRows` writes. The one thing not to break:
 * an undo names the decision it put back under its maker (`by`) and the person who pressed it as `actor`, never one for
 * the other.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Change, HeldChange } from "../../values/Change.value.ts"
import { Flags } from "../../values/Flags.value.ts"
import { Label } from "../../values/Label.value.ts"
import { RowKey } from "../../values/RowKey.id.ts"
import { Step } from "../../values/Step.value.ts"

/**
 * One act on one row, as the import counted it
 *
 * **Details**
 *
 * One act on one row, as the import counted it: its change and step, the row, what the act was called, the decision
 * the row holds after it with whose it is and its flags, who acted, and the matching. An undo names the decision it
 * put back under its maker (`by`), and the person who pressed it as `actor`.
 *
 * @see {@link HistoryRow.Encoded} for fields such as `change` and `step`
 * @category models
 */
export class HistoryRow extends S.Opaque<HistoryRow, { readonly brand: unique symbol }>()(
  S.Struct({
    change: Change.pipe(S.annotateKey({ description: "The change of the act" })),
    step: Step.pipe(S.annotateKey({ description: "The step it was pressed in" })),
    row: RowKey.pipe(S.annotateKey({ description: "The row acted on" })),
    label: Label.pipe(S.annotateKey({ description: "What the act was called on screen" })),
    holds: HeldChange.pipe(
      S.annotateKey({ description: "The change of the decision the row holds after it, or none; 0 on the wire" })
    ),
    by: S.String.pipe(S.annotateKey({ description: "The member who made that decision" })),
    actor: S.String.pipe(S.annotateKey({ description: "The member who pressed the act" })),
    flags: Flags.pipe(S.annotateKey({ description: "That decision, as its flags' text" })),
    madeOn: S.Int.pipe(S.annotateKey({ description: "The import's matching that decision was made on" }))
  }).pipe($I.annotate("HistoryRow", { description: "One act on one row, as the import counted it" }))
) {}
export declare namespace HistoryRow {
  /**
   * The `HistoryRow` shape as it is encoded.
   *
   * @see {@link HistoryRow} for the schema that checks fields such as `change` and `step`
   * @category models
   */
  export interface Encoded {
    readonly change: number
    readonly step: string
    readonly row: string
    readonly label: string
    readonly holds: number
    readonly by: string
    readonly actor: string
    readonly flags: string
    readonly madeOn: number
  }
}
