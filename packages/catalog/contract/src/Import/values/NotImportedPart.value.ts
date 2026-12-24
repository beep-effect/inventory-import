/**
 * The named parts of the rows a confirmed import did not import, read from what each stored row says of itself.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import type * as R from "effect/Record"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import { DecidedBy } from "./DecidedBy.value.ts"
import { OutcomeReason, RowOutcome } from "./RowOutcome.value.ts"
import type { UnsettledOutcome } from "./UnsettledOutcome.value.ts"

type NotImportedRow = Extract<RowOutcome, { readonly outcome: "NotImported" }>

/**
 * Which part of the rows not imported a stored row belongs to
 *
 * **Details**
 *
 * Needs a decision and Cannot import are the rows nobody settled, as the review said at Confirm; Out is a row a person
 * left out; Changed is a row ready at Confirm whose stored item changed before it was written; Unsplit is a row nobody
 * settled whose import was confirmed before a confirm kept the outcome, so it cannot be put in either part.
 *
 * @see {@link NotImportedPart.Encoded} for the input alternatives including `"Decision"` and `"Cannot"`
 * @category models
 */
export const NotImportedPart = LiteralKit(["Decision", "Cannot", "Out", "Changed", "Unsplit"]).pipe(
  $I.annotate("NotImportedPart", {
    description: "Which part of the rows not imported a stored row belongs to"
  })
)
export type NotImportedPart = typeof NotImportedPart.Type
export declare namespace NotImportedPart {
  /**
   * The encoded value of `NotImportedPart`, written out.
   *
   * @see {@link NotImportedPart} for the schema that distinguishes the cases including `"Decision"` and `"Cannot"`
   * @category models
   */
  export type Encoded = "Decision" | "Cannot" | "Out" | "Changed" | "Unsplit"
}
type Part = NotImportedPart

// The outcome a row nobody settled has in its stored reason: none for a row a person left out, a row changed before
// it was written, and every row an import confirmed before the outcome was kept.
const storedOutcome = (row: NotImportedRow): O.Option<UnsettledOutcome> =>
  DecidedBy.guards.Nobody(row.decidedBy) && OutcomeReason.guards.RowReasons(row.reason)
    ? row.reason.unsettled
    : O.none()

const leftOut = (row: NotImportedRow): boolean => DecidedBy.guards.Person(row.decidedBy)
const changed = (row: NotImportedRow): boolean => OutcomeReason.guards.ChangedAfterConfirm(row.reason)
// A row nobody settled with no stored outcome: it cannot be put in Needs a decision or Cannot import.
const unsplit = (row: NotImportedRow): boolean => !leftOut(row) && !changed(row) && O.isNone(storedOutcome(row))

/**
 * How many stored rows are in each part, counted from the rows that were not imported. Each row is in one part.
 *
 * @category getters
 */
export const countNotImportedParts = (rows: ReadonlyArray<RowOutcome>): R.ReadonlyRecord<Part, number> => {
  const notImported = A.filter(rows, RowOutcome.guards.NotImported)
  const kept = (outcome: UnsettledOutcome) => A.countBy(notImported, (row) => O.contains(storedOutcome(row), outcome))
  return {
    Decision: kept("Decision"),
    Cannot: kept("Cannot"),
    Out: A.countBy(notImported, leftOut),
    Changed: A.countBy(notImported, (row) => !leftOut(row) && changed(row)),
    Unsplit: A.countBy(notImported, unsplit)
  }
}
