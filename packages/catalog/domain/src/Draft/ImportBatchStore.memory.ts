/**
 * `ImportBatchStore` in memory: the twin a test runs `ImportBatches` on. One state holds what the tables would, and a
 * write is one pure step from a state to the next, as one event's batch on D1 is one atomic batch. The one thing not
 * to break: a write whose place is among the marks writes nothing, as the D1 batch's statements are conditional on
 * its marker row, and every write that is made leaves its mark.
 *
 * **Details**
 *
 * Like the D1 adapter, which reads the plan the confirm staged, it reads the plan store it is given
 * (`ConfirmPlanStore`): one database, as on D1. What the confirm's items came to is what the write reports.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"

import { changeFromStored, changeToStored } from "@inventory/catalog-contract/Import/values/Change.value"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ConfirmPlanStore } from "../Confirm/ConfirmPlanStore.port.ts"
import { $I } from "../internal/identity.ts"
import type { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import type { ImportBatchStoreShape } from "./ImportBatchStore.port.ts"
import { ImportBatchStore } from "./ImportBatchStore.port.ts"
import { afterWalk, confirmLines, confirmWrote, takeBackLine } from "./ImportBatches.rules.ts"
import { BatchChange } from "./values/BatchChange.value.ts"
import type { BatchConfirmed } from "./values/BatchConfirmed.value.ts"
import { BatchLine } from "./values/BatchLine.value.ts"
import type { BatchOutcome } from "./values/BatchOutcome.value.ts"
import type { BatchStaged } from "./values/BatchStaged.value.ts"
import type { BatchTookBack } from "./values/BatchTookBack.value.ts"
import type { BatchWalked } from "./values/BatchWalked.value.ts"
import type { BatchWritten } from "./values/BatchWritten.value.ts"
import { BatchPlan } from "./values/BatchWritten.value.ts"
import { BatchTakeBack, ImportBatch, TakeBackCounts } from "./values/ImportBatch.value.ts"
import type { InputPlace } from "./values/InputPlace.value.ts"

/**
 * What the batches in memory hold: each import's staging, each confirm by its plan's key and in the order recorded, each
 * import's outcomes in the order written, every changed value, every line, and the place of every write already made.
 *
 * @category models
 */
export type ImportBatchesState = {
  readonly files: HashMap.HashMap<string, BatchStaged>
  readonly batches: HashMap.HashMap<string, ImportBatch>
  /** The confirms' ids in the order they were recorded, as the rows of a table have one. */
  readonly recorded: ReadonlyArray<string>
  readonly outcomes: HashMap.HashMap<string, ReadonlyArray<BatchOutcome>>
  readonly changes: ReadonlyArray<BatchChange>
  readonly lines: ReadonlyArray<BatchLine>
  readonly marks: HashSet.HashSet<InputPlace>
}

/**
 * Nothing written.
 *
 * @category constants
 */
export const emptyBatches: ImportBatchesState = {
  files: HashMap.empty(),
  batches: HashMap.empty(),
  recorded: [],
  outcomes: HashMap.empty(),
  changes: [],
  lines: [],
  marks: HashSet.empty()
}

/** `step` made once: a write whose place is marked leaves the state as it is, and any other is made and marked. */
const once: {
  (
    place: InputPlace,
    step: (state: ImportBatchesState) => ImportBatchesState
  ): (state: ImportBatchesState) => ImportBatchesState
  (
    state: ImportBatchesState,
    place: InputPlace,
    step: (state: ImportBatchesState) => ImportBatchesState
  ): ImportBatchesState
} = dual(
  3,
  (
    state: ImportBatchesState,
    place: InputPlace,
    step: (state: ImportBatchesState) => ImportBatchesState
  ): ImportBatchesState =>
    HashSet.has(state.marks, place) ? state : { ...step(state), marks: HashSet.add(state.marks, place) }
)

/**
 * An import staged, made once: its organization and file name, kept for its lines.
 *
 * @category combinators
 */
export const stagedOnce: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Keep the file name of a staged import)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as HashMap from "effect/HashMap"
   * import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
   * import { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
   * import { emptyBatches } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   * import { stagedOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const place = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
   * const staged = BatchStaged.make({ place: place(1), importId, organizationId: "org-1", fileName: "bolts.csv" })
   * const after = stagedOnce(staged)(emptyBatches)
   *
   * HashMap.get(after.files, importId).pipe(O.map((file) => file.fileName), O.getOrUndefined) // => "bolts.csv"
   * ```
   */
  (write: BatchStaged): (state: ImportBatchesState) => ImportBatchesState
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Keep the file name of a staged import)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as HashMap from "effect/HashMap"
   * import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
   * import { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
   * import { emptyBatches } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   * import { stagedOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const place = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
   * const staged = BatchStaged.make({ place: place(1), importId, organizationId: "org-1", fileName: "bolts.csv" })
   * const after = stagedOnce(emptyBatches, staged)
   *
   * HashMap.get(after.files, importId).pipe(O.map((file) => file.fileName), O.getOrUndefined) // => "bolts.csv"
   * ```
   */
  (state: ImportBatchesState, write: BatchStaged): ImportBatchesState
} = dual(2, (state: ImportBatchesState, write: BatchStaged): ImportBatchesState =>
  once(state, write.place, (now) => ({ ...now, files: HashMap.set(now.files, write.importId, write) }))
)

/**
 * A confirm recorded, made once: its batch, as writing.
 *
 * @category combinators
 */
export const confirmedOnce: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Record a pending batch before items are written)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as HashMap from "effect/HashMap"
   * import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
   * import { emptyBatches } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   * import { confirmedOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const place = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
   * const at = DateTime.makeUnsafe(0)
   * const confirmed = BatchConfirmed.make({ place: place(2), importId, organizationId: "org-1", plan: "plan-1", by: "ana", byName: "Ana", at })
   * const after = confirmedOnce(confirmed)(emptyBatches)
   *
   * const batch = HashMap.get(after.batches, "plan-1")
   * O.isSome(batch) && O.isNone(batch.value.counts) // => true
   * ```
   */
  (write: BatchConfirmed): (state: ImportBatchesState) => ImportBatchesState
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record a pending batch before items are written)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as HashMap from "effect/HashMap"
   * import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
   * import { emptyBatches } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   * import { confirmedOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const place = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
   * const at = DateTime.makeUnsafe(0)
   * const confirmed = BatchConfirmed.make({ place: place(2), importId, organizationId: "org-1", plan: "plan-1", by: "ana", byName: "Ana", at })
   * const after = confirmedOnce(emptyBatches, confirmed)
   *
   * const batch = HashMap.get(after.batches, "plan-1")
   * O.isSome(batch) && O.isNone(batch.value.counts) // => true
   * ```
   */
  (state: ImportBatchesState, write: BatchConfirmed): ImportBatchesState
} = dual(2, (state: ImportBatchesState, write: BatchConfirmed): ImportBatchesState =>
  once(state, write.place, (now) =>
    HashMap.has(now.batches, write.plan)
      ? now
      : {
          ...now,
          recorded: A.append(now.recorded, write.plan),
          batches: HashMap.set(
            now.batches,
            write.plan,
            ImportBatch.make({
              id: write.plan,
              importId: write.importId,
              organizationId: write.organizationId,
              confirmedBy: write.by,
              confirmedByName: write.byName,
              confirmedAt: write.at,
              confirmedOperator: write.operator,
              counts: O.none(),
              takeBack: O.none()
            })
          )
        }
  )
)

/** The same row of the same import. */
const sameRow: {
  (b: BatchOutcome): (a: BatchOutcome) => boolean
  (a: BatchOutcome, b: BatchOutcome): boolean
} = dual(2, (a: BatchOutcome, b: BatchOutcome): boolean => a.rowNumber === b.rowNumber && a.part === b.part)

/** The same changed value of the same confirm. */
const sameChange: {
  (b: BatchChange): (a: BatchChange) => boolean
  (a: BatchChange, b: BatchChange): boolean
} = dual(
  2,
  (a: BatchChange, b: BatchChange): boolean =>
    a.batch === b.batch && a.rowNumber === b.rowNumber && a.part === b.part && a.change.field === b.change.field
)

/** What `writtenOnce` reads: the write and the confirm's plan. */
type WrittenFrom = { readonly write: BatchWritten; readonly plan: ConfirmPlan }

/**
 * A confirm's items written, made once: every row's outcome, the values changed, the counts and the line, each from
 * what the saga reports it did (`write.done`) against the confirm's plan (`plan`). A batch, or a staging, not recorded writes nothing.
 *
 * @category combinators
 */
export const writtenOnce: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Fill in the counts after a confirm’s writes)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as HashMap from "effect/HashMap"
   * import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
   * import { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
   * import { confirmedOnce, emptyBatches, stagedOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   * import { BatchWritten } from "@inventory/catalog-domain/Draft/values/BatchWritten.value"
   * import { PlannedAlready } from "@inventory/catalog-domain/values/PlannedRow.value"
   * import { ItemWriteTotals } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
   * import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
   * import { writtenOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const place = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
   * const at = DateTime.makeUnsafe(0)
   * const staged = BatchStaged.make({ place: place(1), importId, organizationId: "org-1", fileName: "bolts.csv" })
   * const confirmed = BatchConfirmed.make({ place: place(2), importId, organizationId: "org-1", plan: "plan-1", by: "ana", byName: "Ana", at })
   * const state = confirmedOnce(stagedOnce(emptyBatches, staged), confirmed)
   * const row = PlannedAlready.make({ rowNumber: 8, part: 2, sku: "BOLT-8", name: "Steel bolt", reason: "The stored item already matches." })
   * const write = BatchWritten.make({
   *   place: place(3), importId, plan: BatchWritten.planOf("plan-1"), at,
   *   done: ItemWriteTotals.make({ created: 0, updated: 0, skipped: [] })
   * })
   * const plan = ConfirmPlan.make({ draft: importId, rows: [row] })
   * const after = writtenOnce({ write, plan })(state)
   *
   * const batch = HashMap.get(after.batches, "plan-1")
   * O.isSome(batch) && O.isSome(batch.value.counts) && batch.value.counts.value.already // => 1
   * ```
   */
  (from: WrittenFrom): (state: ImportBatchesState) => ImportBatchesState
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Fill in the counts after a confirm’s writes)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as HashMap from "effect/HashMap"
   * import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
   * import { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
   * import { confirmedOnce, emptyBatches, stagedOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   * import { BatchWritten } from "@inventory/catalog-domain/Draft/values/BatchWritten.value"
   * import { PlannedAlready } from "@inventory/catalog-domain/values/PlannedRow.value"
   * import { ItemWriteTotals } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
   * import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
   * import { writtenOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const place = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
   * const at = DateTime.makeUnsafe(0)
   * const staged = BatchStaged.make({ place: place(1), importId, organizationId: "org-1", fileName: "bolts.csv" })
   * const confirmed = BatchConfirmed.make({ place: place(2), importId, organizationId: "org-1", plan: "plan-1", by: "ana", byName: "Ana", at })
   * const state = confirmedOnce(stagedOnce(emptyBatches, staged), confirmed)
   * const row = PlannedAlready.make({ rowNumber: 8, part: 2, sku: "BOLT-8", name: "Steel bolt", reason: "The stored item already matches." })
   * const write = BatchWritten.make({
   *   place: place(3), importId, plan: BatchWritten.planOf("plan-1"), at,
   *   done: ItemWriteTotals.make({ created: 0, updated: 0, skipped: [] })
   * })
   * const plan = ConfirmPlan.make({ draft: importId, rows: [row] })
   * const after = writtenOnce(state, { write, plan })
   *
   * const batch = HashMap.get(after.batches, "plan-1")
   * O.isSome(batch) && O.isSome(batch.value.counts) && batch.value.counts.value.already // => 1
   * ```
   */
  (state: ImportBatchesState, from: WrittenFrom): ImportBatchesState
} = dual(2, (state: ImportBatchesState, from: WrittenFrom): ImportBatchesState => {
  const { write, plan } = from
  const { done } = write
  return once(state, write.place, (now) =>
    now.batches.pipe(
      HashMap.get(write.plan.id),
      O.filter((batch) => batch.importId === write.importId),
      O.zipWith(HashMap.get(now.files, write.importId), (batch, file) => ({ batch, file })),
      O.match({
        onNone: () => now,
        onSome: ({ batch, file }) => {
          const wrote = confirmWrote({ importId: write.importId, batch: write.plan.id, plan, done, at: write.at })
          const outcomes = now.outcomes.pipe(
            HashMap.get(write.importId),
            O.match({
              onNone: () => wrote.outcomes,
              onSome: (was) => [...A.filter(was, (old) => !A.some(wrote.outcomes, sameRow(old))), ...wrote.outcomes]
            })
          )
          const changes = A.reduce(wrote.changes, now.changes, (list, one) =>
            A.some(list, sameChange(one))
              ? list
              : A.append(
                  list,
                  BatchChange.make(Struct.assign(one, { change: changeFromStored(changeToStored(one.change)) }))
                )
          )
          const { counts } = wrote
          const lines = A.map(
            confirmLines({
              place: write.place,
              created: counts.created,
              updated: counts.updated,
              fileName: file.fileName,
              pressedAt: batch.confirmedAt,
              at: write.at
            }),
            (words) =>
              BatchLine.make({
                ...words,
                organizationId: batch.organizationId,
                by: batch.confirmedBy,
                byName: batch.confirmedByName,
                press: batch.id,
                at: write.at,
                operator: batch.confirmedOperator
              })
          )
          return {
            ...now,
            batches: HashMap.set(
              now.batches,
              write.plan.id,
              ImportBatch.make(Struct.assign(batch, { counts: O.some(counts) }))
            ),
            outcomes: HashMap.set(now.outcomes, write.importId, outcomes),
            changes,
            lines: A.appendAll(now.lines, lines)
          }
        }
      })
    )
  )
})

/**
 * A take-back recorded, made once: every confirm of the import in force marked taken back, with no count.
 *
 * @category combinators
 */
export const tookBackOnce: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Attach the take-back change to the batch)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as HashMap from "effect/HashMap"
   * import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
   * import { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
   * import { confirmedOnce, emptyBatches, stagedOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   * import { BatchTookBack } from "@inventory/catalog-domain/Draft/values/BatchTookBack.value"
   * import { tookBackOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const place = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
   * const at = DateTime.makeUnsafe(0)
   * const staged = BatchStaged.make({ place: place(1), importId, organizationId: "org-1", fileName: "bolts.csv" })
   * const confirmed = BatchConfirmed.make({ place: place(2), importId, organizationId: "org-1", plan: "plan-1", by: "ana", byName: "Ana", at })
   * const state = confirmedOnce(stagedOnce(emptyBatches, staged), confirmed)
   * const takeBack = BatchTookBack.make({ place: place(3), importId, takeBack: "undo-1", change: 5, by: "ana", byName: "Ana", at })
   * const after = tookBackOnce(takeBack)(state)
   *
   * const batch = HashMap.get(after.batches, "plan-1")
   * O.isSome(batch) && O.isSome(batch.value.takeBack) && batch.value.takeBack.value.change // => 5
   * ```
   */
  (write: BatchTookBack): (state: ImportBatchesState) => ImportBatchesState
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Attach the take-back change to the batch)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as HashMap from "effect/HashMap"
   * import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
   * import { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
   * import { confirmedOnce, emptyBatches, stagedOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   * import { BatchTookBack } from "@inventory/catalog-domain/Draft/values/BatchTookBack.value"
   * import { tookBackOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const place = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
   * const at = DateTime.makeUnsafe(0)
   * const staged = BatchStaged.make({ place: place(1), importId, organizationId: "org-1", fileName: "bolts.csv" })
   * const confirmed = BatchConfirmed.make({ place: place(2), importId, organizationId: "org-1", plan: "plan-1", by: "ana", byName: "Ana", at })
   * const state = confirmedOnce(stagedOnce(emptyBatches, staged), confirmed)
   * const takeBack = BatchTookBack.make({ place: place(3), importId, takeBack: "undo-1", change: 5, by: "ana", byName: "Ana", at })
   * const after = tookBackOnce(state, takeBack)
   *
   * const batch = HashMap.get(after.batches, "plan-1")
   * O.isSome(batch) && O.isSome(batch.value.takeBack) && batch.value.takeBack.value.change // => 5
   * ```
   */
  (state: ImportBatchesState, write: BatchTookBack): ImportBatchesState
} = dual(2, (state: ImportBatchesState, write: BatchTookBack): ImportBatchesState =>
  once(state, write.place, (now) => ({
    ...now,
    batches: HashMap.map(now.batches, (batch) =>
      batch.importId === write.importId && O.isNone(batch.takeBack)
        ? ImportBatch.make(
            Struct.assign(batch, {
              takeBack: O.some(
                BatchTakeBack.make({
                  id: write.takeBack,
                  change: write.change,
                  by: write.by,
                  byName: write.byName,
                  at: write.at,
                  operator: write.operator,
                  counts: O.none()
                })
              )
            })
          )
        : batch
    )
  }))
)

/**
 * A take-back's items walked, made once: the take-back's counts on every batch it reversed, each kept row named with
 * why, every other row those batches wrote marked taken back, and the take-back's line, stamped when the walk was
 * recorded. A take-back not recorded, or an import not staged, writes nothing.
 *
 * **Details**
 *
 * The batches are the ones `tookBackOnce` marked with this take-back's change. The counts are the walk's: removed,
 * restored, and kept, created and replaced together, as today's line counts them. A row is kept when the walk names
 * its key (`skipKeyOf`); a kept row keeps the outcome its confirm wrote, as today, with `keptChangedSince` as its
 * reason. A row created or updated with no reason is taken back. A row an earlier take-back kept keeps its reason.
 *
 * @category combinators
 */
export const walkedOnce: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Record the number of items removed by a take-back walk)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as HashMap from "effect/HashMap"
   * import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
   * import { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
   * import { confirmedOnce, emptyBatches, stagedOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   * import { BatchTookBack } from "@inventory/catalog-domain/Draft/values/BatchTookBack.value"
   * import { BatchWalked } from "@inventory/catalog-domain/Draft/values/BatchWalked.value"
   * import { tookBackOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   * import { TakeBackWalk } from "@inventory/catalog-domain/Import/values/TakeBackWalk.value"
   * import { walkedOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const place = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
   * const at = DateTime.makeUnsafe(0)
   * const staged = BatchStaged.make({ place: place(1), importId, organizationId: "org-1", fileName: "bolts.csv" })
   * const confirmed = BatchConfirmed.make({ place: place(2), importId, organizationId: "org-1", plan: "plan-1", by: "ana", byName: "Ana", at })
   * const state = confirmedOnce(stagedOnce(emptyBatches, staged), confirmed)
   * const takeBack = BatchTookBack.make({ place: place(3), importId, takeBack: "undo-1", change: 5, by: "ana", byName: "Ana", at })
   * const reversed = tookBackOnce(state, takeBack)
   * const walked = BatchWalked.make({
   *   place: place(4), importId, change: 5, by: "ana", byName: "Ana", at,
   *   walk: TakeBackWalk.make({ removed: 1, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] })
   * })
   * const after = walkedOnce(walked)(reversed)
   *
   * const batch = HashMap.get(after.batches, "plan-1")
   * const takeBackCounts = O.flatMap(batch, (one) => O.flatMap(one.takeBack, (undo) => undo.counts))
   * O.isSome(takeBackCounts) && takeBackCounts.value.removed // => 1
   * ```
   */
  (write: BatchWalked): (state: ImportBatchesState) => ImportBatchesState
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record the number of items removed by a take-back walk)
   *
   * ```ts
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import * as HashMap from "effect/HashMap"
   * import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
   * import { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
   * import { confirmedOnce, emptyBatches, stagedOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   * import { BatchTookBack } from "@inventory/catalog-domain/Draft/values/BatchTookBack.value"
   * import { BatchWalked } from "@inventory/catalog-domain/Draft/values/BatchWalked.value"
   * import { tookBackOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   * import { TakeBackWalk } from "@inventory/catalog-domain/Import/values/TakeBackWalk.value"
   * import { walkedOnce } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
   *
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const place = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })
   * const at = DateTime.makeUnsafe(0)
   * const staged = BatchStaged.make({ place: place(1), importId, organizationId: "org-1", fileName: "bolts.csv" })
   * const confirmed = BatchConfirmed.make({ place: place(2), importId, organizationId: "org-1", plan: "plan-1", by: "ana", byName: "Ana", at })
   * const state = confirmedOnce(stagedOnce(emptyBatches, staged), confirmed)
   * const takeBack = BatchTookBack.make({ place: place(3), importId, takeBack: "undo-1", change: 5, by: "ana", byName: "Ana", at })
   * const reversed = tookBackOnce(state, takeBack)
   * const walked = BatchWalked.make({
   *   place: place(4), importId, change: 5, by: "ana", byName: "Ana", at,
   *   walk: TakeBackWalk.make({ removed: 1, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] })
   * })
   * const after = walkedOnce(reversed, walked)
   *
   * const batch = HashMap.get(after.batches, "plan-1")
   * const takeBackCounts = O.flatMap(batch, (one) => O.flatMap(one.takeBack, (undo) => undo.counts))
   * O.isSome(takeBackCounts) && takeBackCounts.value.removed // => 1
   * ```
   */
  (state: ImportBatchesState, write: BatchWalked): ImportBatchesState
} = dual(2, (state: ImportBatchesState, write: BatchWalked): ImportBatchesState =>
  once(state, write.place, (now) => {
    const reversed = now.batches.pipe(
      HashMap.values,
      A.fromIterable,
      A.filter((batch) =>
        O.exists(batch.takeBack, (takeBack) => batch.importId === write.importId && takeBack.change === write.change)
      )
    )
    const file = HashMap.get(now.files, write.importId)
    if (!A.isReadonlyArrayNonEmpty(reversed) || O.isNone(file)) return now
    const { walk } = write
    const counts = TakeBackCounts.make({
      removed: walk.removed,
      restored: walk.restored,
      kept: walk.kept + walk.keptReplaced
    })
    const outcomes = now.outcomes.pipe(HashMap.get(write.importId), O.map(A.map(afterWalk(walk))))
    // The take-back's command id, which every confirm it reversed holds: the press its line says.
    const takeBack = O.flatMap(A.head(reversed), (batch) => batch.takeBack)
    const line = O.flatMap(takeBack, (undo) =>
      O.map(
        takeBackLine({
          place: write.place,
          removed: counts.removed,
          restored: counts.restored,
          kept: counts.kept,
          fileName: file.value.fileName,
          pressedAt: undo.at,
          at: write.at
        }),
        (words) =>
          BatchLine.make({
            ...words,
            organizationId: reversed[0].organizationId,
            by: write.by,
            byName: write.byName,
            press: undo.id,
            at: write.at,
            operator: undo.operator
          })
      )
    )
    return {
      ...now,
      batches: A.reduce(reversed, now.batches, (batches, batch) =>
        HashMap.set(
          batches,
          batch.id,
          ImportBatch.make(
            Struct.assign(batch, {
              takeBack: O.map(batch.takeBack, (takeBack) =>
                BatchTakeBack.make(Struct.assign(takeBack, { counts: O.some(counts) }))
              )
            })
          )
        )
      ),
      outcomes: O.match(outcomes, {
        onNone: () => now.outcomes,
        onSome: (rows) => HashMap.set(now.outcomes, write.importId, rows)
      }),
      lines: A.appendAll(now.lines, A.fromOption(line))
    }
  })
)

/**
 * What `ImportBatchesMemory` holds: the state the twin keeps, as one `Ref`.
 *
 * @category services
 */
export interface ImportBatchesMemoryShape {
  /** The batches, outcomes, values, lines and marks, as the last write left them. */
  readonly ref: Ref.Ref<ImportBatchesState>
}

/**
 * The state the twin keeps. A test reads it to see what `ImportBatches` stored.
 *
 * @category services
 */
export class ImportBatchesMemory extends Context.Service<ImportBatchesMemory, ImportBatchesMemoryShape>()(
  $I.id("ImportBatchesMemory")
) {
  /** Nothing written. */
  static readonly layer: Layer.Layer<ImportBatchesMemory> = Layer.effect(
    ImportBatchesMemory,
    Effect.gen(function* () {
      const ref: ImportBatchesMemoryShape["ref"] = yield* Ref.make(emptyBatches)
      return ImportBatchesMemory.of({ ref })
    })
  )
}

/**
 * `ImportBatchStore` in memory, over a plan store.
 *
 * @category layers
 */
export const ImportBatchStoreMemory: Layer.Layer<ImportBatchStore, never, ImportBatchesMemory | ConfirmPlanStore> =
  Layer.effect(
    ImportBatchStore,
    Effect.gen(function* () {
      const { ref } = yield* ImportBatchesMemory
      const plans = yield* ConfirmPlanStore
      const staged: ImportBatchStoreShape["staged"] = Effect.fn("ImportBatchStore.staged")(function* (
        write: BatchStaged
      ): Effect.fn.Return<void> {
        yield* Ref.update(ref, stagedOnce(write))
      })
      const confirmed: ImportBatchStoreShape["confirmed"] = Effect.fn("ImportBatchStore.confirmed")(function* (
        write: BatchConfirmed
      ): Effect.fn.Return<void> {
        yield* Ref.update(ref, confirmedOnce(write))
      })
      const written: ImportBatchStoreShape["written"] = Effect.fn("ImportBatchStore.written")(function* (
        write: BatchWritten
      ): Effect.fn.Return<void, StorageUnavailable> {
        const state = yield* Ref.get(ref)
        const batch = HashMap.get(state.batches, write.plan.id)
        // Not recorded, or written before: only the mark, as on D1 the marker is all such a batch writes.
        if (O.isNone(batch) || HashSet.has(state.marks, write.place)) {
          yield* Ref.update(ref, (now) => once(now, write.place, identity))
          return
        }
        // A plan id that is not a confirm's id was never staged (a story's own ids): there is nothing to count from,
        // so the batch stays writing and only the mark is written.
        if (BatchPlan.guards.Story(write.plan)) {
          yield* Ref.update(ref, (now) => once(now, write.place, identity))
          return
        }
        const staged = yield* plans.get({ organizationId: batch.value.organizationId, commandId: write.plan.id })
        if (O.isNone(staged)) {
          return yield* Effect.die(Invariant.make({ message: "a confirm's plan is not staged under its key" }))
        }
        yield* Ref.update(ref, writtenOnce({ write, plan: staged.value.plan }))
      })
      const tookBack: ImportBatchStoreShape["tookBack"] = Effect.fn("ImportBatchStore.tookBack")(function* (
        write: BatchTookBack
      ): Effect.fn.Return<void> {
        yield* Ref.update(ref, tookBackOnce(write))
      })
      const walked: ImportBatchStoreShape["walked"] = Effect.fn("ImportBatchStore.walked")(function* (
        write: BatchWalked
      ): Effect.fn.Return<void> {
        yield* Ref.update(ref, walkedOnce(write))
      })
      return ImportBatchStore.of({ staged, confirmed, written, tookBack, walked })
    })
  )

/**
 * `ImportBatchStore` in memory with its own empty state, which a test reads through `ImportBatchesMemory`. It reads
 * the plan store the same build gives it.
 *
 * @category layers
 */
export const importBatchesMemory: Layer.Layer<ImportBatchStore | ImportBatchesMemory, never, ConfirmPlanStore> =
  ImportBatchStoreMemory.pipe(Layer.provideMerge(ImportBatchesMemory.layer))
