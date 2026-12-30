/**
 * `ImportBatches` on the batches' twin in memory, three ways. On an isolated model of its own (the `Import` aggregate
 * and `ImportBatches`, unregistered in `Catalog` until the cutover), with the import's events recorded on the memory
 * host: a confirm is written as writing with no count; once its items are written (`ItemsWritten`), every row's
 * outcome, the changed values, the counts and one line carrying the member's name and the time the items were written;
 * a member the record no longer holds reads "A former member"; a take-back writes who and when, and no count. On the
 * store, handed what the saga reports it did: a row skipped `changedSince` is not imported, one skipped `alreadyThere`
 * is already there, and the outcomes add up to the file's rows. And through the handler its Layer builds, with every
 * input handed twice: each is written once. Said plainly: tests of what is written, not a proof; the projection has
 * no rule the prover reads.
 *
 * The one thing not to break: the store is read only through `ImportBatchesMemory`, the state the twin keeps, so a
 * check here is of what was stored and never of what the handler meant to store.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"
import * as TestSchema from "effect/testing/TestSchema"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"
import { RuntimeContext } from "alchemy/RuntimeContext"

import { Change } from "@inventory/catalog-contract/Import/values/Change.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeReason, englishOutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { confirmPlan, plannedItems } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import type { ImportBatchesState } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
import { ImportBatchesMemory, importBatchesMemory } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
import { ImportBatchStore } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import {
  afterWalk,
  confirmLines,
  formerMember,
  keptChangedSince,
  skipKeyOf,
  takeBackLine
} from "@inventory/catalog-domain/Draft/ImportBatches.rules"
import { BatchChange } from "@inventory/catalog-domain/Draft/values/BatchChange.value"
import { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
import { BatchLine } from "@inventory/catalog-domain/Draft/values/BatchLine.value"
import { BatchOutcome } from "@inventory/catalog-domain/Draft/values/BatchOutcome.value"
import { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
import { BatchWritten, ConfirmedPlan, StoryPlan } from "@inventory/catalog-domain/Draft/values/BatchWritten.value"
import {
  BatchCounts,
  BatchTakeBack,
  ImportBatch,
  TakeBackCounts
} from "@inventory/catalog-domain/Draft/values/ImportBatch.value"
import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { ItemWriteSkip, ItemWriteTotals } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
import { ItemKept, TakeBackWalk } from "@inventory/catalog-domain/Import/values/TakeBackWalk.value"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import * as ItemCreated from "@inventory/catalog-domain/Item/events/ItemCreated.event"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import {
  PlannedChange,
  PlannedReady,
  PlannedRow,
  PlannedUpdate
} from "@inventory/catalog-domain/values/PlannedRow.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { Invariant } from "@inventory/kernel/Invariant"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { ImportBatchesInput } from "../src/Draft/ImportBatches.projection.ts"
import { ImportBatches, ImportBatchesLive } from "../src/Draft/ImportBatches.projection.ts"
import { CreateItems, CreateItemsLive } from "../src/Item/CreateItems.saga.ts"
import { ItemRows, ItemRowsLive } from "../src/Item/ItemRows.projection.ts"
import { TakeBackStep } from "../src/internal/catalogueSteps.ts"
import { RowKey } from "../src/values/RowKey.id.ts"
import { columnsByHeading } from "./columnTexts.ts"
import { confirmStock, confirmTable, reviewForConfirm } from "./confirmFixture.ts"
import { EveryoneStillIn } from "./session.ts"

const org = "org_prairie"
const importId = ImportId.make("00000000-0000-4000-8000-000000000171")
const planId = ConfirmId.make("00000000-0000-4000-8000-000000000172")

// The file of four rows: row 2 is created, row 3 replaces the stored bolt, row 4 is already there, and row 5, with no
// name, is not imported.
const reviewed = confirmPlan({
  draft: importId,
  review: reviewForConfirm({ storedItems: confirmStock, out: false }),
  authors: {}
})
/** The name Dana typed on a row that writes an item: a value the confirm records as changed from the file. */
const typedOn = (row: { readonly name: string }) =>
  PlannedChange.make({
    change: Change.cases.Typed.make({ field: "name", from: row.name, to: `${row.name} M8` }),
    decidedByName: O.some("Dana")
  })
const plan = ConfirmPlan.make(
  Struct.assign(reviewed, {
    rows: A.map(reviewed.rows, (row): PlannedRow =>
      PlannedRow.guards.Ready(row)
        ? PlannedReady.make(Struct.assign(row, { changes: [typedOn(row)] }))
        : PlannedRow.guards.Update(row)
          ? PlannedUpdate.make(Struct.assign(row, { changes: [typedOn(row)] }))
          : row
    )
  })
)
const staged = StagedConfirmPlan.make({
  commandId: planId,
  seen: 0,
  shown: "screen digest",
  planAt: 0,
  digest: "screen digest",
  plan,
  replacements: []
})
const fileRows = plan.rows.length
/** The key the saga names the plan's row `rowNumber` by when it skips it: "row-2". */
const rowOf = (rowNumber: number) => RowKey.make(`row-${rowNumber}`)
const storedBolt = "AAA-0002"

/** A row of the plan that writes an item. */
type PlannedItem = ReturnType<typeof plannedItems>[number]

/** The values a confirm records for its rows of status `status`, as the store writes them. */
const changesOf = ({
  status,
  at
}: {
  readonly status: "Ready" | "Update"
  readonly at: DateTime.Utc
}): ReadonlyArray<BatchChange> =>
  A.flatMap(
    A.filter(plannedItems(plan), (row: PlannedItem): boolean => row.status === status),
    (row: PlannedItem): ReadonlyArray<BatchChange> =>
      A.map(row.changes, (entry) =>
        BatchChange.make({
          importId,
          batch: planId,
          rowNumber: row.rowNumber,
          part: row.part,
          sku: row.sku,
          change: entry.change,
          decidedByName: entry.decidedByName,
          at
        })
      )
  )

/** One outcome of the import, as stored. */
const outcome = (input: {
  readonly rowNumber: number
  readonly outcome: BatchOutcome["outcome"]
  readonly reason: BatchOutcome["reason"]
}): BatchOutcome => {
  const row = O.getOrThrow(A.findFirst(plan.rows, (one) => one.rowNumber === input.rowNumber))
  return BatchOutcome.make({
    importId,
    rowNumber: row.rowNumber,
    part: row.part,
    sku: row.sku,
    name: row.name,
    outcome: input.outcome,
    reason: input.reason,
    decidedBy: PlannedRow.guards.NotImported(row) ? row.decidedBy : DecidedBy.cases.Nobody.make({})
  })
}

const batchOf = (state: ImportBatchesState) => HashMap.get(state.batches, planId)
const outcomesOf = (state: ImportBatchesState) => HashMap.get(state.outcomes, importId)

/** The model `ImportBatches` is tested on until it is registered in `Catalog`: the import and its batches alone. */
class ImportBatchesModel extends Domain.Model("ImportBatchesModel", {
  aggregates: [Import],
  projections: [ImportBatches]
}) {}

/** A member record that holds nobody: everyone who acted has been removed. */
const NobodyStillIn = Layer.mock(SessionLookup, {
  memberNow: () => Effect.succeedNone,
  verdictOf: () => Effect.die(Invariant.make({ message: "the test reads no session" }))
})

type Hosted = {
  /** Records `events` on the import as decided elsewhere, and hands every projection what they deliver. */
  readonly record: (...events: ReadonlyArray<ImportBatchesInput["event"]>) => Effect.Effect<ImportBatchesState>
}

/** The isolated model on a memory host on the test clock, the batches and plans in twins, with the plan staged. */
const hosted = Effect.fnUntraced(function* (
  sessions: Layer.Layer<SessionLookup>
): Effect.fn.Return<Hosted, StorageUnavailable, Scope.Scope> {
  const memory = yield* Effect.clockWith((clock) =>
    Effect.succeed(InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() }))
  )
  const model = yield* Layer.build(
    ImportBatchesModel.layer(ImportBatchesLive).pipe(
      Layer.provide(memory.layer),
      Layer.provide(sessions),
      Layer.provideMerge(importBatchesMemory),
      Layer.provideMerge(ConfirmPlanStoreMemory)
    )
  ).pipe(Effect.orDie)
  yield* Context.get(model, ConfirmPlanStore).stage({ organizationId: org, plan: staged })
  const imports = Context.get(model, Import)
  const recorded = yield* Ref.make(0)
  const record: Hosted["record"] = Effect.fnUntraced(function* (
    ...events: ReadonlyArray<ImportBatchesInput["event"]>
  ): Effect.fn.Return<ImportBatchesState> {
    // The instance's version is the count of events recorded so far, which each import must name.
    const version = yield* Ref.getAndUpdate(recorded, (count) => count + events.length)
    yield* imports
      .import(Import.ref(importId), events, { commandId: `recorded-${version}`, expectedVersion: version })
      .pipe(Effect.orDie)
    yield* memory.control.drain
    return yield* Ref.get(Context.get(model, ImportBatchesMemory).ref)
  })
  return { record }
})

const stagedEvent = ImportStaged.Event.make({
  organizationId: org,
  fileName: confirmTable.fileName,
  rows: fileRows,
  columns: columnsByHeading,
  by: "ana"
})
const confirmedEvent = ImportConfirmed.Event.make({
  change: 1,
  plan: planId,
  created: 1,
  updated: 1,
  already: 1,
  notImported: 1,
  by: "ana"
})
const writtenEvent = ItemsWritten.Event.make({ plan: planId, created: 1, updated: 1, skipped: [] })
const walkedEvent = ItemsTakenBack.Event.make({
  takeBack: 2,
  removed: 1,
  restored: 0,
  kept: 0,
  keptReplaced: 1,
  keptRows: [ItemKept.make({ row: rowOf(3), why: "ReplacedChangedSince" })],
  by: "ana"
})
// The same walk, and one of its steps, as the event store and the saga's journal held them before a walk named its rows.
const walkedBefore =
  '{"_tag":"ItemsTakenBack","takeBack":2,"removed":1,"restored":0,"kept":0,"keptReplaced":1,"keptRows":[{"row":"row-3","why":"ReplacedChangedSince"}],"by":"ana"}'
const removalBefore = '{"_tag":"Remove","item":"org_prairie/AAA-0001","sku":"AAA-0001","after":"c/2/0","row":"row-2"}'
const takenBackEvent = ImportTakenBack.Event.make({
  change: 2,
  removed: 1,
  kept: 0,
  restored: 1,
  keptReplaced: 0,
  by: "ana"
})

describe("ImportBatches on an isolated model, from the import's own events", () => {
  it.effect(
    "a confirm is writing with no count; once its items are written, the plan's numbers stand and the line carries the time they were written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const host = yield* hosted(EveryoneStillIn)
      yield* host.record(stagedEvent)
      const writing = yield* host.record(confirmedEvent)
      // Before ItemsWritten: the batch says who and when, and no count, no outcome, no value and no line.
      const batch = O.getOrThrow(batchOf(writing))
      expect(batch.counts).toEqual(O.none())
      expect(batch.confirmedBy).toBe("ana")
      expect(batch.confirmedByName).toBe("Member ana")
      expect(outcomesOf(writing)).toEqual(O.none())
      expect(writing.changes).toEqual([])
      expect(writing.lines).toEqual([])

      // The items take a minute to write: the line carries that time, never the confirm's.
      yield* TestClock.adjust("1 minute")
      const writtenAt = yield* DateTime.now
      const written = yield* host.record(writtenEvent)
      expect(O.getOrThrow(batchOf(written)).counts).toEqual(
        O.some(BatchCounts.make({ created: 1, updated: 1, already: 1, notImported: 1 }))
      )
      const outcomes = O.getOrThrow(outcomesOf(written))
      // One outcome a row of the file, and the outcomes add up to them.
      expect(outcomes.length).toBe(fileRows)
      expect(outcomes).toEqual([
        outcome({ rowNumber: 2, outcome: "Created", reason: "" }),
        outcome({ rowNumber: 3, outcome: "Updated", reason: "" }),
        outcome({
          rowNumber: 4,
          outcome: "Already",
          reason: plan.rows[2]?.status === "Already" ? plan.rows[2].reason : ""
        }),
        outcome({
          rowNumber: 5,
          outcome: "NotImported",
          reason: plan.rows[3]?.status === "NotImported" ? plan.rows[3].reason : ""
        })
      ])
      const values = [
        ...changesOf({ status: "Ready", at: writtenAt }),
        ...changesOf({ status: "Update", at: writtenAt })
      ]
      expect(A.isReadonlyArrayNonEmpty(values)).toBe(true)
      expect(written.changes).toEqual(values)
      // One line, under the name the member record held, with today's words, at the time the items were written.
      const line = O.getOrThrow(A.head(written.lines))
      expect(DateTime.Equivalence(line.at, batch.confirmedAt)).toBe(false)
      expect(written.lines).toEqual([
        BatchLine.make({
          id: line.id,
          organizationId: org,
          by: "ana",
          byName: "Member ana",
          // The confirm's own batch: Activity shows the line once that confirm is stored.
          press: batch.id,
          action: "ImportedItems",
          detail: `Created 1 items and replaced 1 from ${confirmTable.fileName}`,
          fact: O.some(ActivityFact.cases.Imported.make({ created: 1, updated: 1, fileName: confirmTable.fileName })),
          at: writtenAt
        })
      ])
    })
  )

  it.effect(
    "the counts are the event's: one created, none replaced, the update row changed since the confirm",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const host = yield* hosted(EveryoneStillIn)
      yield* host.record(stagedEvent)
      yield* host.record(confirmedEvent)
      const written = yield* host.record(
        ItemsWritten.Event.make({
          plan: planId,
          created: 1,
          updated: 0,
          skipped: [ItemWriteSkip.make({ row: rowOf(3), why: "ChangedSince" })]
        })
      )
      expect(O.getOrThrow(batchOf(written)).counts).toEqual(
        O.some(BatchCounts.make({ created: 1, updated: 0, already: 1, notImported: 2 }))
      )
      expect(A.map(written.lines, (line) => line.detail)).toEqual([`Created 1 items from ${confirmTable.fileName}`])
    })
  )

  it.effect(
    "a member the record no longer holds reads A former member on the confirm, its line and the take-back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const host = yield* hosted(NobodyStillIn)
      yield* host.record(stagedEvent)
      yield* host.record(confirmedEvent)
      yield* host.record(writtenEvent)
      const takenBack = yield* host.record(takenBackEvent)
      const batch = O.getOrThrow(batchOf(takenBack))
      expect(batch.confirmedByName).toBe(formerMember)
      expect(A.map(takenBack.lines, (line) => line.byName)).toEqual([formerMember])
      expect(O.map(batch.takeBack, (marked) => marked.byName)).toEqual(O.some(formerMember))
    })
  )

  it.effect(
    "a take-back writes who and when, and no count, no line and no outcome until its items are stored",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const host = yield* hosted(EveryoneStillIn)
      yield* host.record(stagedEvent)
      yield* host.record(confirmedEvent)
      const written = yield* host.record(writtenEvent)
      const takenBack = yield* host.record(takenBackEvent)
      const batch = O.getOrThrow(batchOf(takenBack))
      const marked = O.getOrThrow(batch.takeBack)
      expect(marked.by).toBe("ana")
      expect(marked.byName).toBe("Member ana")
      expect(marked.counts).toEqual(O.none())
      // The confirm's own counts, outcomes and line stand as written; the take-back adds none of its own yet.
      expect(batch.counts).toEqual(O.getOrThrow(batchOf(written)).counts)
      expect(outcomesOf(takenBack)).toEqual(outcomesOf(written))
      expect(takenBack.lines).toEqual(written.lines)
    })
  )
})

// -- The store, handed what the saga reports it did ----------------------------------------------------------

const storeAt = DateTime.makeUnsafe(Date.UTC(2026, 10, 30, 12))
const placeOf = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })

/** The store's twin over the staged plan, the import staged and confirmed, then written with `done`. */
const writtenWith = Effect.fnUntraced(function* (
  done: ItemWriteTotals
): Effect.fn.Return<ImportBatchesState, StorageUnavailable, Scope.Scope> {
  const built = yield* Layer.build(importBatchesMemory.pipe(Layer.provideMerge(ConfirmPlanStoreMemory)))
  yield* Context.get(built, ConfirmPlanStore).stage({ organizationId: org, plan: staged })
  const store = Context.get(built, ImportBatchStore)
  yield* store.staged(
    BatchStaged.make({ place: placeOf(1), importId, organizationId: org, fileName: confirmTable.fileName })
  )
  yield* store.confirmed(
    BatchConfirmed.make({
      place: placeOf(2),
      importId,
      organizationId: org,
      plan: planId,
      by: "ana",
      byName: "Ana",
      at: storeAt
    })
  )
  yield* store.written(
    BatchWritten.make({ place: placeOf(3), importId, plan: ConfirmedPlan.make({ id: planId }), at: storeAt, done })
  )
  return yield* Ref.get(Context.get(built, ImportBatchesMemory).ref)
})

describe("ImportBatchStore, from what the saga reports it did", () => {
  it.effect(
    "a row skipped changedSince is not imported, naming its SKU; one skipped alreadyThere is already there; the counts are the saga's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const written = yield* writtenWith(
        ItemWriteTotals.make({
          created: 0,
          updated: 0,
          skipped: [
            ItemWriteSkip.make({ row: rowOf(2), why: "AlreadyThere" }),
            ItemWriteSkip.make({ row: rowOf(3), why: "ChangedSince" })
          ]
        })
      )
      const outcomes = O.getOrThrow(outcomesOf(written))
      expect(A.take(outcomes, 2)).toEqual([
        outcome({ rowNumber: 2, outcome: "Already", reason: OutcomeReason.cases.AlreadyStoredAtWrite.make({}) }),
        outcome({
          rowNumber: 3,
          outcome: "NotImported",
          reason: OutcomeReason.cases.ChangedAfterConfirm.make({ sku: storedBolt })
        })
      ])
      // The outcomes still add up to the file's rows.
      expect(outcomes.length).toBe(fileRows)
      expect(O.getOrThrow(batchOf(written)).counts).toEqual(
        O.some(BatchCounts.make({ created: 0, updated: 0, already: 2, notImported: 2 }))
      )
      // Nothing the confirm wrote, so no value is recorded, and the line says so under the name read at confirm.
      expect(written.changes).toEqual([])
      expect(A.map(written.lines, (line) => [line.byName, line.detail])).toEqual([
        ["Ana", `Created 0 items from ${confirmTable.fileName}`]
      ])
    })
  )

  it.effect(
    "a report of every row written: created and updated as reported, the values of both rows, nothing skipped",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const written = yield* writtenWith(ItemWriteTotals.make({ created: 1, updated: 1, skipped: [] }))
      expect(O.getOrThrow(batchOf(written)).counts).toEqual(
        O.some(BatchCounts.make({ created: 1, updated: 1, already: 1, notImported: 1 }))
      )
      expect(written.changes).toEqual([
        ...changesOf({ status: "Ready", at: storeAt }),
        ...changesOf({ status: "Update", at: storeAt })
      ])
    })
  )

  it("names a skipped row as the contract's row id, a part of 0 meaning none", () => {
    expect(skipKeyOf({ rowNumber: 7, part: 0 })).toBe("row-7")
    expect(skipKeyOf({ rowNumber: 8, part: 2 })).toBe("row-8.2")
  })

  it("reads an event's plan id as a confirm's when it is a confirm id, else as a story's own", () => {
    expect(BatchWritten.planOf(planId)).toEqual(ConfirmedPlan.make({ id: planId }))
    expect(BatchWritten.planOf("plan-of-a-story")).toEqual(StoryPlan.make({ id: "plan-of-a-story" }))
  })
})

/** A press and the moment `seconds` after it. */
const finishedAfter = (seconds: number) => ({ pressedAt: storeAt, at: DateTime.add(storeAt, { seconds }) })

describe("finished late", () => {
  const titlesOf = (seconds: number): ReadonlyArray<string> =>
    A.map(
      confirmLines({ place: placeOf(3), created: 2, updated: 1, fileName: "items.csv", ...finishedAfter(seconds) }),
      (line) => line.action
    )
  const undoOf = (seconds: number) =>
    O.getOrThrow(
      takeBackLine({
        place: placeOf(5),
        removed: 2,
        restored: 0,
        kept: 1,
        fileName: "items.csv",
        ...finishedAfter(seconds)
      })
    )

  it("a confirm more than a minute after its press writes a second line that says so; up to a minute, one", () => {
    expect(titlesOf(59)).toEqual(["ImportedItems"])
    expect(titlesOf(60)).toEqual(["ImportedItems"])
    expect(titlesOf(61)).toEqual(["ImportedItems", "FinishedACutOffImport"])
  })

  it("a late confirm's two lines hold the same counts under ids of their own", () => {
    const lines = confirmLines({
      place: placeOf(3),
      created: 2,
      updated: 1,
      fileName: "items.csv",
      ...finishedAfter(61)
    })
    expect(A.dedupe(A.map(lines, (line) => line.id))).toHaveLength(2)
    expect(A.map(lines, (line) => line.fact)).toEqual([
      O.some(ActivityFact.cases.Imported.make({ created: 2, updated: 1, fileName: "items.csv" })),
      O.some(ActivityFact.cases.FinishedImport.make({ created: 2, updated: 1, fileName: "items.csv" }))
    ])
    expect(A.map(lines, (line) => line.detail)).toEqual([
      "Created 2 items and replaced 1 from items.csv",
      "Same import of items.csv, now finished: created 2 items and replaced 1"
    ])
  })

  it("a take-back writes one line, which says it finished late from the second after the minute", () => {
    expect(undoOf(59).action).toBe("TookBackAnImport")
    expect(undoOf(60).action).toBe("TookBackAnImport")
    expect(undoOf(61).action).toBe("FinishedACutOffTakeBack")
    expect(undoOf(61).fact).toEqual(
      O.some(ActivityFact.cases.FinishedTakeBack.make({ removed: 2, restored: 0, kept: 1, fileName: "items.csv" }))
    )
    expect(undoOf(61).id).toBe(undoOf(59).id)
  })
})

// -- With the saga that writes the items, so the keys it skips rows by are the keys the store reads ---------------

/** The import, its items and its batches, with the saga that writes a confirm's items: `CreateItems` as main runs it. */
class WritingModel extends Domain.Model("WritingModel", {
  aggregates: [Import, Item],
  projections: [ItemRows, ImportBatches],
  sagas: [CreateItems]
}) {}

describe("ImportBatches behind CreateItems", () => {
  it.effect(
    "the rows the saga skips are read by the keys it names them by: one already there, one changed since the confirm",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const memory = yield* Effect.clockWith((clock) =>
        Effect.succeed(InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() }))
      )
      const model = yield* Layer.build(
        WritingModel.layer(Layer.mergeAll(CreateItemsLive, ItemRowsLive, ImportBatchesLive)).pipe(
          Layer.provide(memory.layer),
          Layer.provide(EveryoneStillIn),
          Layer.provideMerge(importBatchesMemory),
          Layer.provideMerge(itemRowsMemory),
          Layer.provideMerge(ConfirmPlanStoreMemory)
        )
      ).pipe(Effect.orDie)
      // The plan has no recorded version for its update row, so the saga skips it changedSince; another import
      // stored the ready row's SKU before, so its create records nothing and the saga skips it alreadyThere.
      yield* Context.get(model, ConfirmPlanStore).stage({ organizationId: org, plan: staged })
      const crate = `${org}/${skuKey({ sku: "AAA-0001" })}`
      yield* Context.get(model, Item)
        .import(
          Item.ref(crate),
          [
            ItemCreated.Event.make({
              organizationId: org,
              createdBy: "dana",
              importId: ImportId.make("00000000-0000-4000-8000-000000000173"),
              confirm: "earlier",
              row: 9,
              part: 0,
              fields: '{"sku":"AAA-0001"}',
              version: "v-other"
            })
          ],
          { commandId: "earlier-import" }
        )
        .pipe(Effect.orDie)
      yield* Context.get(model, Import)
        .import(Import.ref(importId), [stagedEvent, confirmedEvent], { commandId: "confirmed" })
        .pipe(Effect.orDie)
      yield* Context.get(model, CreateItems).start(`${org}/${planId}`, {
        importId,
        organizationId: org,
        confirmId: planId,
        by: "ana"
      })
      const tick = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
      yield* Effect.repeat(tick, { times: 5 })
      const written = yield* Ref.get(Context.get(model, ImportBatchesMemory).ref)
      const outcomes = O.getOrThrow(outcomesOf(written))
      expect(A.take(outcomes, 2)).toEqual([
        outcome({ rowNumber: 2, outcome: "Already", reason: OutcomeReason.cases.AlreadyStoredAtWrite.make({}) }),
        outcome({
          rowNumber: 3,
          outcome: "NotImported",
          reason: OutcomeReason.cases.ChangedAfterConfirm.make({ sku: storedBolt })
        })
      ])
      expect(outcomes.length).toBe(fileRows)
      expect(O.getOrThrow(batchOf(written)).counts).toEqual(
        O.some(BatchCounts.make({ created: 0, updated: 0, already: 2, notImported: 2 }))
      )
    })
  )
})

// -- Through the handler, every input handed twice ------------------------------------------------------------

const importStream = `Import/${importId}`
const at = DateTime.makeUnsafe(Date.UTC(2026, 10, 30))

/** The input the host hands the handler for the import's event at `seq` in its stream. */
const ofImport: {
  (seq: number): (event: ImportBatchesInput["event"]) => ImportBatchesInput
  (event: ImportBatchesInput["event"], seq: number): ImportBatchesInput
} = dual(2, (event: ImportBatchesInput["event"], seq: number): ImportBatchesInput => ({
  key: Import.ref(importId),
  route: undefined,
  source: Import.ref(importId),
  event,
  envelope: {
    id: importId,
    stream: importStream,
    seq,
    at,
    commandId: `command-${seq}`,
    correlationId: `command-${seq}`
  },
  state: undefined,
  position: seq
}))

/**
 * Hands each batch to the handler `ImportBatchesLive` builds over the twins, in order, the plan staged, and answers
 * what the batches' twin holds. The import is read as confirmed.
 */
const handed = Effect.fnUntraced(function* (
  ...batches: ReadonlyArray<ReadonlyArray<ImportBatchesInput>>
): Effect.fn.Return<ImportBatchesState, StorageUnavailable, Scope.Scope> {
  const life = ImportState.Open.make({ organizationId: org, rows: fileRows, columns: columnsByHeading })
  const built = yield* Layer.build(
    ImportBatchesLive.pipe(
      Layer.provide(
        Layer.mock(Import, {
          get: () => Effect.succeed(life),
          schedule: () => Effect.die(Invariant.make({ message: "nothing is scheduled here" }))
        })
      ),
      Layer.provide(EveryoneStillIn),
      Layer.provideMerge(importBatchesMemory),
      Layer.provideMerge(ConfirmPlanStoreMemory)
    )
  )
  yield* Context.get(built, ConfirmPlanStore).stage({ organizationId: org, plan: staged })
  const runtime = yield* Layer.build(RuntimeContext.phantom)
  const projection = Context.get(built, ImportBatches)
  for (const batch of batches) yield* projection.handle(batch).pipe(Effect.provideContext(runtime))
  return yield* Ref.get(Context.get(built, ImportBatchesMemory).ref)
})

describe("ImportBatches, through the handler its Layer builds", () => {
  const stagedInput = ofImport(stagedEvent, 1)
  const confirmedInput = ofImport(confirmedEvent, 2)
  const writtenInput = ofImport(writtenEvent, 3)
  const tookBackInput = ofImport(takenBackEvent, 4)

  it.effect(
    "each event handed twice is written once: one batch, one set of outcomes and values, one line, four marks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const once = yield* handed([stagedInput], [confirmedInput], [writtenInput], [tookBackInput])
      const twice = yield* handed(
        [stagedInput],
        [stagedInput],
        [confirmedInput],
        [confirmedInput],
        [writtenInput],
        [writtenInput],
        [tookBackInput],
        [tookBackInput]
      )
      expect(twice).toEqual(once)
      expect(HashMap.size(twice.batches)).toBe(1)
      expect(O.map(outcomesOf(twice), (rows) => rows.length)).toEqual(O.some(fileRows))
      expect(twice.lines.length).toBe(1)
      expect(HashSet.size(twice.marks)).toBe(4)
      expect(batchOf(twice)).toEqual(
        O.some(
          ImportBatch.make({
            id: planId,
            importId,
            organizationId: org,
            confirmedBy: "ana",
            confirmedByName: "Member ana",
            confirmedAt: at,
            counts: O.some(BatchCounts.make({ created: 1, updated: 1, already: 1, notImported: 1 })),
            takeBack: O.some(
              BatchTakeBack.make({ id: "command-4", change: 2, by: "ana", byName: "Member ana", at, counts: O.none() })
            )
          })
        )
      )
    })
  )
  it.effect(
    "a take-back recorded before its rows were named decodes with none, and one that names none is stored without them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const event = new TestSchema.Asserts(S.fromJsonString(ItemsTakenBack.Event))
      yield* event.decoding().succeedEffect(walkedBefore, walkedEvent)
      yield* event.encoding().succeedEffect(walkedEvent, walkedBefore)
      const walk = yield* S.decodeEffect(S.fromJsonString(TakeBackWalk))(walkedBefore)
      expect(walk.undoneRows).toEqual([])
      const step = yield* S.decodeEffect(S.fromJsonString(TakeBackStep))(removalBefore)
      expect(step.named).toBe(false)
      yield* new TestSchema.Asserts(S.fromJsonString(TakeBackStep)).encoding().succeedEffect(step, removalBefore)
    })
  )
  it("a row the walk both undid and kept reads kept; one it only undid reads taken back, whatever it read", () => {
    const row = rowOf(4)
    const found = outcome({ rowNumber: 4, outcome: "Already", reason: "" })
    const keptRows = [ItemKept.make({ row, why: "ReplacedChangedSince" })]
    const read = A.flatMap(
      [
        { keptRows, undoneRows: [row] },
        { keptRows: [], undoneRows: [row] },
        { keptRows: [], undoneRows: [] }
      ],
      (walk) => A.map(afterWalk([found], walk), ({ outcome, reason }) => [outcome, reason])
    )
    expect(read).toEqual([
      ["Already", OutcomeReason.cases.KeptChangedSince.make({ sku: found.sku })],
      ["TakenBack", ""],
      ["Already", ""]
    ])
  })
  it.effect(
    "a row the walk names is stored as taken back though the last confirm found it there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const named = ItemsTakenBack.Event.make(Struct.assign(walkedEvent, { undoneRows: [rowOf(4)] }))
      const stored = yield* handed(
        [stagedInput],
        [confirmedInput],
        [writtenInput],
        [tookBackInput],
        [ofImport(named, 5)]
      )
      expect(
        O.map(
          outcomesOf(stored),
          A.map(({ outcome }) => outcome)
        )
      ).toEqual(O.some(["TakenBack", "Updated", "TakenBack", "NotImported"]))
    })
  )
  it("a row a take-back kept says why in his words: the SKU had changed since, so it was kept", () => {
    expect(keptChangedSince("HB-8")).toBe("HB-8 had changed since, so it was kept")
  })
  it.effect(
    "the walk of a take-back handed twice is written once: one count, the kept row named, the rest taken back, one line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const walkedInput = ofImport(walkedEvent, 5)
      const before = [[stagedInput], [confirmedInput], [writtenInput], [tookBackInput]] as const
      const once = yield* handed(...before, [walkedInput])
      const twice = yield* handed(...before, [walkedInput], [walkedInput])
      expect(twice).toEqual(once)
      expect(HashSet.size(twice.marks)).toBe(5)
      expect(O.flatMap(batchOf(twice), (batch) => O.flatMap(batch.takeBack, (takeBack) => takeBack.counts))).toEqual(
        O.some(TakeBackCounts.make({ removed: 1, restored: 0, kept: 1 }))
      )
      expect(
        O.map(outcomesOf(twice), (rows) =>
          A.map(A.take(rows, 2), ({ outcome, reason }) => [outcome, englishOutcomeReason(reason)])
        )
      ).toEqual(
        O.some([
          ["TakenBack", ""],
          // His words for a row a take-back kept.
          ["Updated", "AAA-0002 had changed since, so it was kept"]
        ])
      )
      expect(A.map(twice.lines, ({ action, detail }) => [action, detail])).toEqual([
        ["ImportedItems", `Created 1 items and replaced 1 from ${confirmTable.fileName}`],
        ["TookBackAnImport", `${confirmTable.fileName}: removed 1 item, kept 1 that had changed since`]
      ])
    })
  )
})
