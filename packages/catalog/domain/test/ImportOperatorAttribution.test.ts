/**
 * Operator attribution across the catalog model's actor, six activity-emitting import events, both projections
 * (`DraftRows` and `ImportBatches`), `ModelLineStore`, and backwards-compatible decoding when stored events carry no
 * `operator` field.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"

import { UnknownValue } from "@beep/schema/Wire"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { ImportBatchesMemory, importBatchesMemory } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
import { ImportBatchStore } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import { ModelLineStoreMemory } from "@inventory/catalog-domain/Draft/ModelLineStore.memory"
import { ModelLineStore } from "@inventory/catalog-domain/Draft/ModelLineStore.port"
import { BatchConfirmed } from "@inventory/catalog-domain/Draft/values/BatchConfirmed.value"
import { BatchStaged } from "@inventory/catalog-domain/Draft/values/BatchStaged.value"
import { BatchTookBack } from "@inventory/catalog-domain/Draft/values/BatchTookBack.value"
import { BatchWalked } from "@inventory/catalog-domain/Draft/values/BatchWalked.value"
import { BatchWritten } from "@inventory/catalog-domain/Draft/values/BatchWritten.value"
import { DraftWrite } from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as MatchColumn from "@inventory/catalog-domain/Import/commands/MatchColumn.command"
import * as RemoveImport from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import * as ReopenImport from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import * as StageImport from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportRemoved from "@inventory/catalog-domain/Import/events/ImportRemoved.event"
import * as ImportReopened from "@inventory/catalog-domain/Import/events/ImportReopened.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { Digest } from "@inventory/catalog-domain/Import/values/Digest.value"
import { ColumnAt, ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { ItemWriteTotals } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
import { TakeBackWalk } from "@inventory/catalog-domain/Import/values/TakeBackWalk.value"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { ImportLine } from "@inventory/kernel/ImportLine"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import type { DraftRowsInput } from "../src/Draft/DraftRows.projection.ts"
import { writesOf } from "../src/Draft/DraftRows.projection.ts"

const organizationId = OrganizationId.make("org_prairie")
const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c88")
const planId = ConfirmId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c89")
const casey = DisplayName.make("Casey Operator")
const at = DateTime.makeUnsafe("2026-12-12T00:00:00.000Z")

const actorWithOperator = Actor.make({
  organizationId,
  memberId: "mem_dana",
  name: "Dana Whitfield",
  role: "admin",
  agent: O.none(),
  operator: O.some(casey)
})

const decideOne = Effect.fnUntraced(function* <Event, E>(
  decided: Effect.Effect<ReadonlyArray<Event>, E, CurrentActor>
): Effect.fn.Return<Event, E | Cause.NoSuchElementError> {
  const events = yield* Effect.provideService(decided, CurrentActor, actorWithOperator)
  return yield* Effect.fromOption(A.head(events))
}, Effect.orDie)

const operatorOfWrite = (write: O.Option<DraftWrite>): O.Option<DisplayName> =>
  O.flatMap(write, (entry) => O.flatMap(A.head(DraftWrite.linesOf(entry)), (line) => line.operator))

const runOperatorLifecycle = Effect.fnUntraced(function* (): Effect.fn.Return<{
  readonly events: readonly [
    ImportStaged.Event,
    ColumnMatched.Event,
    ImportConfirmed.Event,
    ImportTakenBack.Event,
    ImportReopened.Event,
    ImportRemoved.Event
  ]
  readonly writes: ReadonlyArray<DraftWrite>
}> {
  const initialColumns = yield* ColumnsText.encodeEffect({
    ...fieldColumnsOf([]),
    sku: ColumnAt.make({ index: 0 })
  }).pipe(Effect.orDie)
  const matchedColumns = yield* ColumnsText.encodeEffect({
    ...fieldColumnsOf([]),
    sku: ColumnAt.make({ index: 0 }),
    name: ColumnAt.make({ index: 1 })
  }).pipe(Effect.orDie)

  const unstaged = ImportState.Unstaged.make({})
  const stagedEvent = yield* decideOne(
    StageImport.decide(
      unstaged,
      StageImport.Command.make({ importId, fileName: "items.csv", rows: 1, columns: initialColumns })
    )
  )
  const stagedState = ImportStaged.evolve(unstaged, stagedEvent)

  const matchedEvent = yield* decideOne(
    MatchColumn.decide(stagedState, MatchColumn.Command.make({ importId, opening: 0, saw: 0, columns: matchedColumns }))
  )
  const matchedState = ColumnMatched.evolve(stagedState, matchedEvent)

  const confirmedEvent = yield* decideOne(
    ConfirmImport.decide(
      matchedState,
      ConfirmImport.Command.make({
        importId,
        planId,
        seen: 1,
        planAt: 1,
        shown: Digest.make("same"),
        plan: Digest.make("same"),
        created: 1,
        updated: 0,
        already: 0,
        notImported: 0
      })
    )
  )
  const confirmedState = ItemsWritten.evolve(
    ImportConfirmed.evolve(matchedState, confirmedEvent),
    ItemsWritten.Event.make({ plan: planId, created: 1, updated: 0, skipped: [] })
  )

  const takenBackEvent = yield* decideOne(
    TakeBackImport.decide(confirmedState, TakeBackImport.Command.make({ importId, seen: 2, kept: 0, keptReplaced: 0 }))
  )
  const afterTakeBack = ImportTakenBack.evolve(confirmedState, takenBackEvent)
  const takenBackState = ItemsTakenBack.evolve(
    afterTakeBack,
    ItemsTakenBack.Event.make({
      takeBack: 3,
      removed: 1,
      restored: 0,
      kept: 0,
      keptReplaced: 0,
      keptRows: [],
      by: "mem_dana"
    })
  )

  const reopenedEvent = yield* decideOne(
    ReopenImport.decide(takenBackState, ReopenImport.Command.make({ importId, seen: 3 }))
  )
  const reopenedState = ImportReopened.evolve(takenBackState, reopenedEvent)

  const removedEvent = yield* decideOne(
    RemoveImport.decide(reopenedState, RemoveImport.Command.make({ importId, seen: 4 }))
  )

  const table = StagedTable.make({
    fileName: "items.csv",
    kind: "Csv",
    sheet: O.none(),
    headerRowNumber: 1,
    columns: [
      StagedColumn.make({ index: 0, letter: "A", label: "SKU" }),
      StagedColumn.make({ index: 1, letter: "B", label: "Name" })
    ],
    rows: [
      StagedRow.make({
        rowNumber: 2,
        cells: [
          StagedCell.make({ text: "SKU-0001", shown: O.none() }),
          StagedCell.make({ text: "Bolt", shown: O.none() })
        ]
      })
    ],
    notes: []
  })

  const writes = writesOf({
    organizationId: O.some(organizationId),
    names: { mem_dana: "Dana Whitfield" },
    stored: [],
    compared: { table: O.some(table), storedItems: [], createdIds: [], suggestions: [] },
    batch: A.map(
      [
        { event: stagedEvent, seq: 1, commandId: importId },
        { event: matchedEvent, seq: 2, commandId: "cmd-2" },
        { event: reopenedEvent, seq: 3, commandId: "cmd-3" },
        { event: removedEvent, seq: 4, commandId: "cmd-4" }
      ],
      (entry: {
        readonly event: DraftRowsInput["event"]
        readonly seq: number
        readonly commandId: string
      }): DraftRowsInput => ({
        key: Import.ref(importId),
        route: undefined,
        source: Import.ref(importId),
        event: entry.event,
        envelope: {
          id: importId,
          stream: `Import/${importId}`,
          seq: entry.seq,
          at,
          commandId: entry.commandId,
          correlationId: `corr-${entry.seq}`
        },
        state: undefined,
        position: entry.seq
      })
    )
  })

  return {
    events: [stagedEvent, matchedEvent, confirmedEvent, takenBackEvent, reopenedEvent, removedEvent] as const,
    writes
  }
})

describe("Catalog operator attribution", () => {
  it.effect(
    "decodes stored Actor, import events and ImportLine without an operator field as None, and preserves named operators",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const legacyActor = yield* UnknownValue.FromJson.decodeEffect(
        '{"organizationId":"org_prairie","memberId":"mem_dana","name":"Dana Whitfield","role":"admin"}'
      ).pipe(Effect.flatMap(S.decodeUnknownEffect(Actor)))
      const legacyStaged = yield* UnknownValue.FromJson.decodeEffect(
        '{"_tag":"ImportStaged","organizationId":"org_prairie","fileName":"legacy.csv","rows":1,"columns":"sku=A","by":"mem_dana"}'
      ).pipe(Effect.flatMap(S.decodeUnknownEffect(ImportStaged.Event)))
      const legacyMatched = yield* UnknownValue.FromJson.decodeEffect(
        '{"_tag":"ColumnMatched","change":1,"matching":1,"columns":"sku=B","by":"mem_dana"}'
      ).pipe(Effect.flatMap(S.decodeUnknownEffect(ColumnMatched.Event)))
      const legacyConfirmed = yield* UnknownValue.FromJson.decodeEffect(
        '{"_tag":"ImportConfirmed","change":2,"plan":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c89","created":1,"updated":0,"already":0,"notImported":0,"by":"mem_dana"}'
      ).pipe(Effect.flatMap(S.decodeUnknownEffect(ImportConfirmed.Event)))
      const legacyTakenBack = yield* UnknownValue.FromJson.decodeEffect(
        '{"_tag":"ImportTakenBack","change":3,"removed":1,"kept":0,"restored":0,"keptReplaced":0,"by":"mem_dana"}'
      ).pipe(Effect.flatMap(S.decodeUnknownEffect(ImportTakenBack.Event)))
      const legacyReopened = yield* UnknownValue.FromJson.decodeEffect(
        '{"_tag":"ImportReopened","change":4,"by":"mem_dana"}'
      ).pipe(Effect.flatMap(S.decodeUnknownEffect(ImportReopened.Event)))
      const legacyRemoved = yield* UnknownValue.FromJson.decodeEffect(
        '{"_tag":"ImportRemoved","change":5,"by":"mem_dana"}'
      ).pipe(Effect.flatMap(S.decodeUnknownEffect(ImportRemoved.Event)))
      const legacyLine = yield* S.decodeEffect(ImportLine)({
        id: ActivityId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c90"),
        organizationId,
        actorId: MemberId.make("mem_dana"),
        actorName: DisplayName.make("Dana Whitfield"),
        action: "ImportedItems",
        detail: "Created 1 item from legacy.csv",
        fact: O.none(),
        createdAt: at
      })

      for (const decoded of [
        legacyActor,
        legacyStaged,
        legacyMatched,
        legacyConfirmed,
        legacyTakenBack,
        legacyReopened,
        legacyRemoved,
        legacyLine
      ]) {
        assertNone(decoded.operator)
      }

      const markedActor = yield* UnknownValue.FromJson.decodeEffect(
        '{"organizationId":"org_prairie","memberId":"mem_dana","name":"Dana Whitfield","role":"admin","operator":"Casey Operator"}'
      ).pipe(Effect.flatMap(S.decodeUnknownEffect(Actor)))
      const markedRemoved = yield* UnknownValue.FromJson.decodeEffect(
        '{"_tag":"ImportRemoved","change":5,"by":"mem_dana","operator":"Casey Operator"}'
      ).pipe(Effect.flatMap(S.decodeUnknownEffect(ImportRemoved.Event)))
      const markedLine = yield* S.decodeEffect(ImportLine)({
        id: ActivityId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c90"),
        organizationId,
        actorId: MemberId.make("mem_dana"),
        actorName: DisplayName.make("Dana Whitfield"),
        operator: "Casey Operator",
        action: "ImportedItems",
        detail: "Created 1 item from legacy.csv",
        fact: O.none(),
        createdAt: at
      })

      expect(markedActor.operator).toEqual(O.some(casey))
      expect(markedRemoved.operator).toEqual(O.some(casey))
      expect(markedLine.operator).toEqual(O.some(casey))
    })
  )

  it.effect(
    "records actor.operator across all six activity-emitting import commands and DraftRows writes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { events, writes } = yield* runOperatorLifecycle()
      expect(A.map(events, (emitted) => emitted.operator)).toEqual(A.replicate(O.some(casey), 6))
      expect(operatorOfWrite(O.fromUndefinedOr(writes[0]))).toEqual(O.some(casey))
      expect(
        O.fromUndefinedOr(writes[1]).pipe(
          O.flatMap((write) => A.head(write.matched)),
          O.flatMap((line) => line.operator)
        )
      ).toEqual(O.some(casey))
      expect(operatorOfWrite(O.fromUndefinedOr(writes[2]))).toEqual(O.some(casey))
      expect(operatorOfWrite(O.fromUndefinedOr(writes[3]))).toEqual(O.some(casey))
    })
  )

  it.effect(
    "carries operator through ImportBatchesMemory and ModelLineStoreMemory on confirm and take-back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const built = yield* Layer.build(
        ModelLineStoreMemory.pipe(Layer.provideMerge(importBatchesMemory), Layer.provideMerge(ConfirmPlanStoreMemory))
      )
      const plans = Context.get(built, ConfirmPlanStore)
      const store = Context.get(built, ImportBatchStore)
      const memory = Context.get(built, ImportBatchesMemory)
      const modelLines = Context.get(built, ModelLineStore)
      const place = (seq: number) => InputPlace.make({ stream: `Import/${importId}`, seq })

      yield* plans.stage({
        organizationId,
        plan: StagedConfirmPlan.make({
          commandId: planId,
          seen: 1,
          shown: Digest.make("same"),
          planAt: 1,
          digest: Digest.make("same"),
          plan: ConfirmPlan.make({ draft: importId, rows: [] }),
          replacements: []
        })
      })
      yield* store.staged(BatchStaged.make({ place: place(1), importId, organizationId, fileName: "items.csv" }))
      yield* store.confirmed(
        BatchConfirmed.make({
          place: place(2),
          importId,
          organizationId,
          plan: planId,
          by: "mem_dana",
          byName: "Dana Whitfield",
          at,
          operator: O.some(casey)
        })
      )
      yield* store.written(
        BatchWritten.make({
          place: place(3),
          importId,
          plan: BatchWritten.planOf(planId),
          done: ItemWriteTotals.make({ created: 1, updated: 0, skipped: [] }),
          at
        })
      )
      yield* store.tookBack(
        BatchTookBack.make({
          place: place(4),
          importId,
          takeBack: "undo-1",
          change: 3,
          by: "mem_dana",
          byName: "Dana Whitfield",
          at,
          operator: O.some(casey)
        })
      )
      yield* store.walked(
        BatchWalked.make({
          place: place(5),
          importId,
          change: 3,
          by: "mem_dana",
          byName: "Dana Whitfield",
          at,
          walk: TakeBackWalk.make({ removed: 1, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] })
        })
      )

      const state = yield* Ref.get(memory.ref)
      expect(A.map(state.lines, (line) => [line.action, line.operator])).toEqual([
        ["ImportedItems", O.some(casey)],
        ["TookBackAnImport", O.some(casey)]
      ])
      // ModelLineStoreMemory.recent hides TookBackAnImport while takeBackLineKept is WithTheWrite and maps stored facts to their fact._tag ("Imported"); state.lines proves both lines carry O.some(casey).
      const readLines = yield* modelLines.recent({ organizationId, most: 10 })
      expect(A.map(readLines.lines, (line) => [line.action, line.operator])).toEqual([["Imported", O.some(casey)]])
    })
  )
})
