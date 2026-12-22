/**
 * The id of one item of a file, and what a confirm sends: the person's own decisions not saved yet and the revision of
 * the draft they were made on.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { ConfirmId } from "../values/ConfirmId.id.ts"
import { RowId } from "../values/RowId.id.ts"
import { SeenChange, ShownDigest } from "./Press.payload.ts"
import { DecisionDelta, clearsNoRowItSets } from "./values/DecisionDelta.value.ts"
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
  input.part.pipe(
    O.filter((part) => part > 0),
    O.match({
      onNone: () => `row-${input.rowNumber}`,
      onSome: (part) => `row-${input.rowNumber}.${part}`
    }),
    RowId.make
  )

/** A draft's revision: 0 for a draft nobody has changed, one more for every change. Never negative. */
const Revision = S.Int.check(S.isGreaterThanOrEqualTo(0))

// As bounded as the rows it speaks of: one key per row of `set`, each a row id.
const madeOn = S.Record(RowKey, Revision)
  .check(S.isMaxProperties(50000))
  .annotate({
    description:
      "For each row in `set`, the draft's revision the screen held when that row was last decided (`ImportView.revision` as it was read then)",
    examples: [{ "row-55": 11, "row-9": 12 }]
  })
  .annotateKey({
    description:
      "The revision each row's decision was made on. A part of it that rests on a column matched again after that revision is not applied, and the answer names it: an accept or an undone fix of that field, a Replace, Keep-stored or keep-one-of-two after the SKU's column, and a Replace or Keep-stored after another field's column when that changed how the row compares with the stored item. A row of `set` left out counts as made on revision 0. A revision later than the draft's is refused",
    messageMissingKey:
      "Send `madeOn`: for each row in `set`, the import's revision as the screen held it when that row was decided."
  })

/**
 * A confirm: the press's id, the last change and the digest its screen was shown, and the draft's revision as the screen shows it. Its `set` and `clear` are empty: a confirm carrying decisions of its own is refused (`DecisionsInConfirm`), each is saved first
 *
 * **Details**
 *
 * What a confirm sends: the press's own id, the import's last change its screen had received and the digest of what
 * it was shown (`ImportView.press`), which the server names in the command it sends the catalog's model; and, for the
 * write that stays on D1 until the model writes the items, the revision of the draft its screen shows. The person's
 * decisions are each sent to the model as an act before the press; a confirm whose `set` or `clear` is not empty is
 * refused before anything is sent or written.
 *
 * decision: 2026-12-15-a-confirm-carrying-choices-is-refused
 *
 * @see {@link ConfirmRequest.Encoded} for fields such as `commandId` and `seen`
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
          "A confirm: the press's id, the last change and the digest its screen was shown, and the draft's revision as the screen shows it. Its `set` and `clear` are empty: a confirm carrying decisions of its own is refused (`DecisionsInConfirm`), each is saved first"
      })
    )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)

  static readonly FromJson = this.pipe(
    S.toCodecJson,
    S.fromJsonString,
    withStatics((schema) => ({ encodeOption: S.encodeOption(schema) }))
  )
}
export declare namespace ConfirmRequest {
  /**
   * `ConfirmRequest` on the wire.
   *
   * @see {@link ConfirmRequest} for the schema that checks fields such as `commandId` and `seen`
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
