/**
 * `ImportHistory` and its writer on a model of their own, in memory, with the import's events recorded on the store
 * and read back in process through the `Session` middleware. A line is written once its numbers are stored: the
 * confirm's when its items are written, the take-back's when its walk is done, each with the name read at the press
 * and the numbers the write and the walk report, which the import's own state holds too. A reopening adds no line.
 * A member of another organization is refused, and so is one removed since. Said plainly: tests of each case, not a
 * proof.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { flow } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import type { ClientOf } from "@alchemy.run/domain/Api"
import * as InMemory from "@alchemy.run/domain/InMemory"
import type { ModelHost } from "@alchemy.run/domain/Platform"
import * as Read from "@alchemy.run/domain/Read"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { formerMember } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportReopened from "@inventory/catalog-domain/Import/events/ImportReopened.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { ItemWriteSkip } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
import { ItemKept } from "@inventory/catalog-domain/Import/values/TakeBackWalk.value"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator, noVerdict } from "@inventory/kernel/SessionLookup"

import {
  ConfirmPressed,
  Confirmed,
  ImportHistory,
  ImportHistoryLive,
  TakeBackPressed,
  TakenBack
} from "../src/Import/ImportHistory.stream.ts"
import { ImportHistoryWriter, ImportHistoryWriterLive } from "../src/Import/ImportHistoryWriter.projection.ts"
import type { ImportEvent } from "../src/Import/events/ImportEvent.union.ts"
import { RowKey } from "../src/values/RowKey.id.ts"
import { columnsByHeading } from "./columnTexts.ts"
import { sessionAs } from "./session.ts"

const org = "org_prairie"
const importId = ImportId.make("00000000-0000-4000-8000-000000000181")
const firstPlan = "00000000-0000-4000-8000-000000000182"
const secondPlan = "00000000-0000-4000-8000-000000000183"

const ana: Actor = Actor.make({ organizationId: org, memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
const priya: Actor = Actor.make({
  organizationId: org,
  memberId: "priya",
  name: "Priya",
  role: "viewer",
  agent: O.none()
})
// An admin of the second organization: a role is no key to another organization's history.
const elena: Actor = Actor.make({
  organizationId: "org_northline",
  memberId: "elena",
  name: "Elena",
  role: "admin",
  agent: O.none()
})

// Same storage name as the next build. This first build cannot have written any history.
class BeforeHistory extends Domain.Model("ImportHistoryModel", { aggregates: [Import] }) {}

/** The model the history is tested on: the import, its history and the history's writer alone. */
class ImportHistoryModel extends Domain.Model("ImportHistoryModel", {
  aggregates: [Import],
  streams: [ImportHistory],
  projections: [ImportHistoryWriter]
}) {}

/** What a member may read of that model: the history. */
class ImportHistoryApi extends Domain.Api("ImportHistoryApi", {
  model: ImportHistoryModel,
  commands: [],
  streams: ["ImportHistory"]
}) {}

type Client = ClientOf<typeof ImportHistoryApi>
type ListError = Effect.Error<ReturnType<Client["ImportHistory"]["list"]>>

interface HistoryHost {
  readonly recordOn: (...events: ReadonlyArray<ImportEvent>) => Effect.Effect<void>
  readonly clientAs: (who: Actor) => Effect.Effect<Client, never, Scope.Scope>
  readonly remove: (who: Actor) => Effect.Effect<void>
  readonly life: Effect.Effect<ImportState.State>
  readonly repeated: Effect.Effect<number>
}

/** The model on a memory host on the test clock, over a member record in which a person can be removed. */
const historyHost = Effect.fnUntraced(function* ({
  redeliver,
  earlier
}: {
  readonly redeliver: boolean
  readonly earlier: ReadonlyArray<ImportEvent>
}): Effect.fn.Return<HistoryHost, never, Scope.Scope> {
  const removed = yield* Ref.make(HashSet.empty<string>())
  const record = Layer.sync(SessionLookup, () => {
    const verdictOf: SessionLookupShape["verdictOf"] = noVerdict
    const memberNow: SessionLookupShape["memberNow"] = (asked) =>
      removed.pipe(
        Ref.get,
        Effect.map((gone) =>
          HashSet.has(gone, asked.id)
            ? O.none()
            : O.some(
                Member.make({
                  id: asked.id,
                  name: `Member ${asked.id}`,
                  role: "viewer",
                  organizationId: asked.organizationId,
                  organizationName: `Organization ${asked.organizationId}`
                })
              )
        )
      )
    const operatorOf: SessionLookupShape["operatorOf"] = noOperator
    return SessionLookup.of({ verdictOf, memberNow, operatorOf })
  })
  const memory = yield* Effect.clockWith((clock) =>
    Effect.succeed(InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() }))
  )
  if (A.isReadonlyArrayNonEmpty(earlier)) {
    // Close the old model before starting its replacement on the same platform.
    yield* Effect.scoped(
      Effect.gen(function* () {
        const before = yield* Layer.build(BeforeHistory.layer(Layer.empty).pipe(Layer.provide(memory.layer)))
        yield* Context.get(before, Import).import(Import.ref(importId), earlier, {
          commandId: "before-history",
          expectedVersion: 0
        })
        yield* memory.control.drain
      })
    ).pipe(Effect.orDie)
    yield* TestClock.adjust("1 day")
  }
  const repeats = yield* Ref.make(0)
  // Retry the accepted batch after the first run has flushed its appends. Calling the handler twice
  // inside a run would allocate two append positions on the same input.
  const deliverAgain = (host: ModelHost): ModelHost => ({
    ...host,
    projection: (projection, kit) =>
      host.projection(projection, {
        ...kit,
        run: (key, batch) =>
          kit
            .run(key, batch)
            .pipe(
              Effect.andThen(kit.run(key, batch)),
              Effect.andThen(Ref.update(repeats, (count) => count + batch.length))
            )
      })
  })
  const handlers = ImportHistoryModel.layer(Layer.mergeAll(ImportHistoryWriterLive, ImportHistoryLive))
  const twice = handlers.pipe(
    Layer.updateService(Domain.Platform, (platform) =>
      Domain.Platform.of({
        ...platform,
        model: flow(platform.model, Effect.map(deliverAgain))
      })
    )
  )
  const model = yield* Layer.build(
    (redeliver ? twice : handlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(record),
      Layer.provide(draftRowsMemory)
    )
  ).pipe(Effect.orDie)
  const imports = Context.get(model, Import)
  yield* memory.control.drain
  const recorded = yield* Ref.make(earlier.length)
  /** Records `events` on the import as decided elsewhere, and hands the writer what they deliver. */
  const recordOn = Effect.fnUntraced(function* (...events: ReadonlyArray<ImportEvent>): Effect.fn.Return<void> {
    // The instance's version is the count of events recorded so far, which each import must name.
    const version = yield* Ref.getAndUpdate(recorded, (count) => count + events.length)
    yield* imports
      .import(Import.ref(importId), events, { commandId: `recorded-${version}`, expectedVersion: version })
      .pipe(Effect.orDie)
    yield* memory.control.drain
  })
  const clientAs = Effect.fnUntraced(function* (who: Actor): Effect.fn.Return<Client, never, Scope.Scope> {
    const over = Layer.merge(sessionAs(who), Layer.succeedContext(model))
    const built = yield* Layer.build(ImportHistoryApi.layerClientInProcess.pipe(Layer.provide(over)))
    return Context.get(built, ImportHistoryApi.Client)
  })
  const remove = (who: Actor) => Ref.update(removed, HashSet.add(who.memberId))
  /** The import as its own events left it: what the model stored. */
  const life = imports.get(Import.ref(importId))
  return { recordOn, clientAs, remove, life, repeated: Ref.get(repeats) }
})

const hosted = historyHost({ redeliver: false, earlier: [] })

const stagedEvent = ImportStaged.Event.make({
  organizationId: org,
  fileName: "items.csv",
  rows: 4,
  columns: columnsByHeading,
  by: "ana"
})
/** A confirm as the review stated it: one created, one replaced, one already there, one left out. */
const confirmedAs = (press: { readonly change: number; readonly plan: string }) =>
  ImportConfirmed.Event.make({ ...press, created: 1, updated: 1, already: 1, notImported: 1, by: "ana" })
const writtenAsStated = ItemsWritten.Event.make({ plan: firstPlan, created: 1, updated: 1, skipped: [] })
// The second write replaced nothing: the stored item had changed since the confirm.
const writtenLess = ItemsWritten.Event.make({
  plan: secondPlan,
  created: 1,
  updated: 0,
  skipped: [ItemWriteSkip.make({ row: RowKey.make("row-3"), why: "ChangedSince" })]
})
// The press counted one replacement to put back; the walk found it changed since and kept it.
const takenBackEvent = ImportTakenBack.Event.make({
  change: 2,
  removed: 1,
  kept: 0,
  restored: 1,
  keptReplaced: 0,
  by: "priya"
})
const walkedEvent = ItemsTakenBack.Event.make({
  takeBack: 2,
  removed: 1,
  restored: 0,
  kept: 0,
  keptReplaced: 1,
  keptRows: [ItemKept.make({ row: RowKey.make("row-3"), why: "ReplacedChangedSince" })],
  by: "priya"
})
const reopenedEvent = ImportReopened.Event.make({ change: 3, by: "ana" })

/** A confirm's line as plain data a test compares. */
const confirmLine = (line: Confirmed) => ({
  organizationId: line.organizationId,
  plan: line.plan,
  by: line.by,
  byName: line.byName,
  at: DateTime.formatIso(line.at),
  created: line.created,
  updated: line.updated,
  already: line.already,
  notImported: line.notImported
})

/** A take-back's line as plain data a test compares. */
const takeBackLine = (line: TakenBack) => ({
  organizationId: line.organizationId,
  change: line.change,
  by: line.by,
  byName: line.byName,
  at: DateTime.formatIso(line.at),
  removed: line.removed,
  restored: line.restored,
  kept: line.kept
})

/** The four counts a confirmed import's own state holds: what the model stored. */
const storedCounts = (life: ImportState.State) =>
  A.map(A.filter([life], ImportState.guards.Imported), (imported) => ({
    created: imported.created,
    updated: imported.updated,
    already: imported.already,
    notImported: imported.notImported
  }))

/** The four counts of each confirm's line. */
const lineCounts = (lines: ReadonlyArray<Confirmed>) =>
  A.map(lines, (line) => ({
    created: line.created,
    updated: line.updated,
    already: line.already,
    notImported: line.notImported
  }))

type Entry = ConfirmPressed | Confirmed | TakeBackPressed | TakenBack

/** What kind of entry each is, in a test's words: a press, or the line written from it. */
const kindOf = Match.type<Entry>().pipe(
  Match.tagsExhaustive({
    ImportHistoryConfirmPressed: () => "confirm pressed",
    ImportHistoryConfirmed: () => "confirm line",
    ImportHistoryTakeBackPressed: () => "take-back pressed",
    ImportHistoryTakenBack: () => "take-back line"
  })
)

/** Every entry of the import's history, oldest first, as `reader` reads it. */
const entriesFor = Effect.fnUntraced(function* (reader: Client): Effect.fn.Return<ReadonlyArray<Entry>, ListError> {
  const page = yield* reader.ImportHistory.list(importId)
  return A.map(page.entries, (entry) => entry.event)
})

describe("ImportHistory on a model of its own, from the import's own events", () => {
  it.effect(
    "a confirm's line is written when its items are, with the numbers stored; a take-back's when its walk is done; a reopening adds none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ListError, Scope.Scope> {
      const host = yield* hosted
      const reader = yield* host.clientAs(priya)
      yield* host.recordOn(stagedEvent)
      yield* TestClock.adjust("1 minute")
      const pressed = yield* DateTime.now
      const confirmedAt = DateTime.formatIso(pressed)
      yield* host.recordOn(confirmedAs({ change: 1, plan: firstPlan }))
      // Pressed and not yet written: who confirmed is kept, and there is no line.
      const writing = yield* entriesFor(reader)
      expect(A.map(writing, kindOf)).toEqual(["confirm pressed"])
      expect(A.filter(writing, Confirmed.is)).toEqual([])

      yield* TestClock.adjust("1 minute")
      yield* host.recordOn(writtenAsStated)
      const afterWrite = yield* entriesFor(reader)
      const written = A.filter(afterWrite, Confirmed.is)
      // One line, under the name the member record held at the press, at the time of the press, not of the write.
      expect(A.map(written, confirmLine)).toEqual([
        {
          organizationId: org,
          plan: firstPlan,
          by: "ana",
          byName: "Member ana",
          at: confirmedAt,
          created: 1,
          updated: 1,
          already: 1,
          notImported: 1
        }
      ])
      // The line's numbers are the ones the import's own state holds once its items are written.
      const confirmed = yield* host.life
      expect(lineCounts(written)).toEqual(storedCounts(confirmed))

      yield* TestClock.adjust("1 minute")
      const tookBack = yield* DateTime.now
      const takenBackAt = DateTime.formatIso(tookBack)
      yield* host.recordOn(takenBackEvent)
      const walking = yield* entriesFor(reader)
      expect(A.filter(walking, TakenBack.is)).toEqual([])
      yield* TestClock.adjust("1 minute")
      yield* host.recordOn(walkedEvent)
      const afterWalk = yield* entriesFor(reader)
      const walked = A.filter(afterWalk, TakenBack.is)
      // What the walk did, not what the press counted: nothing put back, and one kept, the replaced one.
      expect(A.map(walked, takeBackLine)).toEqual([
        {
          organizationId: org,
          change: 2,
          by: "priya",
          byName: "Member priya",
          at: takenBackAt,
          removed: walkedEvent.removed,
          restored: walkedEvent.restored,
          kept: walkedEvent.kept + walkedEvent.keptReplaced
        }
      ])
      expect(A.map(walked, (line) => line.kept)).toEqual([1])
      // The import's own state holds what the walk removed.
      const takenBack = yield* host.life
      expect(A.map(walked, (line) => line.removed)).toEqual(
        A.map(A.filter([takenBack], ImportState.guards.TakenBack), (taken) => taken.removed)
      )

      yield* host.recordOn(reopenedEvent)
      const reopened = yield* entriesFor(reader)
      expect(reopened.length).toBe(4)

      yield* host.recordOn(confirmedAs({ change: 4, plan: secondPlan }))
      yield* host.recordOn(writtenLess)
      const all = yield* entriesFor(reader)
      expect(A.map(all, kindOf)).toEqual([
        "confirm pressed",
        "confirm line",
        "take-back pressed",
        "take-back line",
        "confirm pressed",
        "confirm line"
      ])
      // The second write replaced one item fewer than the review stated: the line says what was stored.
      const second = A.filter(A.filter(all, Confirmed.is), (line) => line.plan === secondPlan)
      expect(lineCounts(second)).toEqual([{ created: 1, updated: 0, already: 1, notImported: 2 }])
      const confirmedAgain = yield* host.life
      expect(lineCounts(second)).toEqual(storedCounts(confirmedAgain))
    }, Effect.scoped)
  )

  it.effect(
    "redelivering each press and completion writes each history entry once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ListError, Scope.Scope> {
      const host = yield* historyHost({ redeliver: true, earlier: [] })
      const reader = yield* host.clientAs(priya)
      yield* host.recordOn(stagedEvent)
      yield* host.recordOn(confirmedAs({ change: 1, plan: firstPlan }))
      yield* host.recordOn(writtenAsStated)
      yield* host.recordOn(takenBackEvent)
      yield* host.recordOn(walkedEvent)
      const repeated = yield* host.repeated
      expect(repeated).toBe(4)
      const entries = yield* entriesFor(reader)
      expect(A.map(entries, kindOf)).toEqual(["confirm pressed", "confirm line", "take-back pressed", "take-back line"])
    }, Effect.scoped)
  )

  it.effect(
    "a line keeps the name read at the press; a member removed before a press is a former member",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ListError, Scope.Scope> {
      const host = yield* hosted
      const reader = yield* host.clientAs(ana)
      yield* host.recordOn(stagedEvent, confirmedAs({ change: 1, plan: firstPlan }))
      // Priya, who will take the import back, is removed before her press is written; Ana's name was read already.
      yield* host.remove(priya)
      yield* host.recordOn(writtenAsStated, takenBackEvent, walkedEvent)
      const entries = yield* entriesFor(reader)
      expect(A.map(A.filter(entries, Confirmed.is), (line) => line.byName)).toEqual(["Member ana"])
      expect(A.map(A.filter(entries, TakenBack.is), (line) => line.byName)).toEqual([formerMember])
    }, Effect.scoped)
  )

  it.effect(
    "an input handed with no press before it writes no line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ListError, Scope.Scope> {
      const host = yield* hosted
      const reader = yield* host.clientAs(ana)
      yield* host.recordOn(stagedEvent, confirmedAs({ change: 1, plan: firstPlan }))
      // A write that names another plan than the one pressed.
      yield* host.recordOn(ItemsWritten.Event.make({ plan: secondPlan, created: 1, updated: 1, skipped: [] }))
      const entries = yield* entriesFor(reader)
      expect(A.map(entries, kindOf)).toEqual(["confirm pressed"])
    }, Effect.scoped)
  )

  it.effect(
    "adding history fills an earlier confirmation from the stored events before the next live take-back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ListError, Scope.Scope> {
      const pressed = yield* DateTime.now
      const host = yield* historyHost({
        redeliver: false,
        earlier: [stagedEvent, confirmedAs({ change: 1, plan: firstPlan }), writtenAsStated]
      })
      const reader = yield* host.clientAs(priya)
      const filled = yield* entriesFor(reader)
      expect(A.map(filled, kindOf)).toEqual(["confirm pressed", "confirm line"])
      const lines = A.filter(filled, Confirmed.is)
      expect(A.map(lines, confirmLine)).toMatchObject([{ plan: firstPlan, by: "ana", at: DateTime.formatIso(pressed) }])
      const stored = yield* host.life
      expect(lineCounts(lines)).toEqual(storedCounts(stored))

      yield* host.recordOn(takenBackEvent, walkedEvent)
      const latest = yield* entriesFor(reader)
      expect(A.take(latest, 2)).toEqual(filled)
      expect(A.map(latest, kindOf)).toEqual(["confirm pressed", "confirm line", "take-back pressed", "take-back line"])
    }, Effect.scoped)
  )

  it.effect(
    "reconnecting after the confirm replays the missed take-back once even when the writer redelivers it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ListError, Scope.Scope> {
      const host = yield* historyHost({ redeliver: true, earlier: [] })
      const { ImportHistory: history } = yield* host.clientAs(priya)
      yield* host.recordOn(stagedEvent, confirmedAs({ change: 1, plan: firstPlan }), writtenAsStated)
      const first = yield* history.watch(importId).pipe(Stream.runHead)
      expect.assert(O.isSome(first))
      expect(first.value).toMatchObject({ cursor: 2, state: { event: { plan: firstPlan, updated: 1 } } })

      // Both phases finish while the reader is away. A new connection resumes at the watch's cursor.
      yield* host.recordOn(takenBackEvent)
      yield* host.recordOn(walkedEvent)
      const resumed = yield* host.clientAs(priya)
      const frames = yield* resumed.ImportHistory.events(importId, { after: first.value.cursor }).pipe(
        Stream.take(3),
        Stream.runCollect
      )
      expect(frames).toMatchObject([
        { envelope: { seq: 3 }, event: { change: 2, by: "priya" } },
        { envelope: { seq: 4 }, event: { change: 2, removed: 1, restored: 0, kept: 1 } },
        Read.CaughtUp.make({ cursor: 4 })
      ])
      const current = yield* resumed.ImportHistory.watch(importId).pipe(Stream.runHead)
      expect.assert(O.isSome(current))
      expect(current.value).toEqual({ cursor: 4, state: frames[1] })
    }, Effect.scoped)
  )

  it.effect(
    "an open history watch sees the take-back press but no completion after its reader is removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ListError, Scope.Scope> {
      const host = yield* hosted
      const { ImportHistory: history } = yield* host.clientAs(ana)
      yield* host.recordOn(stagedEvent, confirmedAs({ change: 1, plan: firstPlan }), writtenAsStated)
      const snapshots = yield* Queue.unbounded<unknown>()
      const watch = yield* history.watch(importId).pipe(
        Stream.take(3),
        Stream.runForEach((frame) => Queue.offer(snapshots, frame)),
        Effect.result,
        Effect.forkScoped
      )
      const confirmed = yield* Queue.take(snapshots)
      expect(confirmed).toMatchObject({ cursor: 2, state: { event: { plan: firstPlan } } })
      yield* host.recordOn(takenBackEvent)
      const pressed = yield* Queue.take(snapshots)
      expect(pressed).toMatchObject({ cursor: 3, state: { event: { by: "priya", change: 2 } } })

      yield* host.remove(ana)
      yield* host.recordOn(walkedEvent)
      const ended = yield* Fiber.join(watch)
      const refused = yield* Effect.result(NotPermitted.make({ required: "viewer" }))
      expect(ended).toEqual(refused)
      const remaining = yield* Queue.size(snapshots)
      expect(remaining).toBe(0)
      // A member still in the organization sees the completion that ended Ana's watch.
      const other = yield* host.clientAs(priya)
      const entries = yield* entriesFor(other)
      expect(A.map(entries, kindOf)).toEqual(["confirm pressed", "confirm line", "take-back pressed", "take-back line"])
    }, Effect.scoped)
  )

  it.effect(
    "a member of another organization is refused the history, and a member removed since is too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const host = yield* hosted
      const member = yield* host.clientAs(priya)
      const other = yield* host.clientAs(elena)
      yield* host.recordOn(stagedEvent, confirmedAs({ change: 1, plan: firstPlan }), writtenAsStated)
      const refusal = yield* Effect.result(NotPermitted.make({ required: "viewer" }))
      const read = yield* Effect.result(member.ImportHistory.list(importId))
      expect(read).not.toEqual(refusal)
      const otherList = yield* Effect.result(other.ImportHistory.list(importId))
      const otherPeek = yield* Effect.result(other.ImportHistory.peek(importId))
      expect(otherList).toEqual(refusal)
      expect(otherPeek).toEqual(refusal)
      yield* host.remove(priya)
      const removedList = yield* Effect.result(member.ImportHistory.list(importId))
      expect(removedList).toEqual(refusal)
    }, Effect.scoped)
  )
})
