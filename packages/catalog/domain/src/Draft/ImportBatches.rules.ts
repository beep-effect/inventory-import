/**
 * What a confirm's rows came to once its items are written, from what the saga that wrote them reports
 * (`ItemWriteTotals`, carried by `ItemsWritten`): the rules `ImportBatches`' stores follow, the memory twin in these functions and the D1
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

import type { ItemWriteSkipReason, ItemWriteTotals } from "../Import/values/ItemWriteTotals.value.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import type { RowKey } from "../values/RowKey.id.ts"
import { BatchCounts } from "./values/ImportBatch.value.ts"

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
 * @example skipKeyOf({ rowNumber: 8, part: 2 }) // "row-8.2"
 *
 * @category behavior
 * @since 0.0.0
 */
export const skipKeyOf = (row: { readonly rowNumber: number; readonly part: number }): RowKey =>
  rowId({ rowNumber: row.rowNumber, part: O.liftPredicate((part: number) => part > 0)(row.part) })

/**
 * Why the saga skipped `row` of the plan, if it did: the entry of `done.skipped` that names the row's key.
 *
 * @category behavior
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
 * @category behavior
 * @since 0.0.0
 */
export const rowCame: {
  (skipped: O.Option<ItemWriteSkipReason>): (row: PlannedRow) => RowCame
  (row: PlannedRow, skipped: O.Option<ItemWriteSkipReason>): RowCame
} = dual(2, (row: PlannedRow, skipped: O.Option<ItemWriteSkipReason>): RowCame => {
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
 * The batch's counts: created and updated as the saga reports them, already there and not imported counted from the
 * rows' outcomes.
 *
 * @category behavior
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

/**
 * The reason a row whose item a take-back kept carries: its SKU, and that the item had changed since, in the words of
 * today's take-back line ("kept 1 that had changed since"). Its outcome stays what the confirm wrote, as today.
 *
 * @example keptChangedSince("HB-8") // "HB-8 had changed since, so it was kept"
 *
 * @category behavior
 * @since 0.0.0
 */
export const keptChangedSince = (sku: string): string => `${sku} had changed since, so it was kept`

/**
 * The words of a take-back's line, from what its walk did: today's words. `kept` counts every item kept, created or
 * replaced.
 *
 * @example takenBackLine({ removed: 2, restored: 1, kept: 1, fileName: "items.csv" }).detail // "items.csv: removed 2 items, restored 1 item it had replaced, kept 1 that had changed since"
 *
 * @category behavior
 * @since 0.0.0
 */
export const takenBackLine = (input: {
  readonly removed: number
  readonly restored: number
  readonly kept: number
  readonly fileName: string
}) => ({
  action: "Took back an import" as const,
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
