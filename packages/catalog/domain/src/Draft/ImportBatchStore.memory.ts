/**
 * `ImportBatchStore` in memory: the twin a test runs `ImportBatches` on. One state holds what the tables would, and a
 * write is one pure step from a state to the next, as one event's batch on D1 is one atomic batch. The one thing not
 * to break: a write whose place is among the marks writes nothing, as the D1 batch's statements are conditional on
 * its marker row, and every write that is made leaves its mark.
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
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { decidedByNobody } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Invariant } from "@inventory/kernel/Invariant"

import { plannedItems } from "../Confirm/Confirm.rules.ts"
import { ConfirmPlanStore } from "../Confirm/ConfirmPlanStore.port.ts"
import type { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import type { ImportBatchStoreShape } from "./ImportBatchStore.port.ts"
import { ImportBatchStore } from "./ImportBatchStore.port.ts"
import {
  countsOf,
  importedLine,
  keptChangedSince,
  rowCame,
  skipKeyOf,
  skippedOf,
  takenBackLine
} from "./ImportBatches.rules.ts"
import { BatchChange } from "./values/BatchChange.value.ts"
import type { BatchConfirmed } from "./values/BatchConfirmed.value.ts"
import { BatchLine } from "./values/BatchLine.value.ts"
import { BatchOutcome } from "./values/BatchOutcome.value.ts"
import type { BatchStaged } from "./values/BatchStaged.value.ts"
import type { BatchTookBack } from "./values/BatchTookBack.value.ts"
import type { BatchWalked } from "./values/BatchWalked.value.ts"
import type { BatchWritten } from "./values/BatchWritten.value.ts"
import { BatchTakeBack, ImportBatch, TakeBackCounts } from "./values/ImportBatch.value.ts"
import type { InputPlace } from "./values/InputPlace.value.ts"

const isConfirmId = S.decodeUnknownOption(ConfirmId)

/**
 * What the batches in memory hold: each import's staging, each confirm by its plan's key, each import's outcomes in the order written, every
 * changed value, every line, and the place of every write already made.
 *
 * @category models
 * @since 0.0.0
 */
export type ImportBatchesState = {
  readonly files: HashMap.HashMap<string, BatchStaged>
  readonly batches: HashMap.HashMap<string, ImportBatch>
  readonly outcomes: HashMap.HashMap<string, ReadonlyArray<BatchOutcome>>
  readonly changes: ReadonlyArray<BatchChange>
  readonly lines: ReadonlyArray<BatchLine>
  readonly marks: HashSet.HashSet<string>
}

/**
 * Nothing written.
 *
 * @category models
 * @since 0.0.0
 */
export const emptyBatches: ImportBatchesState = {
  files: HashMap.empty(),
  batches: HashMap.empty(),
  outcomes: HashMap.empty(),
  changes: [],
  lines: [],
  marks: HashSet.empty()
}

/** The mark a write leaves: its event's stream and number, as the D1 marker row is keyed. */
const markOf = (place: InputPlace): string => `${place.stream}:${place.seq}`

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
  ): ImportBatchesState => {
    const mark = markOf(place)
    return HashSet.has(state.marks, mark) ? state : { ...step(state), marks: HashSet.add(state.marks, mark) }
  }
)

/**
 * An import staged, made once: its organization and file name, kept for its lines.
 *
 * @category behavior
 * @since 0.0.0
 */
export const stagedOnce: {
  (write: BatchStaged): (state: ImportBatchesState) => ImportBatchesState
  (state: ImportBatchesState, write: BatchStaged): ImportBatchesState
} = dual(2, (state: ImportBatchesState, write: BatchStaged): ImportBatchesState =>
  once(state, write.place, (now) => ({ ...now, files: HashMap.set(now.files, write.importId, write) }))
)

/**
 * A confirm recorded, made once: its batch, as writing.
 *
 * @category behavior
 * @since 0.0.0
 */
export const confirmedOnce: {
  (write: BatchConfirmed): (state: ImportBatchesState) => ImportBatchesState
  (state: ImportBatchesState, write: BatchConfirmed): ImportBatchesState
} = dual(2, (state: ImportBatchesState, write: BatchConfirmed): ImportBatchesState =>
  once(state, write.place, (now) =>
    HashMap.has(now.batches, write.plan)
      ? now
      : {
          ...now,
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
              counts: O.none(),
              takeBack: O.none()
            })
          )
        }
  )
)

/** A row of a plan that writes an item: a ready row or an update row. */
type PlannedItem = ReturnType<typeof plannedItems>[number]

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
 * @category behavior
 * @since 0.0.0
 */
export const writtenOnce: {
  (from: WrittenFrom): (state: ImportBatchesState) => ImportBatchesState
  (state: ImportBatchesState, from: WrittenFrom): ImportBatchesState
} = dual(2, (state: ImportBatchesState, from: WrittenFrom): ImportBatchesState => {
  const { write, plan } = from
  const done = write.done
  return once(state, write.place, (now) =>
    O.match(
      O.zipWith(
        O.filter(HashMap.get(now.batches, write.plan), (batch) => batch.importId === write.importId),
        HashMap.get(now.files, write.importId),
        (batch, file) => ({ batch, file })
      ),
      {
        onNone: () => now,
        onSome: ({ batch, file }) => {
          const fresh = A.map(plan.rows, (row) =>
            BatchOutcome.make({
              importId: write.importId,
              rowNumber: row.rowNumber,
              part: row.part,
              sku: row.sku,
              name: row.name,
              ...rowCame(row, skippedOf(done, row))
            })
          )
          const outcomes = O.match(HashMap.get(now.outcomes, write.importId), {
            onNone: () => fresh,
            onSome: (was) => [...A.filter(was, (old) => !A.some(fresh, sameRow(old))), ...fresh]
          })
          // The values of the rows the confirm wrote: every row that writes an item and was not skipped.
          const wrote: ReadonlyArray<PlannedItem> = A.filter(plannedItems(plan), (row: PlannedItem): boolean =>
            O.isNone(skippedOf(done, row))
          )
          const added = A.flatMap(wrote, (row: PlannedItem): ReadonlyArray<BatchChange> =>
            A.map(row.changes, (entry) =>
              BatchChange.make({
                importId: write.importId,
                batch: write.plan,
                rowNumber: row.rowNumber,
                part: row.part,
                sku: row.sku,
                change: entry.change,
                decidedByName: entry.decidedByName,
                at: write.at
              })
            )
          )
          const changes = A.reduce(added, now.changes, (list, one) =>
            A.some(list, sameChange(one)) ? list : A.append(list, one)
          )
          const counts = countsOf(fresh, done)
          const line = BatchLine.make({
            id: `ImportBatches:${markOf(write.place)}`,
            organizationId: batch.organizationId,
            by: batch.confirmedBy,
            byName: batch.confirmedByName,
            ...importedLine({ created: counts.created, updated: counts.updated, fileName: file.fileName }),
            at: write.at
          })
          return {
            ...now,
            batches: HashMap.set(now.batches, write.plan, ImportBatch.make({ ...batch, counts: O.some(counts) })),
            outcomes: HashMap.set(now.outcomes, write.importId, outcomes),
            changes,
            lines: A.append(now.lines, line)
          }
        }
      }
    )
  )
})

/**
 * A take-back recorded, made once: every confirm of the import in force marked taken back, with no count.
 *
 * @category behavior
 * @since 0.0.0
 */
export const tookBackOnce: {
  (write: BatchTookBack): (state: ImportBatchesState) => ImportBatchesState
  (state: ImportBatchesState, write: BatchTookBack): ImportBatchesState
} = dual(2, (state: ImportBatchesState, write: BatchTookBack): ImportBatchesState =>
  once(state, write.place, (now) => ({
    ...now,
    batches: HashMap.map(now.batches, (batch) =>
      batch.importId === write.importId && O.isNone(batch.takeBack)
        ? ImportBatch.make({
            ...batch,
            takeBack: O.some(
              BatchTakeBack.make({
                id: write.takeBack,
                change: write.change,
                by: write.by,
                byName: write.byName,
                at: write.at,
                counts: O.none()
              })
            )
          })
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
 * @category behavior
 * @since 0.0.0
 */
export const walkedOnce: {
  (write: BatchWalked): (state: ImportBatchesState) => ImportBatchesState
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
    const keptRows = HashSet.fromIterable(A.map(walk.keptRows, ({ row }) => row))
    const outcomes = O.map(HashMap.get(now.outcomes, write.importId), (was) =>
      A.map(was, (row) =>
        HashSet.has(keptRows, skipKeyOf(row))
          ? BatchOutcome.make({ ...row, reason: keptChangedSince(row.sku) })
          : (row.outcome === "created" || row.outcome === "updated") && Str.isEmpty(row.reason)
            ? BatchOutcome.make({ ...row, outcome: "takenBack", reason: "", decidedBy: decidedByNobody })
            : row
      )
    )
    const line = BatchLine.make({
      id: `ImportBatches:${markOf(write.place)}`,
      organizationId: reversed[0].organizationId,
      by: write.by,
      byName: write.byName,
      ...takenBackLine({
        removed: counts.removed,
        restored: counts.restored,
        kept: counts.kept,
        fileName: file.value.fileName
      }),
      at: write.at
    })
    return {
      ...now,
      batches: A.reduce(reversed, now.batches, (batches, batch) =>
        HashMap.set(
          batches,
          batch.id,
          ImportBatch.make({
            ...batch,
            takeBack: O.map(batch.takeBack, (takeBack) => BatchTakeBack.make({ ...takeBack, counts: O.some(counts) }))
          })
        )
      ),
      outcomes: O.match(outcomes, {
        onNone: () => now.outcomes,
        onSome: (rows) => HashMap.set(now.outcomes, write.importId, rows)
      }),
      lines: A.append(now.lines, line)
    }
  })
)

/**
 * What `ImportBatchesMemory` holds: the state the twin keeps, as one `Ref`.
 *
 * @category services
 * @since 0.0.0
 */
export interface ImportBatchesMemoryShape {
  /** The batches, outcomes, values, lines and marks, as the last write left them. */
  readonly ref: Ref.Ref<ImportBatchesState>
}

/**
 * The state the twin keeps. A test reads it to see what `ImportBatches` stored.
 *
 * @category services
 * @since 0.0.0
 */
export class ImportBatchesMemory extends Context.Service<ImportBatchesMemory, ImportBatchesMemoryShape>()(
  "@inventory/catalog-domain/Draft/ImportBatchStore.memory/ImportBatchesMemory"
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
 * @since 0.0.0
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
      ): Effect.fn.Return<void> {
        const state = yield* Ref.get(ref)
        const batch = HashMap.get(state.batches, write.plan)
        // Not recorded, or written before: only the mark, as on D1 the marker is all such a batch writes.
        if (O.isNone(batch) || HashSet.has(state.marks, markOf(write.place))) {
          yield* Ref.update(ref, (now) => once(now, write.place, identity))
          return
        }
        // A plan id that is not a confirm's id was never staged (a story's own ids): there is nothing to count from,
        // so the batch stays writing and only the mark is written.
        const planId = isConfirmId(write.plan)
        if (O.isNone(planId)) {
          yield* Ref.update(ref, (now) => once(now, write.place, identity))
          return
        }
        const staged = yield* plans.get({ organizationId: batch.value.organizationId, commandId: planId.value })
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
 * @since 0.0.0
 */
export const importBatchesMemory: Layer.Layer<ImportBatchStore | ImportBatchesMemory, never, ConfirmPlanStore> =
  ImportBatchStoreMemory.pipe(Layer.provideMerge(ImportBatchesMemory.layer))
