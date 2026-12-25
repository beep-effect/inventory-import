/**
 * The id of one item of a file, and what a confirm sends: the press's own id and what its screen was shown.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { Issue } from "@beep/locale/Issue"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { ConfirmId } from "../values/ConfirmId.id.ts"
import { RowId } from "../values/RowId.id.ts"
import { SeenChange, ShownDigest } from "./Press.payload.ts"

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

/**
 * A confirm: the press's id, and the last change and the digest its screen was shown. It carries no decisions: each is saved first
 *
 * **Details**
 *
 * What a confirm sends: the press's own id, the import's last change its screen had received and the digest of what
 * it was shown (`ImportView.press`), which the server names in the command it sends the catalog's model. The person's
 * decisions are each sent to the model as an act before the press. The endpoint refuses a confirm that carries anything
 * else, `set` and `clear` among them, before anything is written, and the answer says to send the decisions first.
 *
 * decision: 2026-12-15-a-confirm-carrying-choices-is-refused
 *
 * @see {@link ConfirmRequest.Encoded} for the `commandId`, `seen` and `shown` fields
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
    })
  })
    // What the endpoint answers for each key it does not take (`locatedIssues` reads it).
    .annotate({
      requestIssue: Issue.cases.Check.make({
        id: "inventory/import/onlyThePress",
        payload: {
          message:
            "A confirm carries only `commandId`, `seen` and `shown`. Send each decision first, then confirm again."
        }
      })
    })
    .pipe(
      $I.annotate("ConfirmRequest", {
        description:
          "A confirm: the press's id, and the last change and the digest its screen was shown. It carries no decisions: each is saved first"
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
   * @see {@link ConfirmRequest} for the schema that checks the `commandId`, `seen` and `shown` fields
   * @category models
   */
  export interface Encoded {
    readonly commandId: string
    readonly seen: number
    readonly shown: string
  }
}
