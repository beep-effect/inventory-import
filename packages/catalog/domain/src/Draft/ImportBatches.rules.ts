/**
 * What a confirm's rows came to once its items are written, from what the saga that wrote them reports
 * (`ItemWriteTotals`, carried by `ItemsWritten`): the rules `ImportBatches`' stores follow, the memory twin in these functions and the D1
 * adapter in its SQL. The one thing not to break: every row of the plan gets exactly one outcome, so the outcomes add
 * up to the file's rows; a row the saga skipped is never counted created or updated.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { englishFailure } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"

import type { ItemWriteTotals } from "../Import/values/ItemWriteTotals.value.ts"
import { ItemWriteSkipReason } from "../Import/values/ItemWriteTotals.value.ts"
import type { TakeBackWalk } from "../Import/values/TakeBackWalk.value.ts"
import type { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import type { RowKey } from "../values/RowKey.id.ts"
import { splitPartOf } from "../values/SplitPart.value.ts"
import { nameUuidOf } from "./ImportActivity.rules.ts"
import { BatchChange } from "./values/BatchChange.value.ts"
import { BatchOutcome } from "./values/BatchOutcome.value.ts"
import { BatchCounts } from "./values/ImportBatch.value.ts"

/**
 * The reason of a ready row whose SKU was stored by someone else before its item was written: today's words.
 *
 * @category constants
 * @since 0.0.0
 */
export const alreadyThere = englishFailure(ReviewFailure.cases.AlreadyStoredAtWrite.make({}))

/**
 * The name a confirm's or take-back's line carries when the member record holds no member for who acted: they are no
 * longer a member (Benjamin, 2026-11-30, "A name no member record gives reads A former member").
 *
 * @category constants
 * @since 0.0.0
 */
export const formerMember = "A former member"

/**
 * The reason of a row whose replace was refused because the stored item changed after the confirm (Benjamin,
 * 2026-11-30: the other person's edit stays, and the row is not imported).
 *
 * @category formatting
 * @example changedAfterConfirm("HB-8") // "HB-8 changed after you confirmed"
 *
 * @since 0.0.0
 */
export const changedAfterConfirm = (sku: string): string =>
  englishFailure(ReviewFailure.cases.ChangedAfterConfirm.make({ sku }))

/**
 * What one row of a plan came to, its reason and who left it out.
 *
 * @category models
 * @since 0.0.0
 */
export type RowCame = {
  readonly outcome: OutcomeKind
  readonly reason: OutcomeReason
  readonly decidedBy: DecidedBy
}

/**
 * What the saga reports it did, as `ItemsWritten` and the store's write carry it: `ItemWriteTotals`' fields.
 *
 * @category models
 * @since 0.0.0
 */
export type WriteTotals = Pick<ItemWriteTotals, "created" | "updated" | "skipped">

/**
 * The key the saga that writes a confirm's items names a row by when it skips it (`CreateItems`): the contract's row
 * id, "row-7", or "row-8.2" for the second item of row 8, a part of 0 meaning none.
 *
 * @category converting
 * @example skipKeyOf({ rowNumber: 8, part: 2 }) // "row-8.2"
 *
 * @since 0.0.0
 */
export const skipKeyOf = (row: { readonly rowNumber: number; readonly part: number }): RowKey =>
  rowId({ rowNumber: row.rowNumber, part: splitPartOf(row.part) })

/**
 * Why the saga skipped `row` of the plan, if it did: the entry of `done.skipped` that names the row's key.
 *
 * @category getters
 * @since 0.0.0
 */
export const skippedOf: {
  (row: PlannedRow): (done: WriteTotals) => O.Option<ItemWriteSkipReason>
  (done: WriteTotals, row: PlannedRow): O.Option<ItemWriteSkipReason>
} = dual(2, (done: WriteTotals, row: PlannedRow): O.Option<ItemWriteSkipReason> => {
  const id = skipKeyOf(row)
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
 * @category getters
 * @since 0.0.0
 */
export const rowCame: {
  (skipped: O.Option<ItemWriteSkipReason>): (row: PlannedRow) => RowCame
  (row: PlannedRow, skipped: O.Option<ItemWriteSkipReason>): RowCame
} = dual(2, (row: PlannedRow, skipped: O.Option<ItemWriteSkipReason>): RowCame => {
  const written: {
    (outcome: "Created" | "Updated"): (sku: string) => RowCame
    (sku: string, outcome: "Created" | "Updated"): RowCame
  } = dual(2, (sku: string, outcome: "Created" | "Updated"): RowCame =>
    O.match(skipped, {
      onNone: (): RowCame => ({
        outcome,
        reason: OutcomeReason.cases.AsWritten.make({ text: "" }),
        decidedBy: DecidedBy.cases.Nobody.make({})
      }),
      onSome: (why): RowCame =>
        ItemWriteSkipReason.match(why, {
          ChangedSince: (): RowCame => ({
            outcome: "NotImported",
            reason: OutcomeReason.cases.ChangedAfterConfirm.make({ sku }),
            decidedBy: DecidedBy.cases.Nobody.make({})
          }),
          AlreadyThere: (): RowCame => ({
            outcome: "Already",
            reason: OutcomeReason.cases.AlreadyStoredAtWrite.make({}),
            decidedBy: DecidedBy.cases.Nobody.make({})
          })
        })
    })
  )
  return PlannedRow.match(row, {
    Update: (one): RowCame => written(one.sku, "Updated"),
    Ready: (one): RowCame => written(one.sku, "Created"),
    Already: (one): RowCame => ({
      outcome: "Already",
      reason: typeof one.reason === "string" ? OutcomeReason.cases.AsWritten.make({ text: one.reason }) : one.reason,
      decidedBy: DecidedBy.cases.Nobody.make({})
    }),
    NotImported: (one): RowCame => ({
      outcome: "NotImported",
      reason: typeof one.reason === "string" ? OutcomeReason.cases.AsWritten.make({ text: one.reason }) : one.reason,
      decidedBy: one.decidedBy
    })
  })
})

/**
 * The batch's counts: created and updated as the saga reports them, already there and not imported counted from the
 * rows' outcomes.
 *
 * @category getters
 * @since 0.0.0
 */
export const countsOf: {
  (done: WriteTotals): (outcomes: ReadonlyArray<{ readonly outcome: OutcomeKind }>) => BatchCounts
  (outcomes: ReadonlyArray<{ readonly outcome: OutcomeKind }>, done: WriteTotals): BatchCounts
} = dual(2, (outcomes: ReadonlyArray<{ readonly outcome: OutcomeKind }>, done: WriteTotals): BatchCounts => {
  const count = (kind: OutcomeKind): number => A.filter(outcomes, (one) => one.outcome === kind).length
  return BatchCounts.make({
    created: done.created,
    updated: done.updated,
    already: count("Already"),
    notImported: count("NotImported")
  })
})

/**
 * The words of a confirm's line, from its stored counts: today's words.
 *
 * @category formatting
 * @example importedLine({ created: 2, updated: 1, fileName: "items.csv" }).detail // "Created 2 items and replaced 1 from items.csv"
 *
 * @since 0.0.0
 */
export const importedLine = (input: {
  readonly created: number
  readonly updated: number
  readonly fileName: string
}) => ({
  fact: O.some(ActivityFact.cases.Imported.make(input)),
  action: "ImportedItems" as const,
  detail: `Created ${input.created} items${input.updated === 0 ? "" : ` and replaced ${input.updated}`} from ${input.fileName}`
})

/**
 * The reason a row whose item a take-back kept carries: its SKU, and that the item had changed since, in the words of
 * today's take-back line ("kept 1 that had changed since"). Its outcome stays what the confirm wrote, as today.
 *
 * @category formatting
 * @example keptChangedSince("HB-8") // "HB-8 had changed since, so it was kept"
 *
 * @since 0.0.0
 */
export const keptChangedSince = (sku: string): string =>
  englishFailure(ReviewFailure.cases.KeptChangedSince.make({ sku }))

/**
 * The words of a take-back's line, from what its walk did: today's words. `kept` counts every item kept, created or
 * replaced.
 *
 * @category formatting
 * @example takenBackLine({ removed: 2, restored: 1, kept: 1, fileName: "items.csv" }).detail // "items.csv: removed 2 items, restored 1 item it had replaced, kept 1 that had changed since"
 *
 * @since 0.0.0
 */
export const takenBackLine = (input: {
  readonly removed: number
  readonly restored: number
  readonly kept: number
  readonly fileName: string
}) => ({
  fact: O.some(ActivityFact.cases.TookBack.make(input)),
  action: "TookBackAnImport" as const,
  detail:
    `${input.fileName}: removed ${input.removed} ${input.removed === 1 ? "item" : "items"}`
    + (input.restored === 0
      ? ""
      : input.restored === 1
        ? ", restored 1 item it had replaced"
        : `, restored ${input.restored} items it had replaced`)
    + (input.kept === 0
      ? ""
      : input.kept === 1
        ? ", kept 1 that had changed since"
        : `, kept ${input.kept} that had changed since`)
})

/**
 * The id of the line a confirm's or a take-back's batch writes: worked out from the place of the event that wrote it,
 * as a UUID (`nameUuidOf` of `ImportBatches:<stream>:<seq>`), so one event has one line on every store, and the move
 * of these lines to `activity`, which reads every line's id as a UUID, decodes them.
 *
 * @category converting
 * @example batchLineId({ stream: "Import/0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55", seq: 4 }) // O.some("xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx")
 *
 * @since 0.0.0
 */
export const batchLineId = (place: { readonly stream: string; readonly seq: number }): O.Option<string> =>
  nameUuidOf(`ImportBatches:${place.stream}:${place.seq}`)

/** A row of a plan that writes an item: a ready row or an update row. */
type PlannedItem = Extract<PlannedRow, { readonly status: "Ready" | "Update" }>

/**
 * What a confirm's write comes to once its items are written, from its plan and what the saga reports it did: every
 * row's outcome in the plan's order, the values changed in every row it wrote, and the batch's counts. Both stores of
 * `ImportBatchStore` write exactly these.
 *
 * **Details**
 *
 * The values are those of every row that writes an item and was not skipped, stamped `at`, the time the items were
 * written.
 *
 * @category getters
 * @since 0.0.0
 */
export const confirmWrote = (input: {
  readonly importId: BatchOutcome["importId"]
  readonly batch: string
  readonly plan: ConfirmPlan
  readonly done: WriteTotals
  readonly at: DateTime.Utc
}): {
  readonly outcomes: ReadonlyArray<BatchOutcome>
  readonly changes: ReadonlyArray<BatchChange>
  readonly counts: BatchCounts
} => {
  const { importId, batch, plan, done, at } = input
  const outcomes = A.map(plan.rows, (row) => {
    const came = rowCame(row, skippedOf(done, row))
    return BatchOutcome.make({
      importId,
      rowNumber: row.rowNumber,
      part: row.part,
      sku: row.sku,
      name: row.name,
      ...came,
      reason: OutcomeReason.guards.AsWritten(came.reason) ? came.reason.text : came.reason
    })
  })
  // The rows that write an item (`plannedItems` in the confirm's rules) and were not skipped.
  const wrote = A.filter(A.filter(plan.rows, PlannedRow.isAnyOf(["Ready", "Update"])), (row: PlannedItem): boolean =>
    O.isNone(skippedOf(done, row))
  )
  const changes = A.flatMap(wrote, (row: PlannedItem): ReadonlyArray<BatchChange> =>
    A.map(row.changes, (entry) =>
      BatchChange.make({
        importId,
        batch,
        rowNumber: row.rowNumber,
        part: row.part,
        sku: row.sku,
        change: entry.change,
        decidedByName: entry.decidedByName,
        at
      })
    )
  )
  return { outcomes, changes, counts: countsOf(outcomes, done) }
}

/**
 * What a take-back's walk makes of one stored outcome of the import it reversed: a row the walk kept keeps the outcome
 * its confirm wrote, with `keptChangedSince` as its reason; a row created or updated with no reason is taken back; any
 * other row, a row an earlier take-back kept among them, stays as it is.
 *
 * @category combinators
 * @since 0.0.0
 */
export const afterWalk: {
  (walk: Pick<TakeBackWalk, "keptRows">): (row: BatchOutcome) => BatchOutcome
  (row: BatchOutcome, walk: Pick<TakeBackWalk, "keptRows">): BatchOutcome
} = dual(2, (row: BatchOutcome, walk: Pick<TakeBackWalk, "keptRows">): BatchOutcome => {
  const kept = HashSet.fromIterable(A.map(walk.keptRows, (one) => one.row))
  return HashSet.has(kept, skipKeyOf(row))
    ? BatchOutcome.make({ ...row, reason: OutcomeReason.cases.KeptChangedSince.make({ sku: row.sku }) })
    : (OutcomeKind.is.Created(row.outcome) || OutcomeKind.is.Updated(row.outcome))
        && typeof row.reason === "string"
        && Str.isEmpty(row.reason)
      ? BatchOutcome.make({ ...row, outcome: "TakenBack", reason: "", decidedBy: DecidedBy.cases.Nobody.make({}) })
      : row
})
