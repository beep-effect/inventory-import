/**
 * What changed in the draft since the last save: the rows decided again and the rows taken back. The one thing not
 * to break: no row is in both.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Iterable from "effect/Iterable"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"

import { Issue, maxRequestIssues } from "@beep/locale/Issue"

import { $I } from "../../internal/identity.ts"
import { RowKey } from "./RowKey.value.ts"
import { SavedDecisions } from "./SavedDecisions.value.ts"

/**
 * A row is either decided again or taken back in one change, never both: the screens make a change from one record
 * of rows, so a row that is in both names two things at once.
 *
 * @category predicates
 */
export const clearsNoRowItSets = S.makeFilter(
  (delta: { readonly set: SavedDecisions; readonly clear: ReadonlyArray<string> }, _ast, options) => {
    // One beyond the wire limit lets the response say there are more conflicts without building them all.
    const limit = options.errors === "all" ? maxRequestIssues + 1 : 1
    return A.fromIterable(
      Iterable.map(
        Iterable.take(
          Iterable.filter(delta.clear, (row) => R.has(delta.set, row)),
          limit
        ),
        (row): S.FilterIssue => ({
          path: ["clear", row],
          issue: new SchemaIssue.InvalidValue({
            expected: "no row both in `set` and in `clear`",
            requestIssue: Issue.cases.Check.make({ id: "inventory/import/setAndClear", payload: { row } })
          })
        })
      )
    )
  },
  {
    title: "Disjoint set and clear rows",
    description: "A row can be set or cleared, but cannot be in both sets.",
    expected: "no row both in `set` and in `clear`"
  }
)

const NewSavedDecisions = SavedDecisions.pipe(
  $I.annotate("NewSavedDecisions", { description: "Decisions that are new or different, by row id (`row-7`)" }),
  // The wire example contains only the flags that say something.
  S.annotateEncoded({
    examples: [{ "row-55": { accepted: ["unitCost"] }, "row-142": { edits: { name: "Steel Tube 1in" } } }]
  })
)

/**
 * What changed in the draft since the last save: the rows whose decision is new or different, and the rows whose decision was taken back
 *
 * **Details**
 *
 * What changed in the draft since the last save: the rows whose decision is new or different, and the rows whose
 * decision was taken back. Only the difference travels, so two screens deciding different rows do not collide.
 *
 * @see {@link DecisionDelta.Encoded} for the `set` and `clear` fields
 * @category models
 */
export class DecisionDelta extends S.Opaque<DecisionDelta, { readonly brand: unique symbol }>()(
  S.Struct({
    set: NewSavedDecisions.annotateKey({
      description: "The rows decided since the last save, each with its whole decision",
      messageMissingKey: "Send `set`: the decisions that are new, by row id, or {} for none."
    }),
    clear: S.Array(RowKey)
      .check(S.isUnique(), S.isMaxLength(50000))
      .annotate({
        description: "Row ids (`row-7`) whose decision was taken back: they go back to what the file says",
        examples: [["row-18"]]
      })
      .annotateKey({
        description: "The rows whose decision was undone since the last save",
        messageMissingKey: "Send `clear`: the row ids whose decision was taken back, or [] for none."
      })
  })
    .check(clearsNoRowItSets)
    .pipe(
      $I.annotate("DecisionDelta", {
        description:
          "What changed in the draft since the last save: the rows whose decision is new or different, and the rows whose decision was taken back"
      })
    )
) {}
export declare namespace DecisionDelta {
  /**
   * `DecisionDelta` on the wire.
   *
   * @see {@link DecisionDelta} for the schema that checks the `set` and `clear` fields
   * @category models
   */
  export interface Encoded {
    readonly set: SavedDecisions.Encoded
    readonly clear: ReadonlyArray<string>
  }
}
