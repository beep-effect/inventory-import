/**
 * The ImportBatches port on fresh local D1, held to its memory twin: one table of cases over the plan of the messy
 * sample, each write handed to both stores, every case handing writes twice, and what each organization holds
 * afterwards read from each and compared, with the Result step's reads (`ImportResultStore`) over each store's
 * tables. The one thing not to break: a write handed again, at once or after later writes, changes nothing on either
 * store, and one organization's reads never return another's import.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import * as English from "@beep/locale/English"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { StoredJsonChange } from "@inventory/catalog-contract/Import/values/Change.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import type { ImportBatchesState } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
import { ImportBatchesMemory, importBatchesMemory } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
import type { ImportBatchStoreShape } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import { ImportBatchStore } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import { skipKeyOf } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
import { ImportResultStoreMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { BatchChange } from "@inventory/catalog-domain/Draft/values/BatchChange.value"
import { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
import { BatchAction, BatchLine } from "@inventory/catalog-domain/Draft/values/BatchLine.value"
import { BatchOutcome } from "@inventory/catalog-domain/Draft/values/BatchOutcome.value"
import { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
import { BatchTookBack } from "@inventory/catalog-domain/Draft/values/BatchTookBack.value"
import { BatchWalked } from "@inventory/catalog-domain/Draft/values/BatchWalked.value"
import { BatchWritten, ConfirmedPlan } from "@inventory/catalog-domain/Draft/values/BatchWritten.value"
import {
  BatchCounts,
  BatchTakeBack,
  ImportBatch,
  TakeBackCounts
} from "@inventory/catalog-domain/Draft/values/ImportBatch.value"
import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import { StoredEvent } from "@inventory/catalog-domain/Draft/values/StoredEvent.value"
import { NotConfirmedResult, StoredResult } from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import { ItemWriteSkip, ItemWriteTotals } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
import { ItemKept, TakeBackWalk } from "@inventory/catalog-domain/Import/values/TakeBackWalk.value"
import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { ConfirmPlanStoreD1 } from "@inventory/catalog-host/ConfirmPlanStoreD1"
import { ImportBatchStoreD1, StoredOutcome } from "@inventory/catalog-host/ImportBatchStoreD1"
import { ImportResultStoreD1 } from "@inventory/catalog-host/ImportResultStoreD1"
import { ActivityFact, activityActionCode, sayActivity } from "@inventory/kernel/ActivityCatalog"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import messy from "../../public/samples/items_messy.csv?raw"
import { TestDatabase } from "./support/app.ts"
import { stage } from "./support/files.ts"

const prairie = "org_prairie"
const northline = "org_northline"
const confirmedAt = DateTime.makeUnsafe("2026-11-30T12:00:00.000Z")
const writtenAt = DateTime.makeUnsafe("2026-11-30T12:01:00.000Z")
const takenBackAt = DateTime.makeUnsafe("2026-11-30T12:05:00.000Z")
const walkedAt = DateTime.makeUnsafe("2026-11-30T12:06:00.000Z")

/** One import of the case: its organization, its id and its confirm's id, both new to this run. */
type Imported = { readonly organizationId: string; readonly importId: ImportId; readonly plan: ConfirmId }

/** One write handed to a store. */
type Write = (store: ImportBatchStoreShape) => Effect.Effect<void, StorageUnavailable>

/** What one organization holds of the case's imports, on either store, in one order. */
type Held = {
  readonly files: ReadonlyArray<readonly [string, string]>
  readonly batches: ReadonlyArray<ImportBatch>
  readonly outcomes: ReadonlyArray<BatchOutcome>
  readonly changes: ReadonlyArray<BatchChange>
  readonly lines: ReadonlyArray<BatchLine>
  readonly marks: ReadonlyArray<string>
}

const byBatch = Order.mapInput(Order.String, (batch: ImportBatch): string => batch.id)
const byOutcome = Order.combine(
  Order.mapInput(Order.String, (row: BatchOutcome): string => row.importId),
  Order.combine(
    Order.mapInput(Order.Number, (row: BatchOutcome): number => row.rowNumber),
    Order.mapInput(Order.Number, (row: BatchOutcome): number => row.part)
  )
)
const byChange = Order.mapInput(
  Order.String,
  (one: BatchChange): string => `${one.batch}/${one.rowNumber}/${one.part}/${one.change.field}`
)
const byLine = Order.mapInput(Order.String, (line: BatchLine): string => line.id)

/** When a confirm's items were written, and when a take-back's walk ended. */
type Ended = { readonly written: DateTime.Utc; readonly walked: DateTime.Utc }

/** The writes of one import: staged, confirmed, written, taken back and walked, each at its own place. */
const writesEnded = (ended: Ended) => (of: Imported & { readonly fileName: string; readonly after: number }) => {
  const place = (seq: number) => InputPlace.make({ stream: `Import/${of.importId}`, seq: seq + of.after })
  const staged: Write = (store) =>
    store.staged(
      BatchStaged.make({
        place: place(1),
        importId: of.importId,
        organizationId: of.organizationId,
        fileName: of.fileName
      })
    )
  const confirmed: Write = (store) =>
    store.confirmed(
      BatchConfirmed.make({
        place: place(2),
        importId: of.importId,
        organizationId: of.organizationId,
        plan: of.plan,
        by: "mem_dana",
        byName: "Dana Whitfield",
        at: confirmedAt
      })
    )
  const written =
    (done: ItemWriteTotals): Write =>
    (store) =>
      store.written(
        BatchWritten.make({
          place: place(3),
          importId: of.importId,
          plan: ConfirmedPlan.make({ id: of.plan }),
          at: ended.written,
          done
        })
      )
  const tookBack: Write = (store) =>
    store.tookBack(
      BatchTookBack.make({
        place: place(4),
        importId: of.importId,
        takeBack: `take-back-of-${of.importId}`,
        change: 2,
        by: "mem_marcus",
        byName: "Marcus Lee",
        at: takenBackAt
      })
    )
  const walked =
    (walk: TakeBackWalk): Write =>
    (store) =>
      store.walked(
        BatchWalked.make({
          place: place(5),
          importId: of.importId,
          change: 2,
          by: "mem_marcus",
          byName: "Marcus Lee",
          at: ended.walked,
          walk
        })
      )
  return { staged, confirmed, written, tookBack, walked }
}

/** The writes of an import whose items were written, and taken back, a minute after each press. */
const writesOf = writesEnded({ written: writtenAt, walked: walkedAt })

type Case = {
  readonly name: string
  /** The imports of the case, by organization, and the writes handed to each store, in order. */
  readonly writes: (input: {
    readonly ours: Imported
    readonly theirs: Imported
    /** Our import's second confirm, staged under its own command id. */
    readonly again: Imported
    readonly plan: StagedConfirmPlan
  }) => ReadonlyArray<Write>
  /**
   * What is checked beyond the twin's answer, on the D1 store's holdings and what the Result step reads of our import
   * as fixed by a rule (none before its items are written), and its history.
   */
  readonly holds: (held: {
    readonly prairie: Held
    readonly northline: Held
    readonly rows: number
    readonly fixed: O.Option<{ readonly rows: number; readonly cells: number }>
    /** Our import's confirms and take-backs, as the D1 store tells them. */
    readonly history: ReadonlyArray<StoredEvent>
  }) => void
}

/** Everything the saga writes, nothing skipped: the counts are the plan's. */
const allWritten = (plan: StagedConfirmPlan) =>
  ItemWriteTotals.make({
    created: A.filter(plan.plan.rows, PlannedRow.guards.Ready).length,
    updated: A.filter(plan.plan.rows, PlannedRow.guards.Update).length,
    skipped: []
  })

/** The plan's `n`th row that writes an item, from 0. */
const readyAt = (at: { readonly plan: StagedConfirmPlan; readonly n: number }) =>
  O.getOrThrow(A.get(A.filter(at.plan.plan.rows, PlannedRow.guards.Ready), at.n))

/** Each event of a history as its counts and the time they were stored. */
const toldOf = A.map((event: StoredEvent) =>
  StoredEvent.match(event, {
    Confirmed: ({ counts, writtenAt }) => ({ counts, stored: writtenAt }),
    TakenBack: ({ counts, finishedAt }) => ({ counts, stored: finishedAt })
  })
)

/** A confirm and its take-back, each ended `seconds` after its press. */
const endedAfter = (seconds: number): Pick<Case, "writes"> => ({
  writes: ({ ours, plan }) => {
    const ended = {
      written: DateTime.add(confirmedAt, { seconds }),
      walked: DateTime.add(takenBackAt, { seconds })
    }
    const w = writesEnded(ended)({ ...ours, fileName: "items_messy.csv", after: 0 })
    const walk = TakeBackWalk.make({ removed: 155, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] })
    return [w.staged, w.confirmed, w.written(allWritten(plan)), w.tookBack, w.walked(walk)]
  }
})

/** The titles of the lines held, in one order. */
const titlesOf = (held: Held) =>
  A.sort(
    A.map(held.lines, (line) => line.action),
    Order.String
  )

/** When each event of a history was stored, in seconds after its press. */
const storedAfter = A.map((event: StoredEvent) =>
  O.map(
    StoredEvent.match(event, { Confirmed: ({ writtenAt }) => writtenAt, TakenBack: ({ finishedAt }) => finishedAt }),
    (stored) => event.at.pipe(DateTime.distance(stored), Duration.toSeconds)
  )
)

const cases: ReadonlyArray<Case> = [
  {
    name: "a confirm and a take-back that each ended 59 seconds after the press are not said to be late",
    ...endedAfter(59),
    holds: ({ history, prairie: ours }) => {
      expect(titlesOf(ours)).toEqual(["ImportedItems", "TookBackAnImport"])
      expect(storedAfter(history)).toEqual([O.some(59), O.some(59)])
    }
  },
  {
    name: "a confirm and a take-back that each ended 61 seconds after the press are said to be late, once each",
    ...endedAfter(61),
    holds: ({ history, prairie: ours }) => {
      expect(titlesOf(ours)).toEqual(["FinishedACutOffImport", "FinishedACutOffTakeBack", "ImportedItems"])
      // The late line beside the import's own never makes a second confirm of it.
      expect(storedAfter(history)).toEqual([O.some(61), O.some(61)])
    }
  },
  {
    name: "a confirm whose items are being written has no counts and no time in the history",
    writes: ({ ours }) => {
      const w = writesOf({ ...ours, fileName: "items_messy.csv", after: 0 })
      return [w.staged, w.confirmed]
    },
    holds: ({ history }) => {
      expect(toldOf(history)).toEqual([{ counts: O.none(), stored: O.none() }])
    }
  },
  {
    name: "a take-back whose walk is not done has no numbers and no time in the history, beside its confirm's own",
    writes: ({ ours, plan }) => {
      const w = writesOf({ ...ours, fileName: "items_messy.csv", after: 0 })
      return [w.staged, w.confirmed, w.written(allWritten(plan)), w.tookBack]
    },
    holds: ({ history }) => {
      expect(toldOf(history)).toEqual([
        {
          counts: O.some(BatchCounts.make({ created: 155, updated: 0, already: 0, notImported: 45 })),
          stored: O.some(writtenAt)
        },
        { counts: O.none(), stored: O.none() }
      ])
    }
  },
  {
    name: "one take-back of two confirms is one event of the history, with the walk's numbers once",
    writes: ({ ours, again, plan }) => {
      const first = writesOf({ ...ours, fileName: "items_messy.csv", after: 0 })
      const second = writesOf({ ...again, fileName: "items_messy.csv", after: 3 })
      const back = writesOf({ ...ours, fileName: "items_messy.csv", after: 5 })
      const walk = TakeBackWalk.make({ removed: 155, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] })
      return [
        first.staged,
        first.confirmed,
        first.written(allWritten(plan)),
        second.confirmed,
        second.written(ItemWriteTotals.make({ created: 0, updated: 0, skipped: [] })),
        back.tookBack,
        back.walked(walk)
      ]
    },
    holds: ({ history, prairie: ours }) => {
      const whole = TakeBackCounts.make({ removed: 155, restored: 0, kept: 0 })
      // Both confirms hold the walk's whole totals.
      expect(A.map(ours.batches, ({ takeBack }) => O.flatMap(takeBack, ({ counts }) => counts))).toEqual([
        O.some(whole),
        O.some(whole)
      ])
      expect(A.map(history, StoredEvent.guards.TakenBack)).toEqual([false, false, true])
      expect(O.toArray(A.last(toldOf(history)))).toEqual([{ counts: O.some(whole), stored: O.some(walkedAt) }])
    }
  },
  {
    name: "a confirm and its items written, each handed twice, write one batch, one outcome a row and one line",
    writes: ({ ours, plan }) => {
      const w = writesOf({ ...ours, fileName: "items_messy.csv", after: 0 })
      const written = w.written(allWritten(plan))
      return [w.staged, w.confirmed, w.staged, w.confirmed, written, written]
    },
    holds: (held) => {
      expect(held.prairie.outcomes.length).toBe(held.rows)
      expect(A.map(held.prairie.batches, (batch) => batch.counts)).toEqual([
        O.some(BatchCounts.make({ created: 155, updated: 0, already: 0, notImported: 45 }))
      ])
      expect(A.map(held.prairie.lines, (line) => line.detail)).toEqual(["Created 155 items from items_messy.csv"])
      expect(held.prairie.marks.length).toBe(3)
      expect(held.fixed).toEqual(O.some({ rows: 17, cells: 20 }))
      expect(held.northline.batches).toEqual([])
    }
  },
  {
    name: "rows the saga skipped: one already there, one changed since the confirm; the counts are the saga's",
    writes: ({ ours, plan }) => {
      const w = writesOf({ ...ours, fileName: "items_messy.csv", after: 0 })
      const first = readyAt({ plan, n: 0 })
      const second = readyAt({ plan, n: 1 })
      const skipped = [
        ItemWriteSkip.make({ row: skipKeyOf(first), why: "AlreadyThere" }),
        ItemWriteSkip.make({ row: skipKeyOf(second), why: "ChangedSince" })
      ]
      return [w.staged, w.confirmed, w.written(ItemWriteTotals.make({ created: 153, updated: 0, skipped }))]
    },
    holds: (held) => {
      expect(A.map(held.prairie.batches, (batch) => batch.counts)).toEqual([
        O.some(BatchCounts.make({ created: 153, updated: 0, already: 1, notImported: 46 }))
      ])
      expect(held.prairie.outcomes.length).toBe(held.rows)
    }
  },
  {
    name: "a take-back and its walk, each handed twice, and the confirm's write handed again after them, change nothing more",
    writes: ({ ours, plan }) => {
      const w = writesOf({ ...ours, fileName: "items_messy.csv", after: 0 })
      const written = w.written(allWritten(plan))
      const kept = readyAt({ plan, n: 0 })
      const walked = w.walked(
        TakeBackWalk.make({
          removed: 154,
          restored: 0,
          kept: 1,
          keptReplaced: 0,
          keptRows: [ItemKept.make({ row: skipKeyOf(kept), why: "CreatedChangedSince" })]
        })
      )
      return [w.staged, w.confirmed, written, w.tookBack, walked, written, w.tookBack, walked, w.confirmed]
    },
    holds: (held) => {
      const outcomes = held.prairie.outcomes
      expect(A.filter(outcomes, (row) => OutcomeKind.is.TakenBack(row.outcome)).length).toBe(154)
      expect(A.filter(outcomes, (row) => OutcomeKind.is.Created(row.outcome)).length).toBe(1)
      expect(A.map(held.prairie.batches, (batch) => O.flatMap(batch.takeBack, (back) => back.counts))).toEqual([
        O.some(TakeBackCounts.make({ removed: 154, restored: 0, kept: 1 }))
      ])
      expect(
        A.sort(
          A.map(held.prairie.lines, (line) => line.action),
          Order.String
        )
      ).toEqual(["ImportedItems", "TookBackAnImport"])
      expect(held.prairie.marks.length).toBe(5)
    }
  },
  {
    name: "a take-back's walk handed again after the import is confirmed a second time takes none of the second confirm's rows back",
    writes: ({ ours, again, plan }) => {
      const first = writesOf({ ...ours, fileName: "items_messy.csv", after: 0 })
      // The second confirm's events come after the take-back's: from the import's sixth.
      const second = writesOf({ ...again, fileName: "items_messy.csv", after: 5 })
      const walked = first.walked(
        TakeBackWalk.make({ removed: 155, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] })
      )
      return [
        first.staged,
        first.confirmed,
        first.written(allWritten(plan)),
        first.tookBack,
        walked,
        second.confirmed,
        second.written(allWritten(plan)),
        walked
      ]
    },
    holds: (held) => {
      expect(A.filter(held.prairie.outcomes, (row) => OutcomeKind.is.Created(row.outcome)).length).toBe(155)
      // The first confirm is taken back, the second stands.
      expect(
        A.sort(
          A.map(held.prairie.batches, (batch) => O.isSome(batch.takeBack)),
          Order.Boolean
        )
      ).toEqual([false, true])
      expect(held.prairie.lines.length).toBe(3)
      // What the second confirm fixed, as the first did: never the two confirms' changes added up.
      expect(held.fixed).toEqual(O.some({ rows: 17, cells: 20 }))
    }
  },
  {
    name: "one walk of two confirms takes back the rows the first wrote and the second found there, but for one it kept",
    writes: ({ ours, again, plan }) => {
      const first = writesOf({ ...ours, fileName: "items_messy.csv", after: 0 })
      const second = writesOf({ ...again, fileName: "items_messy.csv", after: 5 })
      const ready = A.map(A.filter(plan.plan.rows, PlannedRow.guards.Ready), skipKeyOf)
      const kept = skipKeyOf(readyAt({ plan, n: 0 }))
      const skipped = A.map(ready, (row) => ItemWriteSkip.make({ row, why: "AlreadyThere" }))
      return [
        first.staged,
        first.confirmed,
        first.written(allWritten(plan)),
        second.confirmed,
        second.written(ItemWriteTotals.make({ created: 0, updated: 0, skipped })),
        second.tookBack,
        second.walked(
          TakeBackWalk.make({
            removed: 154,
            restored: 0,
            kept: 1,
            keptReplaced: 0,
            keptRows: [ItemKept.make({ row: kept, why: "CreatedChangedSince" })],
            undoneRows: ready
          })
        )
      ]
    },
    holds: (held) => {
      const count = (kind: OutcomeKind) => A.countBy(held.prairie.outcomes, ({ outcome }) => outcome === kind)
      expect([count("TakenBack"), count("Already"), count("NotImported")]).toEqual([154, 1, 45])
      expect(held.prairie.outcomes.length).toBe(held.rows)
    }
  },
  {
    name: "another organization's import of the same file, taken back, leaves ours as written",
    writes: ({ ours, theirs, plan }) => {
      const a = writesOf({ ...ours, fileName: "items_messy.csv", after: 0 })
      const b = writesOf({ ...theirs, fileName: "items_messy.csv", after: 0 })
      const walk = TakeBackWalk.make({ removed: 155, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] })
      return [
        a.staged,
        b.staged,
        a.confirmed,
        b.confirmed,
        a.written(allWritten(plan)),
        b.written(allWritten(plan)),
        b.tookBack,
        b.walked(walk)
      ]
    },
    holds: (held) => {
      expect(A.filter(held.prairie.outcomes, (row) => OutcomeKind.is.Created(row.outcome)).length).toBe(155)
      expect(A.filter(held.northline.outcomes, (row) => OutcomeKind.is.TakenBack(row.outcome)).length).toBe(155)
      expect(A.map(held.prairie.batches, (batch) => batch.takeBack)).toEqual([O.none()])
    }
  }
]

class StoredBatch extends S.Opaque<StoredBatch, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    importId: ImportId,
    organizationId: S.String,
    confirmedById: S.String,
    confirmedByName: S.String,
    confirmedOperator: S.OptionFromNullOr(S.String),
    confirmedAt: S.DateTimeUtcFromString,
    created: S.OptionFromNullOr(S.Int),
    updated: S.OptionFromNullOr(S.Int),
    already: S.OptionFromNullOr(S.Int),
    notImported: S.OptionFromNullOr(S.Int),
    takeBackId: S.OptionFromNullOr(S.String),
    takeBackChange: S.OptionFromNullOr(S.Int),
    takenBackById: S.OptionFromNullOr(S.String),
    takenBackByName: S.OptionFromNullOr(S.String),
    takenBackOperator: S.OptionFromNullOr(S.String),
    takenBackAt: S.OptionFromNullOr(S.DateTimeUtcFromString),
    removed: S.OptionFromNullOr(S.Int),
    restored: S.OptionFromNullOr(S.Int),
    kept: S.OptionFromNullOr(S.Int)
  }).annotate({ description: "A confirm as importBatchRow stores it" })
) {}

class StoredChange extends S.Opaque<StoredChange, { readonly brand: unique symbol }>()(
  S.Struct({
    importId: ImportId,
    batch: S.String,
    rowNumber: S.Int,
    part: S.Int,
    sku: S.String,
    change: S.fromJsonString(StoredJsonChange),
    decidedByName: S.OptionFromNullOr(S.String),
    at: S.DateTimeUtcFromString
  }).annotate({ description: "A changed value as importChangeRow stores it" })
) {}

class StoredLine extends S.Opaque<StoredLine, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    organizationId: S.String,
    by: S.String,
    byName: S.String,
    operator: S.OptionFromNullOr(S.String),
    press: S.String,
    fact: S.Union([
      ActivityFact.cases.Imported,
      ActivityFact.cases.TookBack,
      ActivityFact.cases.FinishedImport,
      ActivityFact.cases.FinishedTakeBack
    ]).pipe(S.fromJsonString, S.OptionFromNullOr),
    action: S.String,
    detail: S.String,
    at: S.DateTimeUtcFromString
  }).annotate({ description: "A line as importLineRow stores it" })
) {}

class StoredFile extends S.Opaque<StoredFile, { readonly brand: unique symbol }>()(
  S.Struct({ importId: S.String, fileName: S.String }).annotate({ description: "A file as importFileRow stores it" })
) {}

class StoredMark extends S.Opaque<StoredMark, { readonly brand: unique symbol }>()(
  S.Struct({ stream: S.String, seq: S.Int }).annotate({ description: "An ImportBatches marker's place" })
) {}

const batchOf = (row: StoredBatch): ImportBatch =>
  ImportBatch.make({
    id: row.id,
    importId: row.importId,
    organizationId: row.organizationId,
    confirmedBy: row.confirmedById,
    confirmedByName: row.confirmedByName,
    confirmedOperator: row.confirmedOperator,
    confirmedAt: row.confirmedAt,
    counts: O.map(
      O.all({ created: row.created, updated: row.updated, already: row.already, notImported: row.notImported }),
      BatchCounts.make
    ),
    takeBack: O.map(
      O.all({
        id: row.takeBackId,
        change: row.takeBackChange,
        by: row.takenBackById,
        byName: row.takenBackByName,
        at: row.takenBackAt
      }),
      (back) =>
        BatchTakeBack.make({
          ...back,
          operator: row.takenBackOperator,
          counts: O.map(O.all({ removed: row.removed, restored: row.restored, kept: row.kept }), TakeBackCounts.make)
        })
    )
  })

const storeDatabase = Layer.mergeAll(ImportBatchStoreD1, ImportResultStoreD1).pipe(
  Layer.provideMerge(ConfirmPlanStoreD1),
  Layer.provideMerge(TestDatabase)
)

/** What the D1 store holds of `imports` and the lines of `presses`, for one organization. */
const heldOnD1 = Effect.fn("ImportBatchStoreTest.heldOnD1")(function* (of: {
  readonly organizationId: string
  readonly imports: A.NonEmptyReadonlyArray<string>
  readonly presses: A.NonEmptyReadonlyArray<string>
}): Effect.fn.Return<Held, SqlError.SqlError | S.SchemaError, SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const { organizationId, imports, presses } = of
  const files = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: StoredFile,
    execute: () => sql`SELECT importId, fileName FROM importFileRow
      WHERE organizationId = ${organizationId} AND importId IN ${sql.in(imports)} ORDER BY importId`
  })(undefined)
  const batches = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: StoredBatch,
    execute: () => sql`SELECT * FROM importBatchRow
      WHERE organizationId = ${organizationId} AND importId IN ${sql.in(imports)} ORDER BY id`
  })(undefined)
  const outcomes = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: StoredOutcome,
    execute:
      () => sql`SELECT importId, rowNumber, part, sku, name, outcome, reason, reasonFormat, decidedBy FROM importOutcomeRow
      WHERE organizationId = ${organizationId} AND importId IN ${sql.in(imports)}`
  })(undefined)
  const changes = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: StoredChange,
    execute: () => sql`SELECT importId, batch, rowNumber, part, sku, change, decidedByName, at FROM importChangeRow
      WHERE organizationId = ${organizationId} AND importId IN ${sql.in(imports)}`
  })(undefined)
  const stored = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: StoredLine,
    execute:
      () => sql`SELECT id, organizationId, actorId AS "by", actorName AS byName, operator, pressId AS press, action,
        detail, fact, createdAt AS at
      FROM importLineRow WHERE organizationId = ${organizationId} AND pressId IN ${sql.in(presses)}`
  })(undefined)
  const marks = yield* SqlSchema.findAll({
    Request: S.Void,
    Result: StoredMark,
    execute: () => sql`SELECT stream, seq FROM projectionMarker
      WHERE organizationId = ${organizationId} AND projection = 'ImportBatches' AND importId IN ${sql.in(imports)}`
  })(undefined)
  return {
    files: A.map(files, (file) => [file.importId, file.fileName] as const),
    batches: A.sort(A.map(batches, batchOf), byBatch),
    outcomes: A.sort(
      A.map(outcomes, (row) => BatchOutcome.make({ ...row })),
      byOutcome
    ),
    changes: A.sort(
      A.map(changes, (row) => BatchChange.make(Struct.assign(row, {}))),
      byChange
    ),
    lines: A.sort(
      A.map(stored, ({ fact, ...line }) => {
        const words = O.match(fact, {
          onNone: () => ({ action: line.action, detail: line.detail }),
          onSome: (value) => ({ action: activityActionCode(value), detail: sayActivity(English.words)(value).detail })
        })
        assertTrue(BatchAction.is(words.action), "expected a persisted confirm or take-back")
        return BatchLine.make({
          ...line,
          fact,
          detail: words.detail,
          action: words.action
        })
      }),
      byLine
    ),
    marks: A.sort(
      A.map(marks, (mark) => `${mark.stream}:${mark.seq}`),
      Order.String
    )
  }
})

/** What the twin holds of `imports` for one organization, read the same way. */
const heldInMemory = (of: {
  readonly state: ImportBatchesState
  readonly organizationId: string
  readonly imports: ReadonlyArray<string>
}): Held => {
  const { state, organizationId, imports } = of
  const ours = (importId: string) => A.contains(imports, importId)
  const files = state.files.pipe(
    HashMap.values,
    A.fromIterable,
    A.filter((file) => file.organizationId === organizationId && ours(file.importId))
  )
  return {
    files: A.sort(
      A.map(files, (file) => [file.importId, file.fileName] as const),
      Order.mapInput(Order.String, (file: readonly [string, string]) => file[0])
    ),
    batches: A.sort(
      state.batches.pipe(
        HashMap.values,
        A.fromIterable,
        A.filter((batch) => batch.organizationId === organizationId && ours(batch.importId))
      ),
      byBatch
    ),
    outcomes: A.sort(
      A.flatMap(
        state.outcomes.pipe(
          HashMap.toEntries,
          A.filter(([importId]) => ours(importId))
        ),
        ([, rows]): ReadonlyArray<BatchOutcome> => rows
      ),
      byOutcome
    ),
    changes: A.sort(
      A.filter(state.changes, (one) => ours(one.importId)),
      byChange
    ),
    lines: A.sort(
      A.filter(state.lines, (line) => line.organizationId === organizationId),
      byLine
    ),
    marks: state.marks.pipe(
      A.fromIterable,
      A.filter((mark) => A.some(imports, (importId) => mark.stream === `Import/${importId}`)),
      A.map((mark) => `${mark.stream}:${mark.seq}`),
      A.sort(Order.String)
    )
  }
}

layer(storeDatabase)("ImportBatchStore on D1, against its twin", (it) => {
  for (const testCase of cases) {
    it.effect(
      testCase.name,
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        SqlError.SqlError | S.SchemaError | StorageUnavailable,
        Layer.Success<typeof storeDatabase> | Scope.Scope
      > {
        const d1 = yield* ImportBatchStore
        const d1Plans = yield* ConfirmPlanStore
        const d1Results = yield* ImportResultStore
        const memory = yield* Layer.build(
          ImportResultStoreMemory.pipe(
            Layer.provideMerge(importBatchesMemory),
            Layer.provideMerge(ConfirmPlanStoreMemory)
          )
        )
        const twinResults = Context.get(memory, ImportResultStore)
        const twin = Context.get(memory, ImportBatchStore)
        const twinPlans = Context.get(memory, ConfirmPlanStore)
        const { ref } = Context.get(memory, ImportBatchesMemory)
        const fresh = yield* Effect.sync(() => ({
          ours: ImportId.make(SecureRandom.uuidV4Unsafe()),
          theirs: ImportId.make(SecureRandom.uuidV4Unsafe()),
          ourPlan: ConfirmId.make(SecureRandom.uuidV4Unsafe()),
          theirPlan: ConfirmId.make(SecureRandom.uuidV4Unsafe()),
          againPlan: ConfirmId.make(SecureRandom.uuidV4Unsafe())
        }))
        const table = yield* stage(new File([messy], "items_messy.csv"))
        const reviewed = review({
          formatters: englishReviewFormatters,
          ...noHistory,
          table,
          choices: [],
          decisions: {},
          storedItems: []
        })
        const stagedFor: {
          (commandId: ConfirmId): (importId: ImportId) => StagedConfirmPlan
          (importId: ImportId, commandId: ConfirmId): StagedConfirmPlan
        } = dual(2, (importId: ImportId, commandId: ConfirmId): StagedConfirmPlan =>
          StagedConfirmPlan.make({
            commandId,
            seen: 0,
            shown: "screen digest",
            planAt: 0,
            digest: "screen digest",
            plan: confirmPlan({ draft: importId, review: reviewed, authors: {} }),
            replacements: []
          })
        )
        const ours: Imported = { organizationId: prairie, importId: fresh.ours, plan: fresh.ourPlan }
        const theirs: Imported = { organizationId: northline, importId: fresh.theirs, plan: fresh.theirPlan }
        const again: Imported = { ...ours, plan: fresh.againPlan }
        for (const one of [ours, theirs, again]) {
          const plan = stagedFor(one.importId, one.plan)
          yield* d1Plans.stage({ organizationId: one.organizationId, plan })
          yield* twinPlans.stage({ organizationId: one.organizationId, plan })
        }
        const plan = stagedFor(ours.importId, ours.plan)
        for (const write of testCase.writes({ ours, theirs, again, plan })) {
          yield* write(twin)
          yield* write(d1)
        }
        const state = yield* Ref.get(ref)
        const heldBy = Effect.fnUntraced(function* ({
          organizationId,
          importId
        }: Imported): Effect.fn.Return<
          Held,
          SqlError.SqlError | S.SchemaError | StorageUnavailable,
          SqlClient.SqlClient
        > {
          const actual = yield* heldOnD1({
            organizationId,
            imports: [importId],
            presses: [ours.plan, theirs.plan, again.plan, `take-back-of-${importId}`]
          })
          expect(actual).toEqual(heldInMemory({ state, organizationId, imports: [importId] }))
          return actual
        })
        const held = {
          prairie: yield* heldBy(ours),
          northline: yield* heldBy(theirs)
        }
        const oursLatest = yield* d1Results.latest({ importId: ours.importId, organizationId: ours.organizationId })
        const fixed = StoredResult.guards.Written(oursLatest) ? O.some(oursLatest.fixed) : O.none()
        const history = yield* d1Results.history({ importId: ours.importId, organizationId: ours.organizationId })
        testCase.holds({ ...held, rows: plan.plan.rows.length, fixed, history })
        // The Result step's reads over each store's tables, for each import and for a member of the other organization.
        const asks = [ours, theirs, { ...ours, organizationId: northline }, { ...theirs, organizationId: prairie }]
        for (const one of asks) {
          const asked = { importId: one.importId, organizationId: one.organizationId }
          const page = { ...asked, after: undefined, take: 500 }
          const latestOnD1 = yield* d1Results.latest(asked)
          const latestInMemory = yield* twinResults.latest(asked)
          expect(latestOnD1).toEqual(latestInMemory)
          const pageOnD1 = yield* d1Results.outcomes(page)
          const pageInMemory = yield* twinResults.outcomes(page)
          expect(pageOnD1).toEqual(pageInMemory)
          const historyOnD1 = yield* d1Results.history(asked)
          const historyInMemory = yield* twinResults.history(asked)
          expect(historyOnD1).toEqual(historyInMemory)
        }
        const crossLatest = yield* d1Results.latest({ importId: ours.importId, organizationId: northline })
        const crossPage = yield* d1Results.outcomes({
          importId: ours.importId,
          organizationId: northline,
          after: undefined,
          take: 500
        })
        expect(crossLatest).toEqual(NotConfirmedResult.make({}))
        expect(crossPage.entries).toEqual([])
        const crossHistory = yield* d1Results.history({ importId: ours.importId, organizationId: northline })
        expect(crossHistory).toEqual([])
      })
    )
  }

  it.effect(
    "a second line of a press never tells its confirm or its take-back twice in the history",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      SqlError.SqlError | S.SchemaError | StorageUnavailable,
      Layer.Success<typeof storeDatabase> | Scope.Scope
    > {
      const store = yield* ImportBatchStore
      const results = yield* ImportResultStore
      const sql = yield* SqlClient.SqlClient
      const ours: Imported = yield* Effect.sync(() => ({
        organizationId: prairie,
        importId: ImportId.make(SecureRandom.uuidV4Unsafe()),
        plan: ConfirmId.make(SecureRandom.uuidV4Unsafe())
      }))
      const table = yield* stage(new File([messy], "items_messy.csv"))
      const plan = StagedConfirmPlan.make({
        commandId: ours.plan,
        seen: 0,
        shown: "screen digest",
        planAt: 0,
        digest: "screen digest",
        plan: confirmPlan({
          draft: ours.importId,
          review: review({
            formatters: englishReviewFormatters,
            ...noHistory,
            table,
            choices: [],
            decisions: {},
            storedItems: []
          }),
          authors: {}
        }),
        replacements: []
      })
      yield* (yield* ConfirmPlanStore).stage({ organizationId: prairie, plan })
      const w = writesOf({ ...ours, fileName: "items_messy.csv", after: 0 })
      const walk = TakeBackWalk.make({ removed: 155, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] })
      for (const write of [w.staged, w.confirmed, w.written(allWritten(plan)), w.tookBack, w.walked(walk)]) {
        yield* write(store)
      }
      const asked = { importId: ours.importId, organizationId: prairie }
      const before = yield* results.history(asked)
      expect(toldOf(before)).toEqual([
        {
          counts: O.some(BatchCounts.make({ created: 155, updated: 0, already: 0, notImported: 45 })),
          stored: O.some(writtenAt)
        },
        { counts: O.some(TakeBackCounts.make({ removed: 155, restored: 0, kept: 0 })), stored: O.some(walkedAt) }
      ])

      // One later line of each press, of the other side's action.
      const takeBack = `take-back-of-${ours.importId}`
      yield* sql`INSERT INTO importLineRow
        (organizationId, id, actorId, actorName, action, detail, createdAt, pressId)
        SELECT organizationId, 'second-' || id, actorId, actorName,
          CASE action WHEN 'Imported' THEN 'TookBack' ELSE 'Imported' END, detail, '2026-12-01T09:00:00.000Z', pressId
        FROM importLineRow WHERE organizationId = ${prairie} AND pressId IN ${sql.in([ours.plan, takeBack])}`
      const added = yield* sql`SELECT count(*) AS n FROM importLineRow
        WHERE organizationId = ${prairie} AND pressId IN ${sql.in([ours.plan, takeBack])}`
      expect(added).toEqual([{ n: 4 }])
      const after = yield* results.history(asked)
      expect(after).toEqual(before)
    })
  )
})
