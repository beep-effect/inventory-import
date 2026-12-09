/**
 * The source's answer to one save, as a cell needs it: worked out alike by the cell's atoms and the edit log's harness.
 *
 * @packageDocumentation
 */

import * as Result from "effect/Result"

import type { EditProblem, EditValue, Revision } from "@beep/table-schema/Edit"

import { SaveAnswer } from "./values/SaveAnswer.value.ts"
import { SaveRefused } from "./values/SaveRefused.value.ts"

/**
 * The source's answer to a save, as one cell needs it: the revision written, the refusal with its words, or the cell's
 * value as stored now.
 *
 * **Details**
 *
 * `revisionOf` reads the revision of the record as saved; `gone` is the problem said for a record that is not there any
 * more, the one refusal the source gives no words of its own; `storedOf` reads the cell's value from the record as
 * stored when another save came first.
 *
 * **Example** (A save the source wrote)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { EditProblem, EditValue } from "@beep/table-schema/Edit"
 * import { PropertyApiName } from "@beep/table-schema/Identifier"
 * import { saveAnswerOf } from "@inventory/data-table/SaveAnswer.rules"
 * import type { SaveRefused } from "@inventory/data-table/values/SaveRefused.value"
 *
 * const result: Result.Result<{ readonly revision: number }, SaveRefused<{ readonly revision: number }>> =
 *   Result.succeed({ revision: 3 })
 * saveAnswerOf({
 *   result,
 *   revisionOf: (row) => row.revision,
 *   gone: () => EditProblem.make({ property: PropertyApiName.make("quantity"), words: "is gone" }),
 *   storedOf: () => EditValue.cases.Blank.make({})
 * })._tag // => "Saved"
 * ```
 *
 * @category converting
 */
export const saveAnswerOf = <Row>(input: {
  readonly result: Result.Result<Row, SaveRefused<Row>>
  readonly revisionOf: (row: Row) => Revision
  readonly gone: () => EditProblem
  readonly storedOf: (row: Row) => EditValue
}): SaveAnswer =>
  Result.match(input.result, {
    onSuccess: (saved) => SaveAnswer.cases.Saved.make({ saved: input.revisionOf(saved) }),
    onFailure: SaveRefused.$match({
      Invalid: ({ problem }) => SaveAnswer.cases.Refused.make({ refusal: "Invalid", problem }),
      NotAllowed: ({ problem }) => SaveAnswer.cases.Refused.make({ refusal: "NotAllowed", problem }),
      Unavailable: ({ problem }) => SaveAnswer.cases.Refused.make({ refusal: "Unavailable", problem }),
      Gone: () => SaveAnswer.cases.Refused.make({ refusal: "Gone", problem: input.gone() }),
      ChangedMeanwhile: ({ stored, revision }) =>
        SaveAnswer.cases.ChangedMeanwhile.make({ stored: input.storedOf(stored), revision })
    })
  })
