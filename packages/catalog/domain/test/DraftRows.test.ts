/**
 * `DraftRows` on the draft rows' twin in memory, two ways. Through the handler its Layer builds, with inputs handed in
 * the batches and the orders a host that delivers at least once, one key's inputs as they arrive, may hand them: an
 * act handed twice is written once; a group's rows are written with the group's decision whichever of its two events
 * comes first, and the place waits for both; an undo writes the decision it put back under its maker; a match takes
 * back the parts on the field it moved, the group's included, and names them. And on the memory host, with the
 * review's own commands sent through `CatalogApi`: what a group act's two commits say is what the rows hold once the
 * projection has caught up with each of them. Said plainly: tests of what is written, not a proof; the projection has
 * no rule the prover reads.
 *
 * The one thing not to break: the store is read only through `DraftRowsMemory`, the state the twin keeps, so a check
 * here is of what was stored and never of what the handler meant to store.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { CommandIdReused } from "@alchemy.run/domain/Command"
import type { ConsistencyTimeout } from "@alchemy.run/domain/View"
import { RuntimeContext } from "alchemy/RuntimeContext"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { CatalogApi } from "@inventory/catalog-domain/Catalog.api"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import type { DraftRowsState } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import {
  DraftRowsMemory,
  comparedWith,
  draftRowsMemory,
  writeOnce
} from "@inventory/catalog-domain/Draft/DraftStore.memory"
import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { matchedLineId } from "@inventory/catalog-domain/Draft/ImportActivity.rules"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { DecisionRow } from "@inventory/catalog-domain/Draft/values/DecisionRow.value"
import { DraftActivity } from "@inventory/catalog-domain/Draft/values/DraftActivity.value"
import { DraftMatchActivity } from "@inventory/catalog-domain/Draft/values/DraftMatchActivity.value"
import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { DraftUploadActivity } from "@inventory/catalog-domain/Draft/values/DraftUploadActivity.value"
import { ActedWrite, DraftWrite } from "@inventory/catalog-domain/Draft/values/DraftWrite.value"
import { HistoryRow } from "@inventory/catalog-domain/Draft/values/HistoryRow.value"
import { InputPlace } from "@inventory/catalog-domain/Draft/values/InputPlace.value"
import { Group } from "@inventory/catalog-domain/Group/Group.aggregate"
import * as GroupDecided from "@inventory/catalog-domain/Group/events/GroupDecided.event"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import type { ConfirmedSince, WithdrawnSince } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import type { MatchedSince } from "@inventory/catalog-domain/Import/Import.rejection"
import type { NotOpen } from "@inventory/catalog-domain/Import/Import.rejection"
import type { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import type { AlreadyStaged } from "@inventory/catalog-domain/Import/commands/StageImport.command"
import * as ActCounted from "@inventory/catalog-domain/Import/events/ActCounted.event"
import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
import * as GroupCounted from "@inventory/catalog-domain/Import/events/GroupCounted.event"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportRemoved from "@inventory/catalog-domain/Import/events/ImportRemoved.event"
import * as ImportReopened from "@inventory/catalog-domain/Import/events/ImportReopened.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import { ColumnsText } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { TakenBack } from "@inventory/catalog-domain/Import/values/TakenBack.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { VersionedItem } from "@inventory/catalog-domain/Item/values/VersionedItem.value"
import type { GroupedSince } from "@inventory/catalog-domain/Review/Review.rejection"
import type { UndoneSince } from "@inventory/catalog-domain/Review/Review.rejection"
import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"
import type { StepTaken } from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import type { DecidedSince } from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import type { NoLongerThere } from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import type { PutBackSince } from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { ActivityFact, MatchCount, MatchPart } from "@inventory/kernel/ActivityCatalog"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { DraftRowsInput } from "../src/Draft/DraftRows.projection.ts"
import { DraftRows, DraftRowsLive, writesOf } from "../src/Draft/DraftRows.projection.ts"
import { ImportActs } from "../src/Draft/ImportActs.stream.ts"
import { columnsByHeading, tagsNone, unitCostListPrice } from "./columnTexts.ts"
import { columnsUnder, reviewed, stocked, to } from "./matchedColumns.ts"
import { memoryOnTestClock } from "./memory.ts"
import { EveryoneStillIn, sessionAs } from "./session.ts"
import { stagedTableOf } from "./support.ts"

const id = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
const importStream = `Import/${id}`
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})

// The texts as the screen writes them: a decision's flags, a group's patches and the rows that got each.
const leftOut = '{"out":true}'
const typed = '{"edits":{"name":"Hex bolt M8"}}'
const kept = '{"kept":true}'
const acceptedCost = '{"accepted":["unitCost"]}'
const leaveOutPatch = '[{"kind":"leaveOut"}]'
const acceptCostPatch = '[{"kind":"accept","column":"unitCost","lift":false}]'
const rowsThreeAndFour = '[["row-3","row-4"]]'

const staged = ImportStaged.Event.make({
  organizationId: "org_prairie",
  fileName: "items.csv",
  rows: 20,
  columns: columnsByHeading,
  by: "ana"
})

const counted = (input: {
  readonly change: number
  readonly row: string
  readonly by: string
  readonly flags: string
  readonly holds?: number
  readonly actor?: string
  readonly label?: string
  readonly madeOn?: number
}) => {
  // An act holds its own change, is pressed by whoever made it, is called "Decide" and was made on the staging's
  // matching, unless a case says otherwise.
  const given = {
    label: "Decide",
    holds: input.change,
    actor: input.by,
    madeOn: 0,
    ...input
  }
  return ActCounted.Event.make({
    change: given.change,
    step: `s${given.change}`,
    row: RowId.make(given.row),
    label: given.label,
    holds: given.holds === 0 ? O.none() : O.some(given.holds),
    by: given.by,
    actor: given.actor,
    flags: given.flags,
    madeOn: given.madeOn
  })
}

const groupCounted: {
  (top: number): (change: number) => GroupCounted.Event
  (change: number, top: number): GroupCounted.Event
} = dual(2, (change: number, top: number): GroupCounted.Event =>
  GroupCounted.Event.make({
    change,
    step: "g1",
    rows: 2,
    label: "2 rows",
    by: "ana",
    top
  })
)

const groupDecided = (input: { readonly change: number; readonly patch: string }) =>
  GroupDecided.Event.make({
    importId: id,
    organizationId: "org_prairie",
    change: input.change,
    by: "ana",
    step: "g1",
    patch: input.patch,
    rows: rowsThreeAndFour,
    count: 2,
    madeOn: 0,
    label: "2 rows",
    under: 0
  })

interface TestEnvelope {
  readonly id: ImportId
  readonly stream: string
  readonly seq: number
  readonly at: DateTime.Utc
  readonly commandId: string
  readonly correlationId: string
}

const envelopeAt: {
  (seq: number): (stream: string) => TestEnvelope
  (stream: string, seq: number): TestEnvelope
} = dual(2, (stream: string, seq: number): TestEnvelope => ({
  id,
  stream,
  seq,
  at: DateTime.makeUnsafe(Date.UTC(2026, 10, 29)),
  commandId: `${stream}:${seq}`,
  correlationId: `${stream}:${seq}`
}))

/** The input the host hands the handler for the import's event at `seq` in its stream. */
const ofImport: {
  (seq: number): (event: DraftRowsInput["event"]) => DraftRowsInput
  (event: DraftRowsInput["event"], seq: number): DraftRowsInput
} = dual(2, (event: DraftRowsInput["event"], seq: number): DraftRowsInput => ({
  key: Import.ref(id),
  route: undefined,
  source: Import.ref(id),
  event,
  envelope: envelopeAt(importStream, seq),
  state: undefined,
  position: seq
}))

/** The input for the group g1's own event, routed to its import. */
const ofGroup = (event: DraftRowsInput["event"]): DraftRowsInput => ({
  key: Import.ref(id),
  route: undefined,
  source: Group.ref(`${id}/g1`),
  event,
  envelope: envelopeAt(`Group/${id}/g1`, 1),
  state: undefined,
  position: 1
})

/**
 * Hands each batch to the handler `DraftRowsLive` builds over the twin, in order, the twin first given what `seeded`
 * gives it, and answers what the twin holds. The handler asks for the runtime it runs in and reads nothing of it, so
 * the library's empty one is given.
 */
const handedOverOn =
  (members: Layer.Layer<SessionLookup>) =>
  (seeded: (state: DraftRowsState) => DraftRowsState) =>
  (...batches: ReadonlyArray<ReadonlyArray<DraftRowsInput>>): Effect.Effect<DraftRowsState> =>
    Effect.scoped(
      Effect.gen(function* () {
        const built = yield* Layer.build(
          DraftRowsLive.pipe(
            Layer.provide(Layer.mock(ImportActs, { append: () => Effect.void })),
            Layer.provide(members),
            Layer.provideMerge(draftRowsMemory)
          )
        )
        const runtime = yield* Layer.build(RuntimeContext.phantom)
        const { ref } = Context.get(built, DraftRowsMemory)
        yield* Ref.update(ref, seeded)
        const projection = Context.get(built, DraftRows)
        yield* Effect.forEach(batches, (batch) => projection.handle(batch).pipe(Effect.provideContext(runtime)), {
          concurrency: 1,
          discard: true
        })
        return yield* Ref.get(ref)
      })
    )
/** A handler over the twin, to hand batches to, and what it asked of its store. */
interface Watched {
  readonly projection: DraftRows["Service"]
  readonly handle: (...batches: ReadonlyArray<ReadonlyArray<DraftRowsInput>>) => Effect.Effect<void>
  readonly seen: Effect.Effect<{
    readonly reads: number
    readonly writes: ReadonlyArray<ReadonlyArray<DraftWrite>>
    readonly appended: ReadonlyArray<number>
    readonly state: DraftRowsState
  }>
  readonly seed: (seeded: (state: DraftRowsState) => DraftRowsState) => Effect.Effect<void>
  readonly drafts: DraftStoreShape
}
const changeCounted = (event: DraftRowsInput["event"]): number => ("change" in event ? event.change : 0)
/**
 * The handler `DraftRowsLive` builds over the twin, with what it asked of it: how often an import's facts were read,
 * the writes of each call, and the change each event appended to the acts counted (0 for a group's rows). Its file is
 * read as `given` reads it.
 */
const watchedOver = Effect.fnUntraced(function* (
  given: (store: DraftStoreShape) => Pick<DraftStoreShape, "compared">
): Effect.fn.Return<Watched, never, Scope.Scope> {
  const reads = yield* Ref.make(0)
  const writes = yield* Ref.make<ReadonlyArray<ReadonlyArray<DraftWrite>>>([])
  const appended = yield* Ref.make<ReadonlyArray<number>>([])
  const watching = Layer.effect(
    DraftStore,
    DraftStore.pipe(
      Effect.map((store) => {
        const facts: DraftStoreShape["facts"] = (importId) =>
          Effect.andThen(Ref.update(reads, Num.increment), store.facts(importId))
        const write: DraftStoreShape["write"] = (call) =>
          Effect.andThen(Ref.update(writes, A.append(call)), store.write(call))
        return DraftStore.of(Struct.assign(store, { facts, write, compared: given(store).compared }))
      })
    )
  )
  const built = yield* Layer.build(
    DraftRowsLive.pipe(
      Layer.provide(
        Layer.mock(ImportActs, {
          append: (_, ...events) => Ref.update(appended, A.appendAll(A.map(events, changeCounted)))
        })
      ),
      Layer.provide(EveryoneStillIn),
      Layer.provide(watching),
      Layer.provideMerge(draftRowsMemory)
    )
  )
  const runtime = yield* Layer.build(RuntimeContext.phantom)
  const projection = Context.get(built, DraftRows)
  const handle = (...batches: ReadonlyArray<ReadonlyArray<DraftRowsInput>>): Effect.Effect<void> =>
    Effect.forEach(batches, (batch) => projection.handle(batch).pipe(Effect.provideContext(runtime)), {
      concurrency: 1,
      discard: true
    })
  const seen = Effect.all(
    {
      reads: Ref.get(reads),
      writes: Ref.get(writes),
      appended: Ref.get(appended),
      state: Ref.get(Context.get(built, DraftRowsMemory).ref)
    },
    { concurrency: 1 }
  )
  const { ref } = Context.get(built, DraftRowsMemory)
  const seed = (seeded: (state: DraftRowsState) => DraftRowsState) => Ref.update(ref, seeded)
  return { projection, handle, seen, seed, drafts: Context.get(built, DraftStore) }
})
const watched = watchedOver((store) => store)
/** The member record where everyone is still in, each named "Member <id>". */
const handedOver = handedOverOn(EveryoneStillIn)
/** A member record that holds nobody: everyone who acted has left. */
const NobodyStillIn = Layer.mock(SessionLookup, { memberNow: () => Effect.succeedNone })
const handed = handedOver((state) => state)

const oneRow = stagedTableOf({ fileName: "items.csv", headings: ["SKU"], lines: [{ SKU: "HBM-0008" }] })
const handedWithFile = handedOver((state) =>
  Struct.assign(state, {
    compared: HashMap.set(state.compared, id, { table: oneRow, storedItems: [], createdIds: [], suggestions: [] })
  })
)

const byRow = Order.mapInput(Order.String, (row: DecisionRow) => row.row)
/** The rows the twin holds for the import, in row order. */
const rowsOf = (state: DraftRowsState) =>
  state.decisions.pipe(
    HashMap.get(id),
    O.map((rows) => rows.pipe(HashMap.toValues, A.sort(byRow)))
  )
const rowOf: {
  (row: string): (state: DraftRowsState) => O.Option<DecisionRow>
  (state: DraftRowsState, row: string): O.Option<DecisionRow>
} = dual(2, (state: DraftRowsState, row: string): O.Option<DecisionRow> =>
  state.decisions.pipe(
    HashMap.get(id),
    O.flatMap((rows) => HashMap.get(rows, RowId.make(row)))
  )
)
const historyOf = (state: DraftRowsState) => HashMap.get(state.history, id)
const takenBackOf = (state: DraftRowsState) => HashMap.get(state.takenBack, id)
const placeOf = (state: DraftRowsState) => HashMap.get(state.places, id)

const decisionRow: {
  (flags: Parameters<typeof RowDecision.fromFlags>[0], holds: number, by: string): (row: string) => DecisionRow
  (row: string, flags: Parameters<typeof RowDecision.fromFlags>[0], holds: number, by: string): DecisionRow
} = dual(4, (row: string, flags: Parameters<typeof RowDecision.fromFlags>[0], holds: number, by: string): DecisionRow =>
  DecisionRow.make({
    row: RowId.make(row),
    decision: RowDecision.fromFlags(flags),
    holds,
    by
  })
)

describe("DraftRows, through the handler its Layer builds", () => {
  it.effect(
    "a staging input handed twice writes the draft start and Activity once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const start = ofImport(staged, 1)
      const state = yield* handed([start], [start])
      expect(HashMap.get(state.starts, id)).toMatchObject({
        value: { fileName: "items.csv", organizationId: "org_prairie", needsAtStart: 0 }
      })
      expect(placeOf(state)).toEqual(O.some(DraftPlace.make({ standing: "Open", change: 0 })))
      expect(HashMap.get(state.activity, id)).toEqual(
        O.some([
          DraftUploadActivity.make({
            by: "ana",
            action: "UploadedAFile",
            fact: O.some(ActivityFact.cases.Uploaded.make({ fileName: "items.csv", rows: 20 })),
            detail: "items.csv: 20 rows staged, nothing imported yet"
          })
        ])
      )
      expect(HashSet.size(state.marks)).toBe(1)
    })
  )

  it.effect(
    "a removal handed twice deletes the draft once and leaves one removal line and marker",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const start = ofImport(ImportStaged.Event.make(Struct.assign(staged, { rows: oneRow.rows.length })), 1)
      const act = ofImport(counted({ change: 1, row: "row-2", by: "ana", flags: leftOut }), 2)
      const remove = ofImport(ImportRemoved.Event.make({ change: 2, by: "ben" }), 3)
      const state = yield* handedWithFile([start, act], [remove], [remove])
      expect(HashMap.get(state.starts, id)).toEqual(O.none())
      expect(HashMap.get(state.decisionHistory, id)).toEqual(O.none())
      expect(HashMap.get(state.facts, id)).toEqual(O.none())
      expect(rowsOf(state)).toEqual(O.none())
      expect(historyOf(state)).toEqual(O.none())
      expect(takenBackOf(state)).toEqual(O.none())
      expect(placeOf(state)).toEqual(O.none())
      expect(HashMap.get(state.compared, id)).toEqual(O.none())
      expect(HashMap.get(state.activity, id)).toEqual(
        O.some([
          DraftUploadActivity.make({
            by: "ana",
            action: "UploadedAFile",
            fact: O.some(ActivityFact.cases.Uploaded.make({ fileName: "items.csv", rows: 1 })),
            detail: "items.csv: 1 rows staged, nothing imported yet"
          }),
          DraftActivity.make({
            by: "ben",
            action: "RemovedAnImport",
            fact: O.some(ActivityFact.cases.RemovedOpen.make({ fileName: "items.csv", rows: 1 })),
            detail: "items.csv: 1 row, nothing had been imported"
          })
        ])
      )
      expect(state.marks).toEqual(
        HashSet.fromIterable(A.map([1, 2, 3], (seq) => InputPlace.make({ stream: importStream, seq })))
      )
    })
  )

  it.effect(
    "a group's rows that come after the removal are read as after it, in the removal's own batch too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const inputs = [
        ofImport(staged, 1),
        ofImport(counted({ change: 1, row: "row-2", by: "ana", flags: leftOut }), 2),
        ofImport(groupCounted(2, 2), 3),
        ofImport(ImportRemoved.Event.make({ change: 3, by: "ben" }), 4),
        ofGroup(groupDecided({ change: 2, patch: leaveOutPatch }))
      ]
      const oneByOne = yield* handedWithFile(...A.map(inputs, A.of))
      const together = yield* handedWithFile(inputs)
      expect(together).toEqual(oneByOne)
      expect(HashMap.get(together.decisionHistory, id)).toEqual(O.some([]))
    })
  )

  const confirm = (input: { readonly change: number; readonly created: number }) =>
    ImportConfirmed.Event.make({
      ...input,
      plan: `confirm-${input.change}`,
      updated: 0,
      already: 1 - input.created,
      notImported: 0,
      by: "ana"
    })
  const takeBack = (input: { readonly change: number; readonly removed: number }) =>
    ImportTakenBack.Event.make({ ...input, kept: 0, restored: 0, keptReplaced: 0, by: "ana" })
  const reopened = (change: number) => ImportReopened.Event.make({ change, by: "ana" })
  const nothing = "items.csv: 1 row, nothing had been imported"
  const takenBack = "items.csv: 1 row, every item it created had been taken back"
  it.effect.each([
    { why: "its confirm wrote nothing", acts: [confirm({ change: 1, created: 0 }), reopened(2)], says: nothing },
    {
      why: "it was taken back, then opened again",
      acts: [confirm({ change: 1, created: 1 }), takeBack({ change: 2, removed: 1 }), reopened(3)],
      says: takenBack
    },
    {
      why: "it was taken back while it was open",
      acts: [confirm({ change: 1, created: 1 }), reopened(2), takeBack({ change: 3, removed: 1 })],
      says: takenBack
    },
    {
      why: "it was taken back, and a later confirm wrote nothing",
      acts: [
        confirm({ change: 1, created: 1 }),
        takeBack({ change: 2, removed: 1 }),
        reopened(3),
        confirm({ change: 4, created: 0 }),
        reopened(5)
      ],
      says: takenBack
    }
  ])(
    "the line of a removed import says what became of its items: $why",
    Effect.fnUntraced(function* ({ acts, says }): Effect.fn.Return<void> {
      const start = ofImport(ImportStaged.Event.make(Struct.assign(staged, { rows: oneRow.rows.length })), 1)
      const before = A.map(acts, (act, at) => ofImport(act, at + 2))
      const remove = ofImport(ImportRemoved.Event.make({ change: acts.length + 1, by: "ben" }), acts.length + 2)
      const state = yield* handedWithFile([start, ...before], [remove])
      const line = state.activity.pipe(HashMap.get(id), O.flatMap(A.last))
      expect(O.map(line, ({ detail }) => detail)).toEqual(O.some(says))
    })
  )

  it.effect(
    "a reopen handed twice records one reopen line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const start = ofImport(ImportStaged.Event.make(Struct.assign(staged, { rows: oneRow.rows.length })), 1)
      const confirmed = ofImport(
        ImportConfirmed.Event.make({
          change: 1,
          plan: "confirm-1",
          created: 1,
          updated: 0,
          already: 0,
          notImported: 0,
          by: "ana"
        }),
        2
      )
      const reopen = ofImport(ImportReopened.Event.make({ change: 2, by: "ben" }), 3)
      const state = yield* handedWithFile([start, confirmed, reopen], [reopen])
      expect(placeOf(state)).toEqual(O.some(DraftPlace.make({ change: 2, standing: "Open" })))
      expect(HashMap.get(state.activity, id)).toEqual(
        O.some([
          DraftUploadActivity.make({
            by: "ana",
            action: "UploadedAFile",
            fact: O.some(ActivityFact.cases.Uploaded.make({ fileName: "items.csv", rows: 1 })),
            detail: "items.csv: 1 rows staged, nothing imported yet"
          }),
          DraftActivity.make({
            by: "ben",
            action: "ReopenedAnImport",
            fact: O.some(ActivityFact.cases.ReopenedForRows.make({ fileName: "items.csv" })),
            detail: "items.csv: to fix the rows that were not imported"
          })
        ])
      )
    })
  )

  it.effect(
    "an act handed twice writes one decision row, one history row and one marker",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const act = ofImport(counted({ change: 1, row: "row-12", by: "ana", flags: leftOut }), 2)
      const state = yield* handed([ofImport(staged, 1), act], [act], [ofImport(staged, 1), act])
      expect(rowsOf(state)).toEqual(O.some([decisionRow("row-12", { out: true }, 1, "ana")]))
      expect(O.map(historyOf(state), (rows) => rows.length)).toEqual(O.some(1))
      // The staging's mark and the act's: one each, however many times either was handed.
      expect(HashSet.size(state.marks)).toBe(2)
      expect(HashSet.has(state.marks, InputPlace.make({ stream: importStream, seq: 2 }))).toBe(true)
      // The facts the act added are written once.
      expect(O.map(HashMap.get(state.facts, id), (facts) => facts.length)).toEqual(O.some(4))
    })
  )

  it.effect(
    "an act whose flags do not read is kept as it came and read as not made, and the batch goes on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // Replay an event stored before the command decoded its flags.
      const unread = ofImport(counted({ change: 1, row: "row-12", by: "ana", flags: "B" }), 2)
      const after = ofImport(counted({ change: 2, row: "row-7", by: "ana", flags: leftOut }), 3)
      const state = yield* handed([ofImport(staged, 1), unread, after])
      expect(rowOf(state, "row-12")).toEqual(O.none())
      expect(rowOf(state, "row-7")).toEqual(O.some(decisionRow("row-7", { out: true }, 2, "ana")))
      expect(
        O.map(
          historyOf(state),
          A.map((row) => row.flags)
        )
      ).toEqual(O.some(["B", leftOut]))
      expect(HashSet.size(state.marks)).toBe(3)
      expect(placeOf(state)).toEqual(O.some(DraftPlace.make({ change: 2, standing: "Open" })))
    })
  )

  describe("a backlog of one import's inputs", () => {
    const act: {
      (row: string, by: string): (change: number) => DraftRowsInput
      (change: number, row: string, by: string): DraftRowsInput
    } = dual(3, (change: number, row: string, by: string) =>
      ofImport(counted({ change, row, by, flags: leftOut }), change + 1)
    )
    // The staging and 120 decisions, each of its own row.
    const backlog = [ofImport(staged, 1), ...A.makeBy(120, (at) => act(at + 1, `row-${at + 2}`, "ana"))]

    it.effect(
      "handed as many at a time as the projection asks for, the import is read a few times, not once a decision",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
        const { projection, handle, seen } = yield* watched
        const { size } = yield* Effect.fromOption(O.fromUndefinedOr(projection.options.batch)).pipe(Effect.orDie)
        yield* handle(...A.chunksOf(backlog, size))
        const { reads, writes, state } = yield* seen
        expect(O.map(rowsOf(state), (rows) => rows.length)).toEqual(O.some(120))
        expect(reads).toBeLessThanOrEqual(5)
        // The staging by itself: the acts after it are read against the file it brought.
        expect(O.map(A.head(writes), (call) => A.map(call, (write) => write.place.seq))).toEqual(O.some([1]))
        // The rows and the whole review history are written once a call, by its last write, not once an input.
        expect(
          A.map(
            writes,
            (call) =>
              A.filter(call, (write) => O.isSome(write.decisionHistory) || A.isReadonlyArrayNonEmpty(write.decisions))
                .length
          )
        ).toEqual(A.map(writes, () => 1))
      }, Effect.scoped)
    )

    it.effect(
      "handed again whole after a run that was cut off, only what was not written is read and written, and every act is appended",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
        const { handle, seen } = yield* watched
        yield* handle(A.take(backlog, 41))
        const cut = yield* seen
        yield* handle(A.take(backlog, 41), A.drop(backlog, 41))
        const again = yield* seen
        expect(again.reads - cut.reads).toBe(1)
        expect(A.map(A.flatten(A.drop(again.writes, cut.writes.length)), (write) => write.place.seq)).toEqual(
          A.makeBy(80, (at) => at + 42)
        )
        expect(O.map(rowsOf(again.state), (rows) => rows.length)).toEqual(O.some(120))
        // The 40 acts of the run that was cut off, then all 120.
        expect(again.appended).toEqual([...A.range(1, 40), ...A.range(1, 120)])
      }, Effect.scoped)
    )

    it.effect(
      "an act held twice by one batch is written once, and the review history is written with it",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const one = act(1, "row-2", "ana")
        const once = yield* handed([ofImport(staged, 1), one])
        const twice = yield* handed([ofImport(staged, 1), one, one])
        expect(twice).toEqual(once)
        expect(O.map(HashMap.get(twice.decisionHistory, id), (steps) => steps.length)).toEqual(O.some(1))
      })
    )
  })

  describe("a group act's two events, in either order", () => {
    const counts = ofImport(groupCounted(2, 2), 3)
    const rows = ofGroup(groupDecided({ change: 2, patch: leaveOutPatch }))
    // Row 3 took Dana's typed name at change 1; Ana's group at change 2 leaves rows 3 and 4 out.
    const before = [ofImport(staged, 1), ofImport(counted({ change: 1, row: "row-3", by: "dana", flags: typed }), 2)]
    const expected = [
      decisionRow("row-3", { out: true, edits: { name: "Hex bolt M8" } }, 2, "ana"),
      decisionRow("row-4", { out: true }, 2, "ana")
    ]

    it.effect(
      "the import's count first: the place waits for the group's rows, then both give the group's rows",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const counted = yield* handed(before, [counts])
        expect(placeOf(counted)).toEqual(O.some(DraftPlace.make({ change: 1, standing: "Open" })))
        const both = yield* handed(before, [counts], [rows])
        expect(rowsOf(both)).toEqual(O.some(expected))
        expect(placeOf(both)).toEqual(O.some(DraftPlace.make({ change: 2, standing: "Open" })))
      })
    )

    it.effect(
      "two group acts counted, neither's rows come: the place waits before the earlier, whichever was counted first",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const later = ofImport(groupCounted(3, 2), 4)
        const waiting = O.some(DraftPlace.make({ change: 1, standing: "Open" }))
        const laterFirst = yield* handed(before, [later, counts])
        const earlierFirst = yield* handed(before, [counts, later])
        expect(placeOf(laterFirst)).toEqual(waiting)
        expect(placeOf(earlierFirst)).toEqual(waiting)
      })
    )

    it.effect(
      "the group's rows first: the rows are the group's, and the place waits for the import's count",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const early = yield* handed(before, [rows])
        expect(rowsOf(early)).toEqual(O.some(expected))
        expect(placeOf(early)).toEqual(O.some(DraftPlace.make({ change: 1, standing: "Open" })))
        const both = yield* handed(before, [rows], [counts])
        expect(rowsOf(both)).toEqual(O.some(expected))
        expect(placeOf(both)).toEqual(O.some(DraftPlace.make({ change: 2, standing: "Open" })))
      })
    )

    it.effect(
      "the group's undo before its rows: the rows arrive taken back, and read as before the group",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const undo = ofImport(groupCounted(3, 0), 4)
        const state = yield* handed(before, [counts, undo], [rows])
        expect(rowsOf(state)).toEqual(O.some([decisionRow("row-3", { edits: { name: "Hex bolt M8" } }, 1, "dana")]))
        expect(placeOf(state)).toEqual(O.some(DraftPlace.make({ change: 3, standing: "Open" })))
        const inOrder = yield* handed(before, [counts, rows, undo])
        expect(rowsOf(inOrder)).toEqual(rowsOf(state))
      })
    )
  })

  it.effect(
    "an undo writes the decision it put back, under its maker's id, and the undoer only as who pressed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const state = yield* handed([
        ofImport(staged, 1),
        ofImport(counted({ change: 1, row: "row-12", by: "dana", flags: typed }), 2),
        ofImport(counted({ change: 2, row: "row-12", by: "ana", flags: kept }), 3),
        // Ana takes her keep back: the row holds Dana's change 1 again.
        ofImport(
          counted({
            change: 3,
            row: "row-12",
            by: "dana",
            actor: "ana",
            flags: typed,
            holds: 1,
            label: "undo"
          }),
          4
        )
      ])
      expect(rowOf(state, "row-12")).toEqual(
        O.some(decisionRow("row-12", { edits: { name: "Hex bolt M8" } }, 1, "dana"))
      )
      expect(
        O.map(
          historyOf(state),
          A.map((row) => [row.change, row.holds, row.by, row.actor])
        )
      ).toEqual(
        O.some([
          [1, O.some(1), "dana", "dana"],
          [2, O.some(2), "ana", "ana"],
          [3, O.some(1), "dana", "ana"]
        ])
      )
      expect(O.flatMap(historyOf(state), A.last)).toEqual(
        O.some(
          HistoryRow.make({
            change: 3,
            step: "s3",
            row: RowId.make("row-12"),
            label: "undo",
            holds: O.some(1),
            by: "dana",
            actor: "ana",
            flags: typed,
            madeOn: 0
          })
        )
      )
    })
  )

  describe("groups that overlap, with a row's own decision between two of them", () => {
    // Each act by its change: who made it and the rows it is on. Changes 1, 3, 4 and 7 are a row's own.
    const own = [
      { change: 1, row: "row-3", by: "dana" },
      { change: 3, row: "row-4", by: "dana" },
      { change: 4, row: "row-8", by: "dana" },
      { change: 7, row: "row-6", by: "dana" }
    ]
    const groups = A.make(
      { change: 2, step: "g1", by: "ana", rows: ["row-3", "row-4", "row-5", "row-8"] },
      { change: 5, step: "g2", by: "marcus", rows: ["row-4", "row-5", "row-6"] },
      { change: 6, step: "g3", by: "ana", rows: ["row-5", "row-6", "row-7", "row-8"] }
    )
    type GroupAct = (typeof groups)[number]
    const groupCount = (input: { readonly group: GroupAct; readonly change: number; readonly top: number }) =>
      GroupCounted.Event.make({
        change: input.change,
        step: input.group.step,
        rows: input.group.rows.length,
        label: "Some rows",
        by: input.group.by,
        top: input.top
      })
    const groupRows = (group: GroupAct): DraftRowsInput => ({
      key: Import.ref(id),
      route: undefined,
      source: Group.ref(`${id}/${group.step}`),
      event: GroupDecided.Event.make({
        importId: id,
        organizationId: "org_prairie",
        change: group.change,
        by: group.by,
        step: group.step,
        patch: leaveOutPatch,
        rows: `[["${A.join(group.rows, '","')}"]]`,
        count: group.rows.length,
        madeOn: 0,
        label: "Some rows",
        under: 0
      }),
      envelope: envelopeAt(`Group/${id}/${group.step}`, 1),
      state: undefined,
      position: 1
    })
    const acts = [
      ofImport(staged, 1),
      ...A.map(own, (act) => ofImport(counted(Struct.assign(act, { flags: leftOut })), act.change + 1)),
      ...A.map(groups, (group) =>
        ofImport(groupCount({ group, change: group.change, top: group.change }), group.change + 1)
      )
    ]
    // The groups' own streams arrive latest change first, so the order they are laid in is not the order they came in.
    const theirRows = A.map(A.reverse(groups), groupRows)
    const undoOfLatest = ofImport(groupCount({ group: A.lastNonEmpty(groups), change: 8, top: 5 }), 9)

    const byActChange = Order.mapInput(Order.Number, (act: { readonly change: number }) => act.change)
    /** Who last shaped each row, by looking through every act for every row: the rule as it is said. */
    const plainly = (inForce: ReadonlyArray<GroupAct>) =>
      A.filterMap(["row-3", "row-4", "row-5", "row-6", "row-7", "row-8"], (row) => {
        const mine = A.filter(own, (act) => act.row === row)
        const over = A.filter(inForce, (group) => A.contains(group.rows, row))
        return pipe(
          [...mine, ...over],
          A.sort(byActChange),
          A.last,
          O.map((act) => [row, act.change, act.by] as const),
          Result.fromOption(() => row)
        )
      })
    const shaped = (state: DraftRowsState) =>
      O.map(
        rowsOf(state),
        A.map((row) => [row.row, row.holds, row.by] as const)
      )

    it.effect(
      "each row is held by the latest act in force on it, its own or a group's",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const state = yield* handed(acts, theirRows)
        const expected = [
          ["row-3", 2, "ana"],
          ["row-4", 5, "marcus"],
          ["row-5", 6, "ana"],
          ["row-6", 7, "dana"],
          ["row-7", 6, "ana"],
          ["row-8", 6, "ana"]
        ] as const
        expect(shaped(state)).toEqual(O.some(expected))
        expect(plainly(groups)).toEqual(expected)
      })
    )

    it.effect(
      "the latest group undone gives each row back to the act before it, and a row it alone held to none",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const state = yield* handed(acts, theirRows, [undoOfLatest])
        const expected = [
          ["row-3", 2, "ana"],
          ["row-4", 5, "marcus"],
          ["row-5", 5, "marcus"],
          ["row-6", 7, "dana"],
          ["row-8", 4, "dana"]
        ] as const
        expect(shaped(state)).toEqual(O.some(expected))
        expect(plainly(A.take(groups, 2))).toEqual(expected)
      })
    )
  })

  describe("a match that moves a field", () => {
    // The file the review compares against: the columns `columnTexts.ts` names, unit cost in "unit_cost" and then in
    // "List price".
    const file = {
      table: stagedTableOf({
        fileName: "items.csv",
        headings: ["name", "unit_cost", "sku", "uom", "tags", "List price", "Unit", "UoM", "Unit of measure"],
        lines: []
      }),
      storedItems: [],
      createdIds: [],
      suggestions: []
    }
    const handedFile = handedOver((state) =>
      Struct.assign(state, {
        compared: HashMap.set(state.compared, id, file)
      })
    )
    const before = [
      ofImport(staged, 1),
      // Row 2 accepts its unit cost; Ana's group accepts unit cost on rows 3 and 4, and row 5 is left out.
      ofImport(counted({ change: 1, row: "row-2", by: "dana", flags: acceptedCost }), 2),
      ofImport(counted({ change: 2, row: "row-5", by: "dana", flags: leftOut }), 3),
      ofImport(groupCounted(3, 3), 4)
    ]
    const group = ofGroup(groupDecided({ change: 3, patch: acceptCostPatch }))
    const match = ofImport(
      ColumnMatched.Event.make({
        change: 4,
        matching: 1,
        columns: unitCostListPrice,
        by: "ana"
      }),
      5
    )
    const named = [
      TakenBack.make({
        rowId: "row-2",
        field: "unitCost",
        kind: "Accept",
        matching: 1,
        group: O.none()
      }),
      TakenBack.make({
        rowId: "row-3",
        field: "unitCost",
        kind: "Accept",
        matching: 1,
        group: O.some(3)
      }),
      TakenBack.make({
        rowId: "row-4",
        field: "unitCost",
        kind: "Accept",
        matching: 1,
        group: O.some(3)
      })
    ]
    const byPart = A.sort(Order.mapInput(Order.String, (part: TakenBack) => part.rowId))

    it.effect(
      "takes back the parts on it, the group's included, and names them; the rest stands",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const state = yield* handedFile([...before, group], [match])
        expect(O.map(takenBackOf(state), byPart)).toEqual(O.some(named))
        expect(rowOf(state, "row-2")).toEqual(O.some(decisionRow("row-2", {}, 1, "dana")))
        // The group's accept is out of force on its rows; a row it named holds nothing else, so it holds none.
        expect(rowOf(state, "row-3")).toEqual(O.none())
        expect(rowOf(state, "row-5")).toEqual(O.some(decisionRow("row-5", { out: true }, 2, "dana")))
        expect(placeOf(state)).toEqual(O.some(DraftPlace.make({ change: 4, standing: "Open" })))
      })
    )

    it.effect(
      "names the same parts when the group's rows arrive after the match",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const early = yield* handedFile(before, [match])
        // The place waits at the group's count, so the match is not read yet.
        expect(takenBackOf(early)).toEqual(O.some([]))
        const state = yield* handedFile(before, [match], [group])
        expect(O.map(takenBackOf(state), byPart)).toEqual(O.some(named))
        expect(rowOf(state, "row-3")).toEqual(O.none())
        expect(placeOf(state)).toEqual(O.some(DraftPlace.make({ change: 4, standing: "Open" })))
      })
    )

    describe("its Matched a column line", () => {
      const linesOf = (state: DraftRowsState) =>
        state.activity.pipe(
          HashMap.get(id),
          O.map((lines) => A.filter(lines, DraftMatchActivity.is))
        )
      const recorded = ofImport(
        ColumnMatched.Event.make({
          change: 4,
          matching: 1,
          columns: unitCostListPrice,
          by: "ana",
          byName: O.some("Ana Lindqvist")
        }),
        5
      )
      const line = (fields: Pick<DraftMatchActivity, "byName" | "detail">) =>
        DraftMatchActivity.make({
          id: O.getOrThrow(matchedLineId({ importId: id, matching: 1 })),
          by: "ana",
          action: "MatchedAColumn",
          fact: O.some(
            ActivityFact.cases.MatchedWithTakeBacks.make({
              parts: [
                MatchPart.cases.Assigned.make({
                  key: "unitCost",
                  field: "Unit cost",
                  letter: "F",
                  heading: "List price",
                  fileName: "items.csv"
                })
              ],
              takeBacks: [MatchCount.cases.Accept.make({ count: 3 })]
            })
          ),
          ...fields
        })

      it.effect(
        "is written once, in the legacy batch's words, with the name the match recorded and what it took back",
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const state = yield* handedFile([...before, group], [recorded])
          expect(linesOf(state)).toEqual(
            O.some([
              line({
                byName: "Ana Lindqvist",
                detail: 'Unit cost reads column F "List price" in items.csv; took back 3 accepted proposals'
              })
            ])
          )
        })
      )

      it.effect(
        "waits for the group's rows, then counts what the match took back of them",
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const early = yield* handedFile(before, [recorded])
          expect(linesOf(early)).toEqual(O.some([]))
          const state = yield* handedFile(before, [recorded], [group])
          expect(
            O.map(
              linesOf(state),
              A.map((one) => one.detail)
            )
          ).toEqual(O.some(['Unit cost reads column F "List price" in items.csv; took back 3 accepted proposals']))
        })
      )

      it.effect(
        "given the same events twice, whole or in parts, writes one line",
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const all = [...before, group, recorded]
          const twice = yield* handedFile(all, all)
          expect(
            O.map(
              linesOf(twice),
              A.map((one) => one.id)
            )
          ).toEqual(O.some([O.getOrThrow(matchedLineId({ importId: id, matching: 1 }))]))
          const inParts = yield* handedFile(before, [recorded], [group], [recorded], [group])
          expect(O.map(linesOf(inParts), (lines) => lines.length)).toEqual(O.some(1))
        })
      )

      it.effect(
        "handed to the store twice, the line is kept once by its key",
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const once = yield* handedFile([...before, group], [recorded])
          const lines = [
            line({
              byName: "Ana Lindqvist",
              detail: 'Unit cost reads column F "List price" in items.csv; took back 3 accepted proposals'
            })
          ]
          expect(linesOf(once)).toEqual(O.some(lines))
          const again = DraftWrite.make({
            importId: id,
            place: InputPlace.make({ stream: importStream, seq: 99 }),
            at: DraftPlace.make({ change: 4, standing: "Open" }),
            kind: ActedWrite.make({}),
            matched: lines,
            facts: [],
            decisions: [],
            cleared: [],
            history: [],
            decisionHistory: O.some([]),
            takenBack: []
          })
          const state = A.reduce([again, again], once, writeOnce)
          expect(O.map(linesOf(state), (kept) => kept.length)).toEqual(O.some(1))
        })
      )

      it.effect(
        "a match with no recorded name says the same sentence, named by the member record, or A former member",
        Effect.fnUntraced(function* (): Effect.fn.Return<void> {
          const detail = 'Unit cost reads column F "List price" in items.csv; took back 3 accepted proposals'
          const nameless = yield* handedFile([...before, group], [match])
          expect(linesOf(nameless)).toEqual(O.some([line({ byName: "Member ana", detail })]))
          const left = yield* handedOverOn(NobodyStillIn)((state) =>
            Struct.assign(state, {
              compared: HashMap.set(state.compared, id, file)
            })
          )([...before, group], [match])
          expect(linesOf(left)).toEqual(O.some([line({ byName: "A former member", detail })]))
          // A recorded name is the line's, whatever the member record says now, even beside one of hers it names.
          const again = ofImport(
            ColumnMatched.Event.make({
              change: 5,
              matching: 2,
              columns: columnsByHeading,
              by: "ana",
              byName: O.some("Ana Lindqvist")
            }),
            6
          )
          const both = yield* handedFile([...before, group], [match, again])
          expect(
            O.map(
              linesOf(both),
              A.map((one) => one.byName)
            )
          ).toEqual(O.some(["Member ana", "Ana Lindqvist"]))
          const clear = ofImport(ColumnMatched.Event.make({ change: 1, matching: 1, columns: tagsNone, by: "ana" }), 2)
          const cleared = yield* handedFile([ofImport(staged, 1), clear])
          expect(
            O.map(
              linesOf(cleared),
              A.map((one) => [one.byName, one.detail] as const)
            )
          ).toEqual(O.some([["Member ana", "Tags: no column, in items.csv"]]))
        })
      )
    })

    it.effect(
      "with the group's undo and a row decided again after it, it leaves the same however the inputs are cut",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const inputs = [
          ...before,
          group,
          match,
          ofImport(counted({ change: 5, row: "row-2", by: "dana", flags: typed, madeOn: 1 }), 6),
          ofImport(groupCounted(6, 0), 7),
          ofImport(counted({ change: 7, row: "row-2", by: "dana", flags: acceptedCost, actor: "ana", holds: 1 }), 8)
        ]
        const oneByOne = yield* handedFile(...A.map(inputs, A.of))
        expect(O.map(takenBackOf(oneByOne), byPart)).toEqual(O.some(named))
        yield* Effect.forEach(
          A.range(2, inputs.length),
          Effect.fnUntraced(function* (size: number): Effect.fn.Return<void> {
            const cut = yield* handedFile(...A.chunksOf(inputs, size))
            expect(cut).toEqual(oneByOne)
          }),
          { concurrency: 1, discard: true }
        )
      })
    )

    it.effect(
      "reads the match against what stood before it, though a row was decided again before the group's rows came",
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        // Dana accepts row 2's unit cost again, on the new matching, while the group's rows are still on their way.
        const again = ofImport(
          counted({
            change: 5,
            row: "row-2",
            by: "dana",
            flags: acceptedCost,
            madeOn: 1
          }),
          6
        )
        const late = yield* handedFile(before, [match, again], [group])
        expect(O.map(takenBackOf(late), byPart)).toEqual(O.some(named))
        const inOrder = yield* handedFile([...before, group, match, again])
        expect(O.map(takenBackOf(inOrder), byPart)).toEqual(O.some(named))
        expect(rowOf(late, "row-2")).toEqual(O.some(decisionRow("row-2", { accepted: ["unitCost"] }, 5, "dana")))
        expect(placeOf(late)).toEqual(O.some(DraftPlace.make({ change: 5, standing: "Open" })))
      })
    )
  })
})

/**
 * The model on a memory host of its own, its projection writing to a twin the test reads, and a client of
 * `CatalogApi` whose every call acts as `ana`. `sent` sends a command and waits until `DraftRows` has handled the
 * events of every commit its receipt names, then answers what the twin holds.
 */
const hosted = Effect.gen(function* () {
  const drafts = yield* Layer.build(draftRowsMemory)
  const memory = yield* memoryOnTestClock
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(suggestionPassTwins),
      Layer.provide(EveryoneStillIn),
      Layer.provide(Layer.succeedContext(drafts)),
      Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory))
    )
  )
  const over = Layer.merge(sessionAs(ana), Layer.succeedContext(model))
  const clients = yield* Layer.build(CatalogApi.layerClientInProcess.pipe(Layer.provide(over)))
  const client = Context.get(clients, CatalogApi.Client)
  const sent = Effect.fn("sent")(function* <E>(
    send: Effect.Effect<
      {
        readonly commits: ReadonlyArray<{
          readonly stream: string
          readonly version: number
        }>
      },
      E
    >
  ): Effect.fn.Return<DraftRowsState, E | ConsistencyTimeout> {
    const receipt = yield* send
    // A decision's receipt names its first stream only as `stream`, and `caughtUp` follows that one: each commit the
    // receipt names is waited for, the group's with the import's.
    yield* Effect.forEach(receipt.commits, (commit) => DraftRows.caughtUp(commit), {
      concurrency: 1,
      discard: true
    }).pipe(Effect.provideContext(model))
    return yield* Ref.get(Context.get(drafts, DraftRowsMemory).ref)
  })
  return { client, sent }
})

/** The items a file's own rows make, each stored at its first version. */
const itemsOfFile = (table: typeof reviewed): ReadonlyArray<VersionedItem> =>
  A.filterMap(
    review({ ...noHistory, formatters: englishReviewFormatters, table, storedItems: [], decisions: {}, choices: [] })
      .rows,
    (row) =>
      O.match(row.item, {
        onNone: () => Result.failVoid,
        onSome: (fields) =>
          Result.succeed(
            VersionedItem.make({
              stored: StoredItem.make(
                Struct.assign(fields, {
                  id: ItemId.make(`00000000-0000-4000-8000-00000000000${row.rowNumber}`),
                  revision: 1,
                  createdAt: DateTime.makeUnsafe(0),
                  createdBy: "Ana"
                })
              ),
              version: O.some("v1")
            })
          )
      })
  )
/** The columns' text of `reviewed` under these picks. */
const columnsWith = (choices: Parameters<typeof columnsUnder>[1]) =>
  O.getOrThrow(ColumnsText.encodeOption(columnsUnder(reviewed, choices)))

describe("DraftRows, while the items its file names are being written", () => {
  const before = itemsOfFile(stocked)
  // Row 6's own item, which the import's confirm creates while the projection goes on.
  const own = A.filter(itemsOfFile(reviewed), ({ stored }) => stored.sku === "CCC-0001")
  const replace = '{"stored":"replace"}'
  const untilConfirmed = [
    ofImport(ImportStaged.Event.make(Struct.assign(staged, { rows: 5, columns: columnsWith([]) })), 1),
    ofImport(counted({ change: 1, row: "row-2", by: "ana", flags: replace }), 2),
    ofImport(counted({ change: 2, row: "row-3", by: "ana", flags: replace }), 3),
    // The code of an item no cell names: it is known by its key alone.
    ofImport(counted({ change: 3, row: "row-4", by: "dana", flags: '{"edits":{"sku":"AAA-0009"}}' }), 4),
    ofImport(
      ImportConfirmed.Event.make({
        change: 4,
        plan: "confirm-1",
        created: 1,
        updated: 2,
        already: 0,
        notImported: 2,
        by: "ana"
      }),
      5
    )
  ]
  const onceWritten = [
    ofImport(
      ImportTakenBack.Event.make({ change: 5, removed: 0, kept: 1, restored: 2, keptReplaced: 0, by: "ana" }),
      6
    ),
    ofImport(ImportReopened.Event.make({ change: 6, by: "ana" }), 7),
    // Row 3's cost then reads as the stored item's, so its Replace has nothing left to replace.
    ofImport(
      ColumnMatched.Event.make({
        change: 7,
        matching: 1,
        columns: columnsWith([to("unitCost", "List cost")]),
        by: "ana"
      }),
      8
    ),
    ofImport(counted({ change: 8, row: "row-6", by: "dana", flags: '{"stored":"keep"}', madeOn: 1 }), 9)
  ]

  /** What the twin holds once each batch was handed with these items stored, compared as D1 does or with all whole. */
  const viewOf = Effect.fnUntraced(function* (input: {
    readonly whole: boolean
    readonly steps: ReadonlyArray<{
      readonly stock: ReadonlyArray<VersionedItem>
      readonly batch: ReadonlyArray<DraftRowsInput>
    }>
  }): Effect.fn.Return<unknown, never, Scope.Scope> {
    const stock = yield* Ref.make<ReadonlyArray<VersionedItem>>([])
    const comparing = Layer.effect(
      DraftStore,
      DraftStore.pipe(
        Effect.map((drafts) => {
          const { compared: split } = comparedWith({ drafts, read: () => Ref.get(stock) })
          const compared: DraftStoreShape["compared"] = (asked) =>
            Effect.zipWith(split(asked), Ref.get(stock), (answer, items) =>
              input.whole
                ? {
                    ...answer,
                    storedItems: A.map(items, ({ stored }) => fieldsOf(stored)),
                    versioned: items,
                    takenKeys: []
                  }
                : answer
            )
          return DraftStore.of(Struct.assign(drafts, { compared }))
        })
      )
    )
    const built = yield* Layer.build(
      DraftRowsLive.pipe(
        Layer.provide(Layer.mock(ImportActs, { append: () => Effect.void })),
        Layer.provide(EveryoneStillIn),
        Layer.provide(comparing),
        Layer.provideMerge(draftRowsMemory)
      )
    )
    const runtime = yield* Layer.build(RuntimeContext.phantom)
    const { ref } = Context.get(built, DraftRowsMemory)
    yield* Ref.update(ref, (state) =>
      Struct.assign(state, {
        compared: HashMap.set(state.compared, id, {
          table: reviewed,
          storedItems: [],
          createdIds: ["row-6"],
          suggestions: []
        })
      })
    )
    yield* Effect.forEach(
      input.steps,
      (step) =>
        Ref.set(stock, step.stock).pipe(
          Effect.andThen(Context.get(built, DraftRows).handle(step.batch)),
          Effect.provideContext(runtime)
        ),
      { concurrency: 1, discard: true }
    )
    const state = yield* Ref.get(ref)
    return {
      rows: rowsOf(state),
      history: historyOf(state),
      decisionHistory: HashMap.get(state.decisionHistory, id),
      facts: HashMap.get(state.facts, id),
      takenBack: takenBackOf(state),
      place: placeOf(state),
      activity: HashMap.get(state.activity, id)
    }
  })
  const unnamed = A.map(before, ({ stored, version }) =>
    VersionedItem.make({
      stored: StoredItem.make(
        Struct.assign(stored, { sku: "AAA-0009", id: ItemId.make("00000000-0000-4000-8000-000000000009") })
      ),
      version
    })
  )
  const already = [...before, ...A.take(unnamed, 1)]
  const live = [
    { stock: already, batch: untilConfirmed },
    { stock: [...already, ...own], batch: onceWritten }
  ]

  it.effect(
    "an item the import itself has written gives what the whole load of the items gives",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const named = yield* viewOf({ whole: false, steps: live })
      expect(named).toMatchObject({
        takenBack: O.some([expect.objectContaining({ rowId: "row-3", kind: "Stored", matching: 1 })])
      })
      const whole = yield* viewOf({ whole: true, steps: live })
      expect(named).toEqual(whole)
    }, Effect.scoped)
  )

  it.effect(
    "built again from its whole history once the items are written, it holds the rows the live one holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const history = [...untilConfirmed, ...onceWritten]
      const again = yield* viewOf({ whole: false, steps: [{ stock: [...already, ...own], batch: history }] })
      const first = yield* viewOf({ whole: false, steps: live })
      expect(again).toEqual(first)
    }, Effect.scoped)
  )
})

describe("DraftRows and the import's file, the largest thing it holds", () => {
  const columnsMoved = columnsWith([to("unitCost", "List cost")])
  const file = {
    table: reviewed,
    storedItems: A.map(itemsOfFile(stocked), ({ stored }) => fieldsOf(stored)),
    createdIds: [],
    suggestions: []
  }
  const withFile = (state: DraftRowsState): DraftRowsState =>
    Struct.assign(state, { compared: HashMap.set(state.compared, id, file) })
  const start = ofImport(ImportStaged.Event.make(Struct.assign(staged, { rows: 5, columns: columnsWith([]) })), 1)
  const groupCount = ofImport(groupCounted(1, 1), 2)
  const groupRows = ofGroup(groupDecided({ change: 1, patch: leaveOutPatch }))
  const groupOver = [groupCount, groupRows]
  const matched = ofImport(
    ColumnMatched.Event.make({ change: 2, matching: 1, columns: columnsMoved, by: "ana", byName: O.some("Ana") }),
    3
  )
  const unreadable = StorageUnavailable.make({ during: "Read" })
  /** The handler over a store that no longer reads the file once `before` is written. */
  const withoutFile = Effect.fnUntraced(function* (
    ...before: ReadonlyArray<ReadonlyArray<DraftRowsInput>>
  ): Effect.fn.Return<Watched, never, Scope.Scope> {
    const lost = yield* Ref.make(false)
    const over = yield* watchedOver((store) => ({
      compared: (asked) =>
        Ref.get(lost).pipe(
          Effect.flatMap((gone): ReturnType<DraftStoreShape["compared"]> =>
            gone ? Effect.fail(unreadable) : store.compared(asked)
          )
        )
    }))
    yield* over.seed(withFile)
    yield* over.handle(...before)
    yield* Ref.set(lost, true)
    return over
  })

  it.effect(
    "writes a choice for a group of rows on the file's one matching while the file cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { handle, seen } = yield* withoutFile([start])
      yield* handle(groupOver, [ofImport(counted({ change: 2, row: "row-2", by: "dana", flags: typed }), 3)])
      const { state } = yield* seen
      expect(rowsOf(state)).toEqual(
        O.some([
          decisionRow("row-2", { edits: { name: "Hex bolt M8" } }, 2, "dana"),
          decisionRow("row-3", { out: true }, 1, "ana"),
          decisionRow("row-4", { out: true }, 1, "ana")
        ])
      )
      expect(placeOf(state)).toEqual(O.some(DraftPlace.make({ change: 2, standing: "Open" })))
    }, Effect.scoped)
  )

  const needing: ReadonlyArray<{
    readonly what: string
    readonly before: ReadonlyArray<ReadonlyArray<DraftRowsInput>>
    readonly batch: ReadonlyArray<DraftRowsInput>
  }> = [
    { what: "a staging", before: [], batch: [start] },
    { what: "a match", before: [[start], groupOver], batch: [matched] },
    {
      what: "an act after a match",
      before: [[start], groupOver, [matched]],
      batch: [ofImport(counted({ change: 3, row: "row-2", by: "dana", flags: typed, madeOn: 1 }), 4)]
    },
    {
      what: "a group's late rows over an earlier match",
      before: [[start], A.of(groupCount), [matched]],
      batch: A.of(groupRows)
    },
    {
      what: "a reopen",
      before: [[start], groupOver],
      batch: [ofImport(ImportReopened.Event.make({ change: 2, by: "ana" }), 3)]
    },
    {
      what: "a removal",
      before: [[start], groupOver],
      batch: [ofImport(ImportRemoved.Event.make({ change: 2, by: "ana" }), 3)]
    }
  ]
  it.effect.each(needing)(
    "still reads the file for $what, and writes nothing while it cannot be read",
    Effect.fnUntraced(function* ({ batch, before }): Effect.fn.Return<void, never, Scope.Scope> {
      const { handle, seen } = yield* withoutFile(...before)
      const { state: held } = yield* seen
      const died = yield* handle(batch).pipe(Effect.catchDefect(Effect.succeed))
      expect(died).toEqual(unreadable)
      const { state } = yield* seen
      expect(state).toEqual(held)
    }, Effect.scoped)
  )

  // What the words of a made-up act stand for in its events; a flags or a columns text need not read.
  const rowOf = { Third: "row-3", Fourth: "row-4" }
  const flagsOf = { Accepted: acceptedCost, Replaced: '{"stored":"replace"}', Typed: typed, Unread: "unread" }
  const columnsOf = {
    Moved: columnsMoved,
    Recoded: columnsWith([to("sku", "Alt code")]),
    Nothing: columnsWith([]),
    Unread: "unread"
  }
  // A made-up history: what each act is, the row and flags it takes, and how it is handed over.
  const Acts = S.Array(
    S.Struct({
      kind: S.Literals(["Own", "Undo", "Match", "Group", "GroupUndo", "Confirm", "TakeBack"]),
      // Few rows, flags and columns, each one a match can take something back from, so a short history often has one.
      row: S.Literals(["Third", "Fourth"]),
      flags: S.Literals(["Accepted", "Replaced", "Typed", "Unread"]),
      patch: S.Literals([acceptCostPatch, leaveOutPatch]),
      columns: S.Literals(["Moved", "Recoded", "Nothing", "Unread"]),
      /** How many acts later a group's rows are handed over. */
      late: S.Int.check(S.isBetween({ minimum: 0, maximum: 3 })),
      /** Whether a new batch begins with it. */
      cut: S.Boolean
    })
  ).check(S.isMinLength(5), S.isMaxLength(12))
  interface Act {
    readonly kind: "Own" | "Undo" | "Match" | "Group" | "GroupUndo" | "Confirm" | "TakeBack"
    readonly row: keyof typeof rowOf
    readonly flags: keyof typeof flagsOf
    readonly patch: string
    readonly columns: keyof typeof columnsOf
    readonly late: number
    readonly cut: boolean
  }
  type Handed = { readonly at: number; readonly input: DraftRowsInput }

  /** The inputs one act brings, each with where in the history it is handed over. */
  const inputsOf =
    (acts: ReadonlyArray<Act>) =>
    (act: Act, index: number): ReadonlyArray<Handed> => {
      const change = index + 1
      const past = A.take(acts, index)
      const madeOn = A.countBy(past, ({ kind }) => kind === "Match")
      const own = (holds: number) =>
        counted({ change, row: rowOf[act.row], by: "dana", flags: flagsOf[act.flags], madeOn, holds })
      const lastGroup = A.reduce(past, change, (last, { kind }, at) => (kind === "Group" ? at + 1 : last))
      const groupStep = (named: { readonly step: string; readonly top: number }) =>
        GroupCounted.Event.make({ change, rows: 2, label: "2 rows", by: "ana", ...named })
      const event: DraftRowsInput["event"] = {
        Own: () => own(change),
        Undo: () => own(0),
        Match: () =>
          ColumnMatched.Event.make({
            change,
            matching: madeOn + 1,
            columns: columnsOf[act.columns],
            by: "ana",
            byName: O.some("Ana")
          }),
        Group: () => groupStep({ step: `g${change}`, top: change }),
        GroupUndo: () => groupStep({ step: `g${lastGroup}`, top: 0 }),
        Confirm: () =>
          ImportConfirmed.Event.make({
            change,
            plan: `confirm-${change}`,
            created: 1,
            updated: 0,
            already: 0,
            notImported: 4,
            by: "ana"
          }),
        TakeBack: () =>
          ImportTakenBack.Event.make({ change, removed: 1, kept: 0, restored: 0, keptReplaced: 0, by: "ana" })
      }[act.kind]()
      const rows: DraftRowsInput = {
        ...ofGroup(
          GroupDecided.Event.make(
            Struct.assign(groupDecided({ change, patch: act.patch }), { step: `g${change}`, madeOn })
          )
        ),
        source: Group.ref(`${id}/g${change}`),
        envelope: envelopeAt(`Group/${id}/g${change}`, 1)
      }
      const counts = { at: index, input: ofImport(event, change + 1) }
      return act.kind === "Group" ? [counts, { at: index + act.late, input: rows }] : [counts]
    }
  const byPlace = Order.mapInput(Order.Number, ({ at }: Handed) => at)
  /** The history as it is handed over: each act's inputs in their order, cut where an act begins a new batch. */
  const batchesOf = (acts: ReadonlyArray<Act>): ReadonlyArray<ReadonlyArray<DraftRowsInput>> => {
    const batchAt = (at: number): string => `${A.countBy(A.take(acts, at + 1), ({ cut }) => cut)}`
    const handedOn = A.sort(A.flatMap(acts, inputsOf(acts)), byPlace)
    // The keys are whole numbers, so the batches come in their order.
    return A.map(
      R.values(A.groupBy(handedOn, ({ at }) => batchAt(at))),
      A.map(({ input }) => input)
    )
  }

  it.effect.prop(
    "writes of any history, however it is cut, what it writes with the file read for every batch",
    [Arbitrary.schema(Acts)],
    Effect.fnUntraced(function* ([acts]): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const { drafts, handle, seed, seen } = yield* watched
      yield* seed(withFile)
      yield* handle([start])
      const compared = yield* drafts.comparedInFull({ importId: id })
      assertSome(compared.table, reviewed)
      yield* Effect.forEach(
        batchesOf(acts),
        Effect.fnUntraced(function* (batch): Effect.fn.Return<void, StorageUnavailable> {
          const stored = yield* drafts.facts(id)
          yield* handle(batch)
          const { writes } = yield* seen
          expect(A.last(writes)).toEqual(
            O.some(writesOf({ organizationId: O.some("org_prairie"), names: {}, stored, compared, batch }))
          )
        }),
        { concurrency: 1, discard: true }
      )
    }, Effect.scoped),
    { arbitrary: { runs: 300 } }
  )
})

describe("DraftRows on the memory host, from the review's own commands", () => {
  it.effect(
    "a row's act and a group act over it: the rows hold the group's decision once both commits are in",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | ConsistencyTimeout
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | ReviewMovedOn
      | GroupedSince
      | DecidedSince
      | PutBackSince
      | NoLongerThere
      | UndoneSince
      | StepTaken
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { client, sent } = yield* hosted
      yield* client.BeginUpload({ uploadId: id, rows: 20, pieces: 1 }).pipe(Effect.orDie)
      yield* sent(
        client
          .StageImport({
            importId: id,
            fileName: "items.csv",
            rows: 20,
            columns: columnsByHeading
          })
          .pipe(Effect.catchTag("NotUploading", Effect.die))
      )
      const afterRow = yield* sent(
        client.DecideRow({
          importId: id,
          row: RowId.make("row-3"),
          step: "s1",
          sawGroup: 0,
          covered: false,
          asItReads: false,
          opening: 0,
          saw: 0,
          sawUndone: 0,
          flags: typed,
          madeOn: 0,
          label: "Decide",
          redoes: O.none(),
          notice: ""
        })
      )
      expect(rowsOf(afterRow)).toEqual(O.some([decisionRow("row-3", { edits: { name: "Hex bolt M8" } }, 1, "ana")]))
      const afterGroup = yield* sent(
        client.DecideGroup({
          importId: id,
          step: "g1",
          opening: 0,
          seen: 1,
          madeOn: 0,
          patch: leaveOutPatch,
          rows: rowsThreeAndFour,
          count: 2,
          label: "2 rows",
          redoes: O.none(),
          notice: ""
        })
      )
      expect(rowsOf(afterGroup)).toEqual(
        O.some([
          decisionRow("row-3", { out: true, edits: { name: "Hex bolt M8" } }, 2, "ana"),
          decisionRow("row-4", { out: true }, 2, "ana")
        ])
      )
      expect(placeOf(afterGroup)).toEqual(O.some(DraftPlace.make({ change: 2, standing: "Open" })))
      expect(O.map(historyOf(afterGroup), (rows) => rows.length)).toEqual(O.some(1))
    }, Effect.scoped)
  )
})
