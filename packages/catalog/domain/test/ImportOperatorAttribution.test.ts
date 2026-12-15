/**
 * Operator attribution across the catalog model's actor, six activity-emitting import events, both projections
 * (`DraftRows` and `ImportBatches`), `ModelLineStore`, and backwards-compatible decoding when stored events carry no
 * `operator` field (`""` -> `O.none()` at the projection boundary).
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

import * as Decision from "@alchemy.run/domain/Decision"
import { RuntimeContext } from "alchemy/RuntimeContext"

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
import type { ImportBatchesState } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
import { ImportBatchesMemory, importBatchesMemory } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
import { ModelLineStoreMemory } from "@inventory/catalog-domain/Draft/ModelLineStore.memory"
import { ModelLineStore } from "@inventory/catalog-domain/Draft/ModelLineStore.port"
import { DraftWrite } from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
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
import * as UploadState from "@inventory/catalog-domain/Upload/Upload.state"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { ImportLines } from "@inventory/kernel/ImportLine"
import { ImportLine } from "@inventory/kernel/ImportLine"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import type { DraftRowsInput } from "../src/Draft/DraftRows.projection.ts"
import { writesOf } from "../src/Draft/DraftRows.projection.ts"
import type { ImportBatchesInput } from "../src/Draft/ImportBatches.projection.ts"
import { ImportBatches, ImportBatchesLive } from "../src/Draft/ImportBatches.projection.ts"
import { EveryoneStillIn } from "./session.ts"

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
  operator: casey
})

const itemsWrittenEvent = ItemsWritten.Event.make({ plan: planId, created: 1, updated: 0, skipped: [] })
const itemsTakenBackEvent = ItemsTakenBack.Event.make({
  takeBack: 3,
  removed: 1,
  restored: 0,
  kept: 0,
  keptReplaced: 0,
  keptRows: [],
  by: "mem_dana"
})

const decideOne = Effect.fnUntraced(function* <Event, E>(
  decided: Effect.Effect<ReadonlyArray<Event>, E, CurrentActor>
): Effect.fn.Return<Event, E | Cause.NoSuchElementError> {
  const events = yield* Effect.provideService(decided, CurrentActor, actorWithOperator)
  return yield* Effect.fromOption(A.head(events))
}, Effect.orDie)

const operatorOfWrite = (write: O.Option<DraftWrite>): O.Option<DisplayName> =>
  O.flatMap(write, (entry) => O.flatMap(A.head(DraftWrite.linesOf(entry)), (line) => line.operator))

const matchedOperatorOfWrite = (write: O.Option<DraftWrite>): O.Option<DisplayName> =>
  O.flatMap(write, (entry) => O.flatMap(A.head(entry.matched), (line) => line.operator))

const columnFixtures = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly initialColumns: string
    readonly matchedColumns: string
  },
  S.SchemaError
> {
  const initialColumns = yield* ColumnsText.encodeEffect({
    ...fieldColumnsOf([]),
    sku: ColumnAt.make({ index: 0 })
  })
  const matchedColumns = yield* ColumnsText.encodeEffect({
    ...fieldColumnsOf([]),
    sku: ColumnAt.make({ index: 0 }),
    name: ColumnAt.make({ index: 1 })
  })
  return { initialColumns, matchedColumns }
}, Effect.orDie)

const draftWritesForEvents = (events: {
  readonly staged: ImportStaged.Event
  readonly matched: ColumnMatched.Event
  readonly reopened: ImportReopened.Event
  readonly removed: ImportRemoved.Event
}): ReadonlyArray<DraftWrite> => {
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

  return writesOf({
    organizationId: O.some(organizationId),
    names: { mem_dana: "Dana Whitfield" },
    stored: [],
    compared: { table: O.some(table), storedItems: [], createdIds: [], suggestions: [] },
    batch: A.map(
      [
        { event: events.staged, seq: 1, commandId: importId },
        { event: events.matched, seq: 2, commandId: "cmd-2" },
        { event: events.reopened, seq: 3, commandId: "cmd-3" },
        { event: events.removed, seq: 4, commandId: "cmd-4" }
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
}

const projectBatches = Effect.fnUntraced(function* (input: {
  readonly columns: string
  readonly events: ReadonlyArray<ImportBatchesInput["event"]>
}): Effect.fn.Return<
  { readonly state: ImportBatchesState; readonly readLines: ImportLines },
  StorageUnavailable,
  Scope.Scope
> {
  const life = ImportState.Open.make({ organizationId, rows: 1, columns: input.columns })
  const stores = ModelLineStoreMemory.pipe(
    Layer.provideMerge(importBatchesMemory),
    Layer.provideMerge(ConfirmPlanStoreMemory)
  )
  const built = yield* Layer.build(
    ImportBatchesLive.pipe(
      Layer.provide(
        Layer.mock(Import, {
          get: () => Effect.succeed(life),
          schedule: () => Effect.die(Invariant.make({ message: "ImportBatches tests do not schedule" }))
        })
      ),
      Layer.provide(EveryoneStillIn),
      Layer.provideMerge(stores)
    )
  )
  const plans = Context.get(built, ConfirmPlanStore)
  const memory = Context.get(built, ImportBatchesMemory)
  const modelLines = Context.get(built, ModelLineStore)
  const projection = Context.get(built, ImportBatches)
  const runtime = yield* Layer.build(RuntimeContext.phantom)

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

  const batch = A.map(input.events, (event, index): ImportBatchesInput => {
    const seq = index + 1
    return {
      key: Import.ref(importId),
      route: undefined,
      source: Import.ref(importId),
      event,
      envelope: {
        id: importId,
        stream: `Import/${importId}`,
        seq,
        at,
        commandId: `batch-cmd-${seq}`,
        correlationId: `batch-corr-${seq}`
      },
      state: undefined,
      position: seq
    }
  })
  yield* projection.handle(batch).pipe(Effect.provideContext(runtime))

  const state = yield* Ref.get(memory.ref)
  const readLines = yield* modelLines.recent({ organizationId, most: 10 })
  return { state, readLines }
})

const runOperatorLifecycle = Effect.fnUntraced(function* (): Effect.fn.Return<{
  readonly initialColumns: string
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
  const { initialColumns, matchedColumns } = yield* columnFixtures()

  const unstaged = ImportState.Unstaged.make({})
  // A staging is decided across the upload and the import (`Staging`): its `decide` is handed both as it reads them.
  const uploadStream = `Upload/${importId}`
  const lifeStream = `Import/${importId}`
  const staging = yield* StageImport.decide(
    {
      upload: {
        id: importId,
        stream: uploadStream,
        state: UploadState.Uploading.make({
          organizationId: actorWithOperator.organizationId,
          by: actorWithOperator.memberId,
          rows: 1,
          pieces: 1
        }),
        version: 1,
        record: <E>(event: E) => Decision.recorded(uploadStream, event)
      },
      life: {
        id: importId,
        stream: lifeStream,
        state: unstaged,
        version: 0,
        record: <E>(event: E) => Decision.recorded(lifeStream, event)
      }
    },
    StageImport.Command.make({ importId, fileName: "items.csv", rows: 1, columns: initialColumns })
  ).pipe(Effect.provideService(CurrentActor, actorWithOperator), Effect.orDie)
  const stagedEvent = yield* Effect.fromOption(
    A.findFirst(
      A.map(staging, (recorded) => recorded.event),
      ImportStaged.Event.is
    )
  ).pipe(Effect.orDie)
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
  const confirmedState = ItemsWritten.evolve(ImportConfirmed.evolve(matchedState, confirmedEvent), itemsWrittenEvent)

  const takenBackEvent = yield* decideOne(
    TakeBackImport.decide(confirmedState, TakeBackImport.Command.make({ importId, seen: 2, kept: 0, keptReplaced: 0 }))
  )
  const afterTakeBack = ImportTakenBack.evolve(confirmedState, takenBackEvent)
  const takenBackState = ItemsTakenBack.evolve(afterTakeBack, itemsTakenBackEvent)

  const reopenedEvent = yield* decideOne(
    ReopenImport.decide(takenBackState, ReopenImport.Command.make({ importId, seen: 3 }))
  )
  const reopenedState = ImportReopened.evolve(takenBackState, reopenedEvent)

  const removedEvent = yield* decideOne(
    RemoveImport.decide(reopenedState, RemoveImport.Command.make({ importId, seen: 4 }))
  )

  const writes = draftWritesForEvents({
    staged: stagedEvent,
    matched: matchedEvent,
    reopened: reopenedEvent,
    removed: removedEvent
  })

  return {
    initialColumns,
    events: [stagedEvent, matchedEvent, confirmedEvent, takenBackEvent, reopenedEvent, removedEvent] as const,
    writes
  }
})

describe("Catalog operator attribution", () => {
  it.effect(
    "decodes stored Actor and import events without operator as empty text and maps empty text to None at projection boundaries",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | StorageUnavailable, Scope.Scope> {
      const { initialColumns, matchedColumns } = yield* columnFixtures()

      const legacyActor = yield* UnknownValue.FromJson.decodeEffect(
        '{"organizationId":"org_prairie","memberId":"mem_dana","name":"Dana Whitfield","role":"admin"}'
      ).pipe(Effect.flatMap(S.decodeUnknownEffect(Actor)))
      const encodedInitialColumns = yield* UnknownValue.FromJson.encodeEffect(initialColumns)
      const encodedMatchedColumns = yield* UnknownValue.FromJson.encodeEffect(matchedColumns)
      const legacyStaged = yield* UnknownValue.FromJson.decodeEffect(
        `{"_tag":"ImportStaged","organizationId":"org_prairie","fileName":"items.csv","rows":1,"columns":${encodedInitialColumns},"by":"mem_dana"}`
      ).pipe(Effect.flatMap(ImportStaged.Event.decodeUnknownEffect))
      const legacyMatched = yield* UnknownValue.FromJson.decodeEffect(
        `{"_tag":"ColumnMatched","change":1,"matching":1,"columns":${encodedMatchedColumns},"by":"mem_dana"}`
      ).pipe(Effect.flatMap(ColumnMatched.Event.decodeUnknownEffect))
      const legacyConfirmed = yield* UnknownValue.FromJson.decodeEffect(
        '{"_tag":"ImportConfirmed","change":2,"plan":"0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c89","created":1,"updated":0,"already":0,"notImported":0,"by":"mem_dana"}'
      ).pipe(Effect.flatMap(ImportConfirmed.Event.decodeUnknownEffect))
      const legacyTakenBack = yield* UnknownValue.FromJson.decodeEffect(
        '{"_tag":"ImportTakenBack","change":3,"removed":1,"kept":0,"restored":0,"keptReplaced":0,"by":"mem_dana"}'
      ).pipe(Effect.flatMap(ImportTakenBack.Event.decodeUnknownEffect))
      const legacyReopened = yield* UnknownValue.FromJson.decodeEffect(
        '{"_tag":"ImportReopened","change":4,"by":"mem_dana"}'
      ).pipe(Effect.flatMap(ImportReopened.Event.decodeUnknownEffect))
      const legacyRemoved = yield* UnknownValue.FromJson.decodeEffect(
        '{"_tag":"ImportRemoved","change":5,"by":"mem_dana"}'
      ).pipe(Effect.flatMap(ImportRemoved.Event.decodeUnknownEffect))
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
        legacyRemoved
      ]) {
        expect(decoded.operator).toBe("")
      }
      assertNone(legacyLine.operator)

      const legacyWrites = draftWritesForEvents({
        staged: legacyStaged,
        matched: legacyMatched,
        reopened: legacyReopened,
        removed: legacyRemoved
      })
      O.fromUndefinedOr(legacyWrites[0]).pipe(operatorOfWrite, assertNone)
      O.fromUndefinedOr(legacyWrites[1]).pipe(matchedOperatorOfWrite, assertNone)
      O.fromUndefinedOr(legacyWrites[2]).pipe(operatorOfWrite, assertNone)
      O.fromUndefinedOr(legacyWrites[3]).pipe(operatorOfWrite, assertNone)

      const legacyBatches = yield* projectBatches({
        columns: initialColumns,
        events: [legacyStaged, legacyConfirmed, itemsWrittenEvent, legacyTakenBack, itemsTakenBackEvent]
      })
      expect(A.map(legacyBatches.state.lines, (line) => [line.action, line.operator])).toEqual([
        ["ImportedItems", O.none()],
        ["TookBackAnImport", O.none()]
      ])
      expect(A.map(legacyBatches.readLines.lines, (line) => [line.action, line.operator])).toEqual([
        ["Imported", O.none()]
      ])

      const markedActor = yield* UnknownValue.FromJson.decodeEffect(
        '{"organizationId":"org_prairie","memberId":"mem_dana","name":"Dana Whitfield","role":"admin","operator":"Casey Operator"}'
      ).pipe(Effect.flatMap(S.decodeUnknownEffect(Actor)))
      const markedRemoved = yield* UnknownValue.FromJson.decodeEffect(
        '{"_tag":"ImportRemoved","change":5,"by":"mem_dana","operator":"Casey Operator"}'
      ).pipe(Effect.flatMap(ImportRemoved.Event.decodeUnknownEffect))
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

      expect(markedActor.operator).toBe(casey)
      expect(markedRemoved.operator).toBe(casey)
      expect(markedLine.operator).toEqual(O.some(casey))
    })
  )

  it.effect(
    "records actor.operator across all six activity-emitting import commands and DraftRows writes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { events, writes } = yield* runOperatorLifecycle()
      expect(A.map(events, (emitted) => emitted.operator)).toEqual(A.replicate(casey, 6))
      expect(operatorOfWrite(O.fromUndefinedOr(writes[0]))).toEqual(O.some(casey))
      expect(matchedOperatorOfWrite(O.fromUndefinedOr(writes[1]))).toEqual(O.some(casey))
      expect(operatorOfWrite(O.fromUndefinedOr(writes[2]))).toEqual(O.some(casey))
      expect(operatorOfWrite(O.fromUndefinedOr(writes[3]))).toEqual(O.some(casey))
    })
  )

  it.effect(
    "carries operator through ImportBatchesLive, ImportBatchesMemory and ModelLineStoreMemory on confirm and take-back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const { initialColumns, events } = yield* runOperatorLifecycle()
      const [stagedEvent, , confirmedEvent, takenBackEvent] = events
      const { state, readLines } = yield* projectBatches({
        columns: initialColumns,
        events: [stagedEvent, confirmedEvent, itemsWrittenEvent, takenBackEvent, itemsTakenBackEvent]
      })

      expect(A.map(state.lines, (line) => [line.action, line.operator])).toEqual([
        ["ImportedItems", O.some(casey)],
        ["TookBackAnImport", O.some(casey)]
      ])
      // ModelLineStoreMemory.recent hides TookBackAnImport while takeBackLineKept is WithTheWrite and maps stored facts to their fact._tag ("Imported"); state.lines proves both lines carry O.some(casey).
      expect(A.map(readLines.lines, (line) => [line.action, line.operator])).toEqual([["Imported", O.some(casey)]])
    })
  )
})
