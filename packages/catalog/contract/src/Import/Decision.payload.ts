/**
 * The id of one item of a file, and what a save and a confirm send: the decisions made since the last save, the
 * revision of the draft they were made on, and for a save that waited what it may be written over.
 *
 * **Details**
 *
 * decision: 2026-11-20-hold-a-waiting-row-decided-elsewhere
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { emptyWhenLeftOut } from "@beep/schema/Wire"

import { $I } from "../internal/identity.ts"
import { ConfirmId } from "../values/ConfirmId.id.ts"
import { RowId } from "../values/RowId.id.ts"
import { SeenChange, ShownDigest } from "./Press.payload.ts"
import { DecisionDelta, clearsNoRowItSets } from "./values/DecisionDelta.value.ts"
import { RowDecision, noEdits } from "./values/RowDecision.value.ts"
import { RowKey } from "./values/RowKey.value.ts"
import type { SavedDecisions } from "./values/SavedDecisions.value.ts"

/**
 * The id the review screen, the saved decisions and the commit use for one item of the file: its row's number,
 * and its part when the row holds several items. A row that is one item (no part, or part 0) is "row-56", as it
 * always was; the second item of row 8 is "row-8.2", well inside the 40 characters a decision's key may have.
 *
 * **Example** (Identifying whole rows and split row parts)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
 *
 * rowId({ rowNumber: 56, part: O.none() }) // => "row-56"
 * rowId({ rowNumber: 8, part: O.some(2) }) // => "row-8.2"
 * ```
 *
 * @category constructors
 */
export const rowId = (input: { readonly rowNumber: number; readonly part: O.Option<number> }): RowId =>
  RowId.make(
    O.match(
      O.filter(input.part, (part) => part > 0),
      {
        onNone: () => `row-${input.rowNumber}`,
        onSome: (part) => `row-${input.rowNumber}.${part}`
      }
    )
  )

/** A draft's revision: 0 for a draft nobody has changed, one more for every change. Never negative. */
const Revision = S.Int.check(S.isGreaterThanOrEqualTo(0))

// As bounded as the rows it speaks of: one key per row of `set` (or cleared row of a save's `over`), each a row id.
const madeOn = S.Record(RowKey, Revision)
  .check(S.isMaxProperties(50000))
  .annotate({
    description:
      "For each row in `set`, and each row in `over`, the draft's revision the screen held when that row was last decided (`ImportView.revision` as it was read then)",
    examples: [{ "row-55": 11, "row-9": 12 }]
  })
  .annotateKey({
    description:
      "The revision each row's decision was made on. A part of it that rests on a column matched again after that revision is not applied, and the answer names it: an accept or an undone fix of that field, a Replace, Keep-stored or keep-one-of-two after the SKU's column, and a Replace or Keep-stored after another field's column when that changed how the row compares with the stored item. A row of `set` left out counts as made on revision 0, and so does a cleared row named in a save's `over`. A revision later than the draft's is refused",
    messageMissingKey:
      "Send `madeOn`: for each row in `set`, the import's revision as the screen held it when that row was decided."
  })

/**
 * For each row of a save that waited (its first save failed, it was kept across a reload, or a closed tab kept it),
 * the decisions this tab knows the server may hold of it: what the server held when the person began deciding the
 * row, and each decision this tab sent whose fate it does not know; null for no decision, the same as a decision that
 * says nothing. Such a row is written only while what is stored is one of them, or one of them with the parts a match
 * took back since removed, so a decision made elsewhere since is never overwritten unasked. A row not named here is a live press: the last one stands. A key naming no row of `set` or
 * `clear` is not read.
 */
const over = S.Record(RowKey, RowDecision.pipe(S.OptionFromNullOr, S.Array, S.check(S.isMaxLength(50))))
  .check(S.isMaxProperties(50000))
  .annotate({
    description:
      "For each row of the save that waited, the decisions the sender knows the server may hold of it (null for none): the row is written only while one of them is stored"
  })

/**
 * A save of decisions: the revision of the draft they were made on, the rows whose decision is new or different, and the rows whose decision was taken back
 *
 * **Details**
 *
 * What a save sends: the decisions made since the last save, and the revision of the draft they were made on. The
 * difference only, so two screens deciding different rows do not collide; what they were made on, so a decision made
 * before a column it rests on was matched again is not applied; and for rows that waited, what they may be written over.
 *
 * @category models
 */
export class SaveRequest extends S.Opaque<SaveRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    madeOn,
    over: emptyWhenLeftOut(over, noEdits),
    ...DecisionDelta.fields
  })
    .check(clearsNoRowItSets)
    .pipe(
      $I.annotate("SaveRequest", {
        description:
          "A save of decisions: the revision of the draft they were made on, the rows whose decision is new or different, and the rows whose decision was taken back"
      })
    )
) {}
export declare namespace SaveRequest {
  /**
   * `SaveRequest` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly madeOn: { readonly [rowId: string]: number }
    readonly over?: { readonly [rowId: string]: ReadonlyArray<RowDecision.Encoded | null> }
    readonly set: SavedDecisions.Encoded
    readonly clear: ReadonlyArray<string>
  }
}

/**
 * A confirm: the press's id, the last change and the digest its screen was shown, the draft's revision as the screen shows it, and the decisions made on that screen that are not saved yet (new or different in `set`, taken back in `clear`)
 *
 * **Details**
 *
 * What a confirm sends: the press's own id, the import's last change its screen had received and the digest of what
 * it was shown (`ImportView.press`), which the server names in the command it sends the catalog's model; and, for the
 * write that stays on D1 until the model writes the items, the revision of the draft its screen shows and the person's
 * own decisions that screen holds and the server has not been sent yet, with the revision those were made on. Never
 * anybody else's decision, and never one the screen did not show.
 *
 * @category models
 */
export class ConfirmRequest extends S.Opaque<ConfirmRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    commandId: ConfirmId.annotateKey({
      description:
        "An id made once for this press and sent again with a retry of it: the confirm's own id once it is written. A confirm sent twice under one id is answered as the first one was, and writes once",
      messageMissingKey: "Send `commandId`: an id made once for this press."
    }),
    seen: SeenChange.annotateKey({
      description: "The import's last change as the confirming screen had it (`ImportView.press.seen`)",
      messageMissingKey: "Send `seen`: the import's last change as this screen last read it."
    }),
    shown: ShownDigest.annotateKey({
      description:
        "What every row becomes, as the confirming screen was shown it (`ImportView.press.shown`). Refused when the confirm would now do something else",
      messageMissingKey: "Send `shown`: the digest of what this screen showed (`ImportView.press.shown`)."
    }),
    revision: Revision.annotate({
      description:
        "The draft's revision as the confirming screen last read it: `ImportView.revision`, or the `revision` a save of this screen's answered with, but only when that save answered `changed: true` with exactly one more than the revision the screen held. Otherwise somebody else's decision may be in it, and the screen reads the import again before it confirms",
      examples: [12]
    }).annotateKey({
      description:
        "The revision of the draft the screen shows. The confirm is written only while the stored draft is still at this revision",
      messageMissingKey: "Send `revision`: the import's revision as this screen last read it."
    }),
    madeOn,
    ...DecisionDelta.fields
  })
    .check(clearsNoRowItSets)
    .pipe(
      $I.annotate("ConfirmRequest", {
        description:
          "A confirm: the press's id, the last change and the digest its screen was shown, the draft's revision as the screen shows it, and the decisions made on that screen that are not saved yet (new or different in `set`, taken back in `clear`)"
      })
    )
) {}
export declare namespace ConfirmRequest {
  /**
   * `ConfirmRequest` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly commandId: string
    readonly seen: number
    readonly shown: string
    readonly revision: number
    readonly madeOn: { readonly [rowId: string]: number }
    readonly set: SavedDecisions.Encoded
    readonly clear: ReadonlyArray<string>
  }
}
