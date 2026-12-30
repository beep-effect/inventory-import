/**
 * What a confirm's rows came to once its items are written, from what the saga that wrote them reports
 * (`ItemWriteTotals`, carried by `ItemsWritten`): the rules `ImportBatches`' stores follow, the memory twin in these functions and the D1
 * adapter in its SQL. The one thing not to break: every row of the plan gets exactly one outcome, so the outcomes add
 * up to the file's rows; a row the saga skipped is never counted created or updated.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import * as English from "@beep/locale/English"
import { nameUuidOf } from "@beep/text/NameUuid"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { englishFailure } from "@inventory/catalog-contract/Import/ReviewFailure.catalog"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { ActivityFact, sayActivity } from "@inventory/kernel/ActivityCatalog"

import type { ItemWriteTotals } from "../Import/values/ItemWriteTotals.value.ts"
import { ItemWriteSkipReason } from "../Import/values/ItemWriteTotals.value.ts"
import type { TakeBackWalk } from "../Import/values/TakeBackWalk.value.ts"
import type { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import type { RowKey } from "../values/RowKey.id.ts"
import { splitPartOf } from "../values/SplitPart.value.ts"
import { BatchChange } from "./values/BatchChange.value.ts"
import type { BatchLine } from "./values/BatchLine.value.ts"
import { BatchOutcome } from "./values/BatchOutcome.value.ts"
import { BatchCounts } from "./values/ImportBatch.value.ts"

/**
 * The reason of a ready row whose SKU was stored by someone else before its item was written: today's words.
 *
 * @category constants
 */
export const alreadyThere = englishFailure(ReviewFailure.cases.AlreadyStoredAtWrite.make({}))

/**
 * The name a confirm's or take-back's line carries when the member record holds no member for who acted: they are no
 * longer a member.
 *
 * @category constants
 */
export const formerMember = "A former member"

/**
 * What one row of a plan came to, its reason and who left it out.
 *
 * @category models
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
 */
export type WriteTotals = Pick<ItemWriteTotals, "created" | "updated" | "skipped">

/**
 * The key the saga that writes a confirm's items names a row by when it skips it (`CreateItems`): the contract's row
 * id, "row-7", or "row-8.2" for the second item of row 8, a part of 0 meaning none.
 *
 * **Example** (Keep the part number of a split row)
 *
 * ```ts
 * import { skipKeyOf } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
 *
 * skipKeyOf({ rowNumber: 8, part: 2 })
 * // => "row-8.2"
 * ```
 *
 * @category converting
 */
export const skipKeyOf = (row: { readonly rowNumber: number; readonly part: number }): RowKey =>
  rowId({ rowNumber: row.rowNumber, part: splitPartOf(row.part) })

/**
 * Why the saga skipped `row` of the plan, if it did: the entry of `done.skipped` that names the row's key.
 *
 * @category getters
 */
export const skippedOf: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Find the skipped item of a split row)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PlannedAlready } from "@inventory/catalog-domain/values/PlannedRow.value"
   * import { skippedOf } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
   * import { ItemWriteSkip } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   *
   * const row = PlannedAlready.make({ rowNumber: 8, part: 2, sku: "BOLT-8", name: "Steel bolt", reason: "The stored item already matches." })
   * const totals = { created: 0, updated: 0, skipped: [ItemWriteSkip.make({ row: RowId.make("row-8.2"), why: "ChangedSince" })] } as const
   * const after = skippedOf(row)(totals)
   *
   * O.isSome(after) && after.value // => "ChangedSince"
   * ```
   */
  (row: PlannedRow): (done: WriteTotals) => O.Option<ItemWriteSkipReason>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Find the skipped item of a split row)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PlannedAlready } from "@inventory/catalog-domain/values/PlannedRow.value"
   * import { skippedOf } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
   * import { ItemWriteSkip } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   *
   * const row = PlannedAlready.make({ rowNumber: 8, part: 2, sku: "BOLT-8", name: "Steel bolt", reason: "The stored item already matches." })
   * const totals = { created: 0, updated: 0, skipped: [ItemWriteSkip.make({ row: RowId.make("row-8.2"), why: "ChangedSince" })] } as const
   * const after = skippedOf(totals, row)
   *
   * O.isSome(after) && after.value // => "ChangedSince"
   * ```
   */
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
 * other person's edit stays. - A row skipped `alreadyThere` is already there, with today's reason: someone stored its
 * SKU in between. - A ready row not skipped is created, an update row not skipped is updated. - A row the plan itself
 * skipped or left out keeps the plan's reason.
 *
 * @category getters
 */
export const rowCame: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Report a planned row already in the catalog)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PlannedAlready } from "@inventory/catalog-domain/values/PlannedRow.value"
   * import { rowCame } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
   *
   * const row = PlannedAlready.make({ rowNumber: 8, part: 2, sku: "BOLT-8", name: "Steel bolt", reason: "The stored item already matches." })
   * const after = rowCame(O.none())(row)
   *
   * after.outcome // => "Already"
   * ```
   */
  (skipped: O.Option<ItemWriteSkipReason>): (row: PlannedRow) => RowCame
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Report a planned row already in the catalog)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { PlannedAlready } from "@inventory/catalog-domain/values/PlannedRow.value"
   * import { rowCame } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
   *
   * const row = PlannedAlready.make({ rowNumber: 8, part: 2, sku: "BOLT-8", name: "Steel bolt", reason: "The stored item already matches." })
   * const after = rowCame(row, O.none())
   *
   * after.outcome // => "Already"
   * ```
   */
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
 */
export const countsOf: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Count already-stored rows alongside actual writes)
   *
   * ```ts
   * import { countsOf } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
   *
   * const outcomes = [{ outcome: "Created" }, { outcome: "Already" }] as const
   * const after = countsOf({ created: 1, updated: 0, skipped: [] })(outcomes)
   *
   * after.already // => 1
   * after.created // => 1
   * ```
   */
  (done: WriteTotals): (outcomes: ReadonlyArray<{ readonly outcome: OutcomeKind }>) => BatchCounts
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Count already-stored rows alongside actual writes)
   *
   * ```ts
   * import { countsOf } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
   *
   * const outcomes = [{ outcome: "Created" }, { outcome: "Already" }] as const
   * const after = countsOf(outcomes, { created: 1, updated: 0, skipped: [] })
   *
   * after.already // => 1
   * after.created // => 1
   * ```
   */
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

/** How long after its press a confirm or a take-back may finish before it is said to have finished late. */
const inTime = { minutes: 1 } as const

/** When a press was made and when what it asked for was stored. */
type Finished = { readonly pressedAt: DateTime.Utc; readonly at: DateTime.Utc }

/**
 * Whether what a press asked for was finished late: more than a minute after the press, whatever the cause. After a
 * minute the person has probably left the page, so Activity and the Result step tell them when their items changed.
 *
 * **Example** (A minute is in time, a second more is late)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import { finishedLate } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
 *
 * const pressedAt = DateTime.makeUnsafe("2026-01-05T09:00:00.000Z")
 *
 * finishedLate({ pressedAt, at: DateTime.add(pressedAt, { seconds: 60 }) }) // => false
 * finishedLate({ pressedAt, at: DateTime.add(pressedAt, { seconds: 61 }) }) // => true
 * ```
 *
 * @category predicates
 */
// decision: 2026-12-25-finished-late-means-over-a-minute-after-the-press
export const finishedLate = ({ pressedAt, at }: Finished): boolean =>
  DateTime.isGreaterThan(at, DateTime.add(pressedAt, inTime))

/** Where the event that writes a line is recorded. */
type LinePlace = { readonly stream: string; readonly seq: number }

/** What one line of a press holds beside who pressed and when. */
type LineWords = Pick<BatchLine, "id" | "fact" | "action" | "detail">

/**
 * The id of the line a confirm's or a take-back's batch writes: worked out from the place of the event that wrote it,
 * as a UUID (`nameUuidOf` of `ImportBatches:<stream>:<seq>`), so one event has one line on every store, and the move
 * of these lines to `activity`, which reads every line's id as a UUID, decodes them.
 *
 * **Example** (Give distinct events distinct Activity ids)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { batchLineId } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
 *
 * const stream = "Import/0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"
 * const first = batchLineId({ stream, seq: 4 })
 * const replay = batchLineId({ stream, seq: 4 })
 * const next = batchLineId({ stream, seq: 5 })
 *
 * O.isSome(first) && O.isSome(replay) && O.isSome(next) &&
 *   replay.value === first.value && next.value !== first.value
 * // => true
 * ```
 *
 * @category converting
 */
export const batchLineId = (place: LinePlace): O.Option<string> =>
  nameUuidOf(`ImportBatches:${place.stream}:${place.seq}`)

// The id of the second line of one event, which says its confirm finished late. It is not the first line's.
const lateLineId = (place: LinePlace): O.Option<string> => nameUuidOf(`ImportBatches:${place.stream}:${place.seq}:late`)

/**
 * The lines a confirm writes once its items are stored, from its stored counts: the line that says what it imported
 * and, where it finished late, a second one that says so under an id of its own.
 *
 * **Example** (Name creates and replacements in Activity)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as DateTime from "effect/DateTime"
 * import { confirmLines } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
 *
 * const pressedAt = DateTime.makeUnsafe("2026-01-05T09:00:00.000Z")
 * const lines = confirmLines({
 *   place: { stream: "Import/0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55", seq: 4 },
 *   created: 2,
 *   updated: 1,
 *   fileName: "items.csv",
 *   pressedAt,
 *   at: DateTime.add(pressedAt, { seconds: 61 })
 * })
 *
 * A.map(lines, (line) => line.action) // => ["ImportedItems", "FinishedACutOffImport"]
 * A.map(lines, (line) => line.detail)[0] // => "Created 2 items and replaced 1 from items.csv"
 * ```
 *
 * @category constructors
 */
export const confirmLines = (
  input: Finished & {
    readonly place: LinePlace
    readonly created: number
    readonly updated: number
    readonly fileName: string
  }
): ReadonlyArray<LineWords> => {
  const { created, updated, fileName } = input
  const counted = { created, updated, fileName }
  const said = sayActivity(English.words)
  const importedFact = ActivityFact.cases.Imported.make(counted)
  const lateFact = ActivityFact.cases.FinishedImport.make(counted)
  // The installed Effect always gives the digest the ids are worked out by; with none, no line is written.
  const imported = O.map(batchLineId(input.place), (id): LineWords => ({
    id,
    fact: O.some(importedFact),
    action: "ImportedItems",
    detail: said(importedFact).detail
  }))
  const late = lateLineId(input.place).pipe(
    O.filter(() => finishedLate(input)),
    O.map((id): LineWords => ({
      id,
      fact: O.some(lateFact),
      action: "FinishedACutOffImport",
      detail: said(lateFact).detail
    }))
  )
  return A.getSomes([imported, late])
}

/**
 * The reason a row whose item a take-back kept carries: its SKU, and that the item had changed since, in the words of
 * today's take-back line ("kept 1 that had changed since"). Its outcome stays what the confirm wrote, as today.
 *
 * **Example** (Explaining why take-back kept a changed item)
 *
 * ```ts
 * import { keptChangedSince } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
 *
 * keptChangedSince("HB-8")
 * // => "HB-8 had changed since, so it was kept"
 * ```
 *
 * @category formatting
 */
export const keptChangedSince = (sku: string): string =>
  englishFailure(ReviewFailure.cases.KeptChangedSince.make({ sku }))

const takenBackDetail = (input: {
  readonly removed: number
  readonly restored: number
  readonly kept: number
  readonly fileName: string
}): string =>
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

/**
 * The line a take-back writes once its walk is done, from what the walk did. `kept` counts every item kept, created or
 * replaced. A take-back finished late says so in this one line.
 *
 * **Example** (Describe what taking back the import did)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import { takeBackLine } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
 *
 * const pressedAt = DateTime.makeUnsafe("2026-01-05T09:00:00.000Z")
 * const line = takeBackLine({
 *   place: { stream: "Import/0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55", seq: 6 },
 *   removed: 2,
 *   restored: 1,
 *   kept: 1,
 *   fileName: "items.csv",
 *   pressedAt,
 *   at: pressedAt
 * })
 *
 * O.isSome(line) && line.value.detail
 * // => "items.csv: removed 2 items, restored 1 item it had replaced, kept 1 that had changed since"
 * ```
 *
 * @category constructors
 */
export const takeBackLine = (
  input: Finished & {
    readonly place: LinePlace
    readonly removed: number
    readonly restored: number
    readonly kept: number
    readonly fileName: string
  }
): O.Option<LineWords> => {
  const { removed, restored, kept, fileName } = input
  const counted = { removed, restored, kept, fileName }
  const said = finishedLate(input)
    ? ({
        fact: O.some(ActivityFact.cases.FinishedTakeBack.make(counted)),
        action: "FinishedACutOffTakeBack"
      } as const)
    : ({ fact: O.some(ActivityFact.cases.TookBack.make(counted)), action: "TookBackAnImport" } as const)
  return O.map(batchLineId(input.place), (id): LineWords => ({ id, ...said, detail: takenBackDetail(counted) }))
}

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

/** The part of a walk that says what became of its rows. */
type WalkedRows = Pick<TakeBackWalk, "keptRows" | "undoneRows">

/** Whether the row's stored outcome is a write of the last confirm: created or replaced, with no reason beside it. */
const readsWritten = (row: BatchOutcome): boolean =>
  (OutcomeKind.is.Created(row.outcome) || OutcomeKind.is.Updated(row.outcome))
  && typeof row.reason === "string"
  && Str.isEmpty(row.reason)

/**
 * What a take-back's walk makes of the stored outcomes of the import it reversed. A row the walk kept keeps its
 * outcome, with `KeptChangedSince` as its reason. A row the walk names as undone is taken back, whatever a later
 * confirm said of it, and so is a row created or updated with no reason. Any other row, a row an earlier take-back
 * kept among them, stays as it is.
 *
 * @category combinators
 */
export const afterWalk: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Mark a row taken back that a later confirm found there)
   *
   * ```ts
   * import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   * import { afterWalk } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
   * import { BatchOutcome } from "@inventory/catalog-domain/Draft/values/BatchOutcome.value"
   *
   * const row = BatchOutcome.make({
   *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), rowNumber: 8, part: 0, sku: "BOLT-8", name: "Steel bolt",
   *   outcome: "Already", reason: "", decidedBy: DecidedBy.cases.Nobody.make({})
   * })
   * const after = afterWalk({ keptRows: [], undoneRows: [RowId.make("row-8")] })([row])
   *
   * after[0]?.outcome // => "TakenBack"
   * ```
   */
  (walk: WalkedRows): (rows: ReadonlyArray<BatchOutcome>) => ReadonlyArray<BatchOutcome>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Mark a row taken back that a later confirm found there)
   *
   * ```ts
   * import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { RowId } from "@inventory/catalog-contract/values/RowId.id"
   * import { afterWalk } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
   * import { BatchOutcome } from "@inventory/catalog-domain/Draft/values/BatchOutcome.value"
   *
   * const row = BatchOutcome.make({
   *   importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), rowNumber: 8, part: 0, sku: "BOLT-8", name: "Steel bolt",
   *   outcome: "Already", reason: "", decidedBy: DecidedBy.cases.Nobody.make({})
   * })
   * const after = afterWalk([row], { keptRows: [], undoneRows: [RowId.make("row-8")] })
   *
   * after[0]?.outcome // => "TakenBack"
   * ```
   */
  (rows: ReadonlyArray<BatchOutcome>, walk: WalkedRows): ReadonlyArray<BatchOutcome>
} = dual(2, (rows: ReadonlyArray<BatchOutcome>, walk: WalkedRows): ReadonlyArray<BatchOutcome> => {
  const kept = HashSet.fromIterable(A.map(walk.keptRows, (one) => one.row))
  const undone = HashSet.fromIterable(walk.undoneRows)
  return A.map(rows, (row) => {
    const key = skipKeyOf(row)
    // Kept comes first: a row that wrote in two confirms can have one write undone and the other kept.
    if (HashSet.has(kept, key)) {
      return BatchOutcome.make(
        Struct.assign(row, { reason: OutcomeReason.cases.KeptChangedSince.make({ sku: row.sku }) })
      )
    }
    return HashSet.has(undone, key) || readsWritten(row)
      ? BatchOutcome.make(
          Struct.assign(row, { outcome: "TakenBack", reason: "", decidedBy: DecidedBy.cases.Nobody.make({}) } as const)
        )
      : row
  })
})
