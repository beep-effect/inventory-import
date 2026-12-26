/**
 * `ImportResultStore` in memory: the twin a test reads the Result step from, over the state `ImportBatches` writes to
 * its own twin (`ImportBatchesMemory`), as the D1 adapter reads the tables the batches write. The one thing not to
 * break: it reads only what was stored, of one organization's import, and counts nothing a confirm being written has
 * not stored.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"

import { Change } from "@inventory/catalog-contract/Import/values/Change.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"

import type { ConfirmPlanStore } from "../Confirm/ConfirmPlanStore.port.ts"
import { importListsMemory } from "../Import/ImportListStore.memory.ts"
import type { ImportListStore } from "../Import/ImportListStore.port.ts"
import { takeBackPreviewMemory } from "../Import/TakeBackPreviewStore.memory.ts"
import type { TakeBackPreviewStore } from "../Import/TakeBackPreviewStore.port.ts"
import type { ImportBatchesState } from "./ImportBatchStore.memory.ts"
import { ImportBatchesMemory, importBatchesMemory } from "./ImportBatchStore.memory.ts"
import type { ImportBatchStore } from "./ImportBatchStore.port.ts"
import { outcomesPageOf, rowOutcomeOf } from "./ImportResult.rules.ts"
import type { ImportResultStoreShape } from "./ImportResultStore.port.ts"
import { ImportResultStore } from "./ImportResultStore.port.ts"
import { storedHistoryOf } from "./StoredHistory.rules.ts"
import type { BatchLine } from "./values/BatchLine.value.ts"
import type { BatchOutcome } from "./values/BatchOutcome.value.ts"
import type { ImportBatch } from "./values/ImportBatch.value.ts"
import { StoredEvent } from "./values/StoredEvent.value.ts"
import type { StoredResult } from "./values/StoredResult.value.ts"
import { FixedCounts, NotConfirmedResult, WritingResult, WrittenResult } from "./values/StoredResult.value.ts"

/** The newest confirm last: by when it was recorded, then by its id, so two at one moment still have an order. */
const byConfirm: Order.Order<ImportBatch> = Order.combine(
  Order.mapInput(DateTime.Order, (batch: ImportBatch) => batch.confirmedAt),
  Order.mapInput(Order.String, (batch: ImportBatch) => batch.id)
)

/** The rows as they are stored on D1: by row, then part. */
const byRow: Order.Order<BatchOutcome> = Order.combine(
  Order.mapInput(Order.Number, (row: BatchOutcome) => row.rowNumber),
  Order.mapInput(Order.Number, (row: BatchOutcome) => row.part)
)

/** One organization's import, as a read names it. */
type Asked = { readonly importId: string; readonly organizationId: string }

/**
 * `ImportResultStore` over the batches' twin.
 *
 * @category layers
 */
export const ImportResultStoreMemory: Layer.Layer<ImportResultStore, never, ImportBatchesMemory> = Layer.effect(
  ImportResultStore,
  Effect.gen(function* () {
    const { ref } = yield* ImportBatchesMemory
    // The import's confirms stored under the organization, the newest last.
    const confirmsOf: {
      (asked: Asked): (state: ImportBatchesState) => ReadonlyArray<ImportBatch>
      (state: ImportBatchesState, asked: Asked): ReadonlyArray<ImportBatch>
    } = dual(2, (state: ImportBatchesState, asked: Asked): ReadonlyArray<ImportBatch> =>
      state.batches.pipe(
        HashMap.values,
        A.fromIterable,
        A.filter((batch) => batch.importId === asked.importId && batch.organizationId === asked.organizationId),
        A.sort(byConfirm)
      )
    )
    // The newest of them, if any.
    const newest: {
      (asked: Asked): (state: ImportBatchesState) => O.Option<ImportBatch>
      (state: ImportBatchesState, asked: Asked): O.Option<ImportBatch>
    } = dual(2, (state: ImportBatchesState, asked: Asked): O.Option<ImportBatch> => A.last(confirmsOf(state, asked)))
    // The import's rows, by row then part; the store keeps one outcome a row, the newest confirm's.
    const rowsOf: {
      (asked: Asked): (state: ImportBatchesState) => ReadonlyArray<BatchOutcome>
      (state: ImportBatchesState, asked: Asked): ReadonlyArray<BatchOutcome>
    } = dual(2, (state: ImportBatchesState, asked: Asked): ReadonlyArray<BatchOutcome> =>
      O.match(newest(state, asked), {
        onNone: () => A.empty(),
        onSome: () =>
          state.outcomes.pipe(HashMap.get(asked.importId), O.match({ onNone: () => A.empty(), onSome: A.sort(byRow) }))
      })
    )
    // What the form-only rules changed in the rows the confirm in force wrote, as `findFixed` counts it on D1: a
    // confirm taken back and made again wrote its own changes, and only the one the rows are of counts.
    const fixedOf: {
      (batch: ImportBatch, rows: ReadonlyArray<BatchOutcome>): (state: ImportBatchesState) => FixedCounts
      (state: ImportBatchesState, batch: ImportBatch, rows: ReadonlyArray<BatchOutcome>): FixedCounts
    } = dual(3, (state: ImportBatchesState, batch: ImportBatch, rows: ReadonlyArray<BatchOutcome>): FixedCounts => {
      const wrote = HashSet.fromIterable(
        A.map(
          A.filter(rows, (row) => OutcomeKind.is.Created(row.outcome) || OutcomeKind.is.Updated(row.outcome)),
          (row) => `${row.rowNumber}.${row.part}`
        )
      )
      const ruled = A.filter(
        state.changes,
        (one) =>
          one.importId === batch.importId &&
          one.batch === batch.id &&
          Change.guards.AppliedByRule(one.change) &&
          HashSet.has(wrote, `${one.rowNumber}.${one.part}`)
      )
      return FixedCounts.make({
        rows: HashSet.size(HashSet.fromIterable(A.map(ruled, (one) => `${one.rowNumber}.${one.part}`))),
        cells: ruled.length
      })
    })
    const latest: ImportResultStoreShape["latest"] = Effect.fn("ImportResultStore.latest")(
      function* (asked): Effect.fn.Return<StoredResult> {
        const state = yield* Ref.get(ref)
        return O.match(newest(state, asked), {
          onNone: (): StoredResult => NotConfirmedResult.make({}),
          onSome: (batch): StoredResult => {
            const stamp = { confirm: batch.id, importedBy: batch.confirmedByName, importedAt: batch.confirmedAt }
            return O.match(batch.counts, {
              onNone: (): StoredResult => WritingResult.make(stamp),
              onSome: (): StoredResult => {
                const rows = rowsOf(state, asked)
                return WrittenResult.make({
                  ...stamp,
                  outcomes: A.map(rows, rowOutcomeOf),
                  fixed: fixedOf(state, batch, rows)
                })
              }
            })
          }
        })
      }
    )
    const fixed: ImportResultStoreShape["fixed"] = Effect.fn("ImportResultStore.fixed")(
      function* (asked): Effect.fn.Return<O.Option<FixedCounts>> {
        const state = yield* Ref.get(ref)
        return newest(state, asked).pipe(
          O.filter((batch) => batch.id === asked.confirm && O.isSome(batch.counts)),
          O.map((batch) => fixedOf(state, batch, rowsOf(state, asked)))
        )
      }
    )
    const outcomes: ImportResultStoreShape["outcomes"] = Effect.fn("ImportResultStore.outcomes")(
      function* (asked): Effect.fn.Return<ReturnType<typeof outcomesPageOf>> {
        const state = yield* Ref.get(ref)
        // Until the newest confirm's items are written there are no rows of it to page.
        const written = O.exists(newest(state, asked), (batch) => O.isSome(batch.counts))
        const rows = written ? A.map(rowsOf(state, asked), rowOutcomeOf) : A.empty<RowOutcome>()
        return outcomesPageOf({ rows, after: asked.after, take: asked.take })
      }
    )
    // When the line of a press was stored, if it is: the lines are the organization's.
    const lineAt: {
      (press: string): (lines: ReadonlyArray<BatchLine>) => O.Option<DateTime.Utc>
      (lines: ReadonlyArray<BatchLine>, press: string): O.Option<DateTime.Utc>
    } = dual(2, (lines: ReadonlyArray<BatchLine>, press: string): O.Option<DateTime.Utc> =>
      O.map(
        A.findFirst(lines, (line) => line.press === press),
        ({ at }) => at
      )
    )
    const history: ImportResultStoreShape["history"] = Effect.fn("ImportResultStore.history")(
      function* (asked): Effect.fn.Return<ReadonlyArray<StoredEvent>> {
        const state = yield* Ref.get(ref)
        const lines = A.filter(state.lines, (line) => line.organizationId === asked.organizationId)
        return storedHistoryOf(
          A.map(confirmsOf(state, asked), (batch) => ({
            confirmed: StoredEvent.cases.Confirmed.make({
              confirm: batch.id,
              by: batch.confirmedByName,
              at: batch.confirmedAt,
              counts: batch.counts,
              writtenAt: lineAt(lines, batch.id)
            }),
            takenBack: O.map(batch.takeBack, (back) =>
              StoredEvent.cases.TakenBack.make({
                takeBack: back.id,
                confirm: batch.id,
                by: back.byName,
                at: back.at,
                counts: back.counts,
                finishedAt: lineAt(lines, back.id)
              })
            )
          }))
        )
      }
    )
    return ImportResultStore.of({ latest, fixed, outcomes, history })
  })
)

/**
 * The batches' twin and the Result step's reads, in one: what a test that hosts the catalog's model gives for
 * `ImportBatchStore`, `ImportResultStore`, `TakeBackPreviewStore` and `ImportListStore`, each test its own. It reads the plan store the
 * same build gives it, which must be the one the model's confirm stages its plans in. What a take-back would do now is
 * read from a state of today's tables of its own (`takeBackPreviewMemory`), which nothing here writes: a test that asks
 * it after writing those tables gives the model `TakeBackPreviewStoreMemory` over their state. The lists of confirmed
 * imports and of the values imports wrote are read the same way (`importListsMemory`, `ImportListStoreMemory`).
 *
 * @category layers
 */
export const importResultsMemory: Layer.Layer<
  ImportResultStore | ImportBatchStore | ImportBatchesMemory | TakeBackPreviewStore | ImportListStore,
  never,
  ConfirmPlanStore
> = Layer.mergeAll(
  ImportResultStoreMemory.pipe(Layer.provideMerge(importBatchesMemory)),
  takeBackPreviewMemory,
  importListsMemory
)
