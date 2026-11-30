/**
 * What a confirm's rows came to once its items are written, from what the saga that wrote them reports (`WrittenDone`,
 * carried by `ItemsWritten`): the rules `ImportBatches`' stores follow, the memory twin in these functions and the D1
 * adapter in its SQL. The one thing not to break: every row of the plan gets exactly one outcome, so the outcomes add
 * up to the file's rows; a row the saga skipped is never counted created or updated.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import type { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { decidedByNobody } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import type { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"

import type { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { BatchCounts } from "./values/ImportBatch.value.ts"
import type { SkippedWhy } from "./values/WrittenDone.value.ts"
import { WrittenDone } from "./values/WrittenDone.value.ts"

/**
 * The reason of a ready row whose SKU was stored by someone else before its item was written: today's words.
 *
 * @category behavior
 * @since 0.0.0
 */
export const alreadyThere = "This SKU is already there. It is skipped, not changed."

/**
 * The name a confirm's or take-back's line carries when the member record holds no member for who acted: they are no
 * longer a member (Benjamin, 2026-11-30, "A name no member record gives reads A former member").
 *
 * @category behavior
 * @since 0.0.0
 */
export const formerMember = "A former member"

/**
 * The reason of a row whose replace was refused because the stored item changed after the confirm (Benjamin,
 * 2026-11-30: the other person's edit stays, and the row is not imported).
 *
 * @example changedAfterConfirm("HB-8") // "HB-8 changed after you confirmed"
 *
 * @category behavior
 * @since 0.0.0
 */
export const changedAfterConfirm = (sku: string): string => `${sku} changed after you confirmed`

/**
 * What one row of a plan came to, its reason and who left it out.
 *
 * @category models
 * @since 0.0.0
 */
export type RowCame = {
  readonly outcome: OutcomeKind
  readonly reason: string
  readonly decidedBy: DecidedBy
}

/**
 * Why the saga skipped `row` of the plan, if it did: the entry of `done.skipped` that names the row's id.
 *
 * @category behavior
 * @since 0.0.0
 */
export const skippedOf: {
  (row: PlannedRow): (done: WrittenDone) => O.Option<SkippedWhy>
  (done: WrittenDone, row: PlannedRow): O.Option<SkippedWhy>
} = dual(2, (done: WrittenDone, row: PlannedRow): O.Option<SkippedWhy> => {
  const id = rowId({ rowNumber: row.rowNumber, part: O.some(row.part) })
  return O.map(
    A.findFirst(done.skipped, (one) => one.row === id),
    (one) => one.why
  )
})

/**
 * What one row of the plan came to, from why the saga skipped it, if it did.
 *
 * **Details**
 *
 * - A row skipped `changedSince` is not imported, naming its SKU: the stored item changed after the confirm, and the
 *   other person's edit stays (Benjamin, 2026-11-30).
 * - A row skipped `alreadyThere` is already there, with today's reason: someone stored its SKU in between.
 * - A ready row not skipped is created, an update row not skipped is updated.
 * - A row the plan itself skipped or left out keeps the plan's reason.
 *
 * @category behavior
 * @since 0.0.0
 */
export const rowCame: {
  (skipped: O.Option<SkippedWhy>): (row: PlannedRow) => RowCame
  (row: PlannedRow, skipped: O.Option<SkippedWhy>): RowCame
} = dual(2, (row: PlannedRow, skipped: O.Option<SkippedWhy>): RowCame => {
  const written = (sku: string, outcome: "created" | "updated"): RowCame =>
    O.match(skipped, {
      onNone: (): RowCame => ({ outcome, reason: "", decidedBy: decidedByNobody }),
      onSome: (why): RowCame =>
        why === "changedSince"
          ? { outcome: "notImported", reason: changedAfterConfirm(sku), decidedBy: decidedByNobody }
          : { outcome: "already", reason: alreadyThere, decidedBy: decidedByNobody }
    })
  return PlannedRow.match(row, {
    update: (one): RowCame => written(one.sku, "updated"),
    ready: (one): RowCame => written(one.sku, "created"),
    already: (one): RowCame => ({ outcome: "already", reason: one.reason, decidedBy: decidedByNobody }),
    notImported: (one): RowCame => ({ outcome: "notImported", reason: one.reason, decidedBy: one.decidedBy })
  })
})

/**
 * What a confirm did when the event says nothing more than that its items are written: the plan's own numbers, its
 * ready rows created and its update rows replaced, none skipped. It stands in until `ItemsWritten` carries what the
 * saga did (catalog-18).
 *
 * @category behavior
 * @since 0.0.0
 */
export const doneByPlan = (plan: ConfirmPlan): WrittenDone =>
  WrittenDone.make({
    created: A.filter(plan.rows, PlannedRow.guards.ready).length,
    updated: A.filter(plan.rows, PlannedRow.guards.update).length,
    skipped: []
  })

/**
 * The batch's counts: created and updated as the saga reports them, already there and not imported counted from the
 * rows' outcomes.
 *
 * @category behavior
 * @since 0.0.0
 */
export const countsOf: {
  (done: WrittenDone): (outcomes: ReadonlyArray<{ readonly outcome: OutcomeKind }>) => BatchCounts
  (outcomes: ReadonlyArray<{ readonly outcome: OutcomeKind }>, done: WrittenDone): BatchCounts
} = dual(2, (outcomes: ReadonlyArray<{ readonly outcome: OutcomeKind }>, done: WrittenDone): BatchCounts => {
  const count = (kind: OutcomeKind): number => A.filter(outcomes, (one) => one.outcome === kind).length
  return BatchCounts.make({
    created: done.created,
    updated: done.updated,
    already: count("already"),
    notImported: count("notImported")
  })
})

/**
 * The words of a confirm's line, from its stored counts: today's words.
 *
 * @example importedLine({ created: 2, updated: 1, fileName: "items.csv" }).detail // "Created 2 items and replaced 1 from items.csv"
 *
 * @category behavior
 * @since 0.0.0
 */
export const importedLine = (input: {
  readonly created: number
  readonly updated: number
  readonly fileName: string
}) => ({
  action: "Imported items" as const,
  detail: `Created ${input.created} items${input.updated === 0 ? "" : ` and replaced ${input.updated}`} from ${input.fileName}`
})
