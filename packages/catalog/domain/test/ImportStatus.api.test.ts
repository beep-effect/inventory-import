/**
 * `ImportStatus` in process, through the `Session` middleware and the member's Api, on the memory host: a member reads
 * where an import is and how far its review has come, and a watch receives the next change without asking again.
 * Before the view has applied an act, a read without its receipt answers as before it, and one with it waits. Who may
 * read is the view's `validate`: every member of the import's organization, a viewer included, while the member
 * record still holds them, and no one else. Another organization's member, a member removed since, and whoever names
 * an import no file was staged for all read the same "No import with that id in your organization." Said plainly: a
 * test of each read, not a proof. The one thing not to break: a story runs no middleware and Verify reads none, so
 * only this test shows who is let in.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import type { NoSuchElementError } from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type { RpcClientError } from "effect/rpc/RpcClientError"

import type { ConsistencyTimeout } from "@alchemy.run/domain"
import type { ClientOf, QueryError, Servable } from "@alchemy.run/domain/Api"
import type { CommandIdReused } from "@alchemy.run/domain/Command"
import * as Read from "@alchemy.run/domain/Read"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import type { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import type { ConfirmedSince, WithdrawnSince } from "@inventory/catalog-domain/Import/Import.rejection"
import type { MatchedSince } from "@inventory/catalog-domain/Import/Import.rejection"
import type { NotOpen } from "@inventory/catalog-domain/Import/Import.rejection"
import type { StillBeingTakenBack } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import { ImportNotFound, NoImportThere, NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { ImportStatus } from "@inventory/catalog-domain/Import/ImportStatus.view"
import type { CountsDoNotAddUp } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import type { ConfirmPlanExpired } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import type { NotWhatWasShown } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import type { PlanBehind } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import type { AlreadyStaged } from "@inventory/catalog-domain/Import/commands/StageImport.command"
import type { ItemsStillBeingWritten } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import type { MoreKeptThanInForce } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import type { NotImported } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import type { DecidedBeforeTheConfirm } from "@inventory/catalog-domain/Review/Review.rejection"
import type { GroupedAfter } from "@inventory/catalog-domain/Review/Review.rejection"
import type { NotYourStep } from "@inventory/catalog-domain/Review/Review.rejection"
import type { StepTaken } from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { DraftRows } from "../src/Draft/DraftRows.projection.ts"
import type { MySteps } from "../src/Draft/MySteps.query.ts"
import { columnsByHeading, skuInA, skuInB } from "./columnTexts.ts"
import { manualMemoryOnTestClock, memoryOnTestClock } from "./memory.ts"
import { noSession, sessionAs } from "./session.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c58")
const neverStaged = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c59")
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})
const priya: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "priya",
  name: "Priya",
  role: "viewer",
  agent: O.none()
})
// An admin of the second organization: a role is no key to another organization's imports.
const elena: Actor = Actor.make({
  organizationId: "org_northline",
  memberId: "elena",
  name: "Elena",
  role: "admin",
  agent: O.none()
})

/** What a refusal says, as plain data a test compares; anything else is left as it came, so a diff shows it whole. */
const told = (refusal: unknown): unknown =>
  ImportNotFound.is(refusal)
    ? { refused: refusal._tag, reason: refusal.reason }
    : NotSignedIn.is(refusal)
      ? { refused: refusal._tag }
      : refusal

/** A read's answer as data: what it was refused with, or what it read. */
const answer = <A, E>(read: Effect.Effect<A, E>): Effect.Effect<unknown> =>
  Effect.match(read, { onFailure: told, onSuccess: (read) => ({ read }) })

/** The one answer for an import that is not there for the person asking. */
const notThere = { refused: "ImportNotFound", reason: NoImportThere }

/** A client of each Api, as one session sends through it. */
type Clients = {
  readonly member: ClientOf<typeof CatalogMemberApi>
  readonly server: ClientOf<typeof CatalogServerApi>
}

/** The model hosted: clients for a session, and what a test moves by hand. */
type Hosted = {
  readonly clientsAs: (session: Layer.Layer<Session>) => Effect.Effect<Clients, never, Scope.Scope>
  readonly draftsApplied: (receipt: {
    readonly stream: string
    readonly version: number
  }) => Effect.Effect<void, ConsistencyTimeout>
  readonly remove: (who: Actor) => Effect.Effect<void>
  /** Has every commit not handled yet handled: what a manual host waits for. */
  readonly drain: Effect.Effect<void>
}

/**
 * The model on the memory host `memoryOf` makes, its guarded read over a member record the test keeps, in which a
 * person can be removed. `clientsAs` builds a client of each Api whose every call runs through `session`, as a Worker
 * builds one per request.
 */
const hostedOver = Effect.fnUntraced(function* (
  memoryOf: typeof memoryOnTestClock
): Effect.fn.Return<Hosted, never, Scope.Scope> {
  const removed = yield* Ref.make(HashSet.empty<string>())
  const record = Layer.sync(SessionLookup, () => {
    const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(
      function* (): Effect.fn.Return<never, NotSignedIn> {
        return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
      }
    )
    const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(function* (
      asked: Pick<Member, "id" | "organizationId">
    ): Effect.fn.Return<O.Option<Member>> {
      const gone = yield* Ref.get(removed)
      return HashSet.has(gone, asked.id)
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
    })
    const operatorOf: SessionLookupShape["operatorOf"] = noOperator
    return SessionLookup.of({ verdictOf, memberNow, operatorOf })
  })
  const memory = yield* memoryOf
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(suggestionPassTwins),
      Layer.provide(record),
      Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
      Layer.provide(draftRowsMemory)
    )
  )
  const clientsAs = Effect.fnUntraced(function* (
    session: Layer.Layer<Session>
  ): Effect.fn.Return<Clients, never, Scope.Scope> {
    const over = Layer.merge(session, Layer.succeedContext(model))
    const member = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(over)))
    const server = yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over)))
    return {
      member: Context.get(member, CatalogMemberApi.Client),
      server: Context.get(server, CatalogServerApi.Client)
    }
  })
  const remove = (who: Actor) => Ref.update(removed, HashSet.add(who.memberId))
  const draftsApplied = (receipt: { readonly stream: string; readonly version: number }) =>
    DraftRows.caughtUp(receipt).pipe(Effect.provideContext(model))
  return { clientsAs, draftsApplied, remove, drain: memory.control.drain }
})

/** The model on a memory host of its own, which handles every commit by itself. */
const hosted = hostedOver(memoryOnTestClock)

/**
 * A file of three rows staged by `ana` and its first column matched: the import is open at change 1. Both are sent
 * `strong`, so each answers once the view has applied it. A read is judged on the key's state as it is before any
 * wait for `atLeast` (`@alchemy.run/domain/src/Api.ts`, `judgedRead`), and the organization is in the state: a read
 * that overtakes the staging would be answered as for an import that does not exist.
 */
const stagedAndMatched = Effect.gen(function* () {
  const host = yield* hosted
  const asAna = yield* host.clientsAs(sessionAs(ana))
  yield* asAna.server.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
  const staged = yield* asAna.server
    .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading }, { consistency: "strong" })
    .pipe(Effect.catchTag("NotUploading", Effect.die))
  const matched = yield* asAna.member.MatchColumn(
    { importId, columns: skuInA, saw: 0, opening: 0, step: O.none() },
    { consistency: "strong" }
  )
  return { ...host, asAna, receipts: [staged, matched] as const }
})

/** The import as it is once staged and matched: open, one change, one match, nothing confirmed. */
const openAtOne = ImportState.Open.make({
  organizationId: "org_prairie",
  rows: 3,
  columns: skuInA,
  changes: 1,
  matching: 1
})

type StatusReadError = Effect.Error<ReturnType<Clients["member"]["ImportStatus"]["get"]>>

describe("ImportStatus, before the view has applied an act", () => {
  it.effect(
    "a read without the act's receipt answers as before the act, and one with it waits and answers the act",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      AlreadyStaged | NotOpen | ConfirmedSince | WithdrawnSince | MatchedSince | StatusReadError | CommandIdReused,
      Scope.Scope
    > {
      const host = yield* hostedOver(manualMemoryOnTestClock)
      const { member, server } = yield* host.clientsAs(sessionAs(ana))
      yield* server.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
      yield* server
        .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })
        .pipe(Effect.catchTag("NotUploading", Effect.die))
      yield* host.drain
      const act = yield* member.MatchColumn({ importId, columns: skuInA, saw: 0, opening: 0, step: O.none() })
      const waiting = yield* member.ImportStatus.get(importId, { atLeast: act.commits }).pipe(
        Effect.forkChild({ startImmediately: true })
      )
      const before = yield* member.ImportStatus.get(importId, { atLeast: [] })
      expect(before).toMatchObject({ status: "Open", columns: columnsByHeading, changes: 0, matching: 0 })
      // The read that names the act has answered nothing: it waits for the view.
      expect(waiting.pollUnsafe()).toBeUndefined()
      yield* host.drain
      const after = yield* Fiber.join(waiting)
      expect(after).toEqual(openAtOne)
    }, Effect.scoped)
  )
})

describe("ImportActs, read in process through Session", () => {
  it.effect(
    "another organization's member and a removed member are refused on all four reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | StorageUnavailable
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | ConsistencyTimeout
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | RpcClientError
      | CommandIdReused,
      Scope.Scope
    > {
      const { clientsAs, draftsApplied, remove } = yield* hosted
      const { member: editor, server } = yield* clientsAs(sessionAs(ana))
      const { member: other } = yield* clientsAs(sessionAs(elena))
      const { member: viewer } = yield* clientsAs(sessionAs(priya))
      const refusal = yield* Effect.result(NotPermitted.make({ required: "viewer" }))
      const assertRefused = Effect.fn("assertRefused")(function* ({
        acts,
        key
      }: {
        readonly acts: typeof viewer.ImportActs
        readonly key: ImportId
      }): Effect.fn.Return<void> {
        const reads = [
          acts.peek(key, { atLeast: [] }).pipe(Effect.asVoid),
          acts.list(key, { atLeast: [] }).pipe(Effect.asVoid),
          acts.watch(key).pipe(Stream.runHead, Effect.asVoid),
          acts.events(key).pipe(Stream.runHead, Effect.asVoid)
        ]
        const replies = yield* Effect.forEach(reads, Effect.result, { concurrency: 1 })
        expect(replies).toEqual(A.makeBy(4, () => refusal))
      })

      yield* server.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
      yield* server
        .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })
        .pipe(Effect.catchTag("NotUploading", Effect.die), Effect.flatMap(draftsApplied))
      const emptyPeek = yield* viewer.ImportActs.peek(importId)
      const emptyList = yield* viewer.ImportActs.list(importId)
      const emptyWatch = yield* viewer.ImportActs.watch(importId).pipe(Stream.runHead)
      const emptyEvents = yield* viewer.ImportActs.events(importId).pipe(Stream.runHead)
      expect(emptyPeek).toBeNull()
      expect(emptyList).toEqual({ entries: [], cursor: null })
      expect(emptyWatch).toEqual(O.some({ state: null, cursor: 0 }))
      expect(emptyEvents).toEqual(O.some(Read.CaughtUp.make({ cursor: 0 })))
      yield* assertRefused({ acts: other.ImportActs, key: importId })
      yield* assertRefused({ acts: viewer.ImportActs, key: neverStaged })
      yield* remove(priya)
      yield* assertRefused({ acts: viewer.ImportActs, key: importId })

      yield* editor
        .MatchColumn({ importId, columns: skuInA, saw: 0, opening: 0, step: O.none() })
        .pipe(Effect.flatMap(draftsApplied))
      yield* assertRefused({ acts: other.ImportActs, key: importId })
      yield* assertRefused({ acts: viewer.ImportActs, key: importId })
    }, Effect.scoped)
  )

  it.effect(
    "a member resumes after a cursor, catches up, then receives a live act until removed",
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
      | RpcClientError
      | NoSuchElementError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { clientsAs, asAna, draftsApplied, receipts, remove } = yield* stagedAndMatched
      const { member } = yield* clientsAs(sessionAs(priya))
      const { ImportActs: acts } = member
      yield* draftsApplied(receipts[1])
      const peeked = yield* acts.peek(importId)
      const first = yield* Effect.fromOption(O.fromNullOr(peeked))
      expect(ColumnMatched.Event.is(first.event)).toBe(true)
      expect(first).toMatchObject({ envelope: { seq: 1 }, event: { change: 1 } })
      yield* asAna.member
        .MatchColumn({ importId, columns: skuInB, saw: 1, opening: 0, step: O.none() })
        .pipe(Effect.flatMap(draftsApplied))
      const page = yield* acts.list(importId)
      expect(A.map(page.entries, (entry) => entry.envelope.seq)).toEqual([1, 2])

      const frames = yield* Queue.unbounded<unknown>()
      const following = yield* acts.events(importId, { after: first.envelope.seq }).pipe(
        Stream.take(4),
        Stream.runForEach((frame) => Queue.offer(frames, frame)),
        Effect.result,
        Effect.forkScoped
      )
      const replayed = yield* Queue.take(frames)
      const marker = yield* Queue.take(frames)
      expect(replayed).toMatchObject({
        envelope: { seq: 2 },
        event: { change: 2 }
      })
      expect(marker).toEqual(Read.CaughtUp.make({ cursor: 2 }))

      const snapshots = yield* Queue.unbounded<unknown>()
      const watching = yield* acts.watch(importId).pipe(
        Stream.take(3),
        Stream.runForEach((frame) => Queue.offer(snapshots, frame)),
        Effect.result,
        Effect.forkScoped
      )
      const watched = yield* Queue.take(snapshots)
      expect(watched).toMatchObject({ cursor: 2, state: { event: { change: 2 } } })

      yield* asAna.member
        .MatchColumn({ importId, columns: skuInA, saw: 2, opening: 0, step: O.none() })
        .pipe(Effect.flatMap(draftsApplied))
      const live = yield* Queue.take(frames)
      const latest = yield* Queue.take(snapshots)
      expect(live).toMatchObject({
        envelope: { seq: 3 },
        event: { change: 3 }
      })
      expect(latest).toMatchObject({ cursor: 3, state: { event: { change: 3 } } })
      yield* remove(priya)
      yield* asAna.member
        .MatchColumn({ importId, columns: skuInB, saw: 3, opening: 0, step: O.none() })
        .pipe(Effect.flatMap(draftsApplied))
      const refused = yield* Effect.result(NotPermitted.make({ required: "viewer" }))
      const endedFeed = yield* Fiber.join(following)
      const endedWatch = yield* Fiber.join(watching)
      const leakedFrames = yield* Queue.size(frames)
      const leakedSnapshots = yield* Queue.size(snapshots)
      expect(endedFeed).toEqual(refused)
      expect(endedWatch).toEqual(refused)
      expect(leakedFrames).toBe(0)
      expect(leakedSnapshots).toBe(0)
    }, Effect.scoped)
  )
})

describe("ImportStatus, read in process through Session", () => {
  it("is served to a member's browser, and the server's Api reads nothing", () => {
    const views = (serves: ReadonlyArray<Servable>) =>
      A.flatMap(serves, (one) => (one.kind === "View" ? [one.viewName] : []))
    expect(views(CatalogMemberApi.serves)).toEqual(["ImportStatus", "ItemsSettled"])
    expect(views(CatalogServerApi.serves)).toEqual([])
  })

  it.effect(
    "a member reads the status and place the import's events imply, a viewer included",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | ConsistencyTimeout
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | StatusReadError
      | CommandIdReused,
      Scope.Scope
    > {
      const { clientsAs, asAna, receipts } = yield* stagedAndMatched
      const byEditor = yield* asAna.member.ImportStatus.get(importId, { atLeast: receipts })
      expect(byEditor).toEqual(openAtOne)
      const asPriya = yield* clientsAs(sessionAs(priya))
      const byViewer = yield* asPriya.member.ImportStatus.get(importId, { atLeast: receipts })
      expect(byViewer).toEqual(openAtOne)
      // The cursor a screen follows on from, read with the state: the import's two events.
      const snapshot = yield* asPriya.member.ImportStatus.snapshot(importId, { atLeast: receipts })
      expect(snapshot).toMatchObject({ state: openAtOne, cursor: 2 })
    }, Effect.scoped)
  )

  it.effect(
    "a watch receives the import as it is, then a colleague's confirm without asking again",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | ConsistencyTimeout
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | ReviewMovedOn
      | StillBeingTakenBack
      | PlanBehind
      | NotWhatWasShown
      | ConfirmPlanExpired
      | CountsDoNotAddUp
      | StatusReadError
      | CommandIdReused,
      Scope.Scope
    > {
      const { clientsAs, asAna, receipts } = yield* stagedAndMatched
      const asPriya = yield* clientsAs(sessionAs(priya))
      yield* asPriya.member.ImportStatus.get(importId, { atLeast: receipts })
      const delivered = yield* Queue.unbounded<{ readonly state: ImportState.State | null }>()
      yield* asPriya.member.ImportStatus.watch(importId).pipe(
        Stream.runForEach((frame) => Queue.offer(delivered, frame)),
        Effect.forkScoped
      )
      const before = yield* Queue.take(delivered)
      expect(before.state).toEqual(openAtOne)
      yield* asAna.server.ConfirmImport({
        importId,
        seen: 1,
        planAt: 1,
        shown: "plan",
        plan: "plan",
        planId: "confirm-1",
        created: 2,
        updated: 0,
        already: 0,
        notImported: 1
      })
      const after = yield* Queue.take(delivered)
      expect(after.state).toMatchObject({
        status: "Imported",
        changes: 2,
        confirmedAt: 2,
        confirms: 1,
        standing: 1,
        inForce: 2,
        created: 2,
        notImported: 1
      })
    }, Effect.scoped)
  )

  it.effect(
    "a member reads through the view's readers whether a confirm stands and whether a group is in force, as the events imply",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | ConsistencyTimeout
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | ReviewMovedOn
      | StillBeingTakenBack
      | PlanBehind
      | NotWhatWasShown
      | ConfirmPlanExpired
      | CountsDoNotAddUp
      | NotImported
      | MoreKeptThanInForce
      | ItemsStillBeingWritten
      | NotYourStep
      | GroupedAfter
      | DecidedBeforeTheConfirm
      | StepTaken
      | StatusReadError
      | CommandIdReused,
      Scope.Scope
    > {
      const { asAna, receipts } = yield* stagedAndMatched
      const { confirmStands, hasGroupInForce } = ImportStatus.computed
      // What the two readers say of the import as a member reads it now; a key with no state would say nothing.
      const read = Effect.map(asAna.member.ImportStatus.get(importId), (state) =>
        O.map(O.fromNullOr(state), (held) => ({
          confirmStands: confirmStands(held),
          hasGroupInForce: hasGroupInForce(held)
        }))
      )
      yield* asAna.member.ImportStatus.get(importId, { atLeast: receipts })
      const open = yield* read
      expect(open).toEqual(O.some({ confirmStands: false, hasGroupInForce: false }))
      yield* asAna.member.DecideGroup(
        {
          importId,
          step: "g1",
          opening: 0,
          seen: 1,
          madeOn: 1,
          patch: '[{"kind":"accept","column":"unitCost","lift":false}]',
          rows: '[["row-2","row-3"]]',
          count: 2,
          label: "2 fixes accepted",
          redoes: O.none(),
          notice: ""
        },
        { consistency: "strong" }
      )
      const grouped = yield* read
      expect(grouped).toEqual(O.some({ confirmStands: false, hasGroupInForce: true }))
      yield* asAna.member.UndoGroup({ importId, step: "g1", undo: 2, opening: 0, seen: 2 }, { consistency: "strong" })
      const undone = yield* read
      expect(undone).toEqual(O.some({ confirmStands: false, hasGroupInForce: false }))
      yield* asAna.server.ConfirmImport(
        {
          importId,
          seen: 3,
          planAt: 3,
          shown: "plan",
          plan: "plan",
          planId: "confirm-1",
          created: 2,
          updated: 0,
          already: 0,
          notImported: 1
        },
        { consistency: "strong" }
      )
      const confirmed = yield* read
      expect(confirmed).toEqual(O.some({ confirmStands: true, hasGroupInForce: false }))
      yield* asAna.server.MarkItemsWritten(
        { importId, plan: "confirm-1", created: 2, updated: 0, skipped: [] },
        { consistency: "strong" }
      )
      yield* asAna.server.TakeBackImport({ importId, seen: 4, kept: 0, keptReplaced: 0 }, { consistency: "strong" })
      const takenBack = yield* read
      expect(takenBack).toEqual(O.some({ confirmStands: false, hasGroupInForce: false }))
    }, Effect.scoped)
  )

  it("an import no file was staged for, and a removed one, have no confirm standing and no group in force", () => {
    const { confirmStands, hasGroupInForce } = ImportStatus.computed
    const none = [ImportState.Unstaged.make({}), ImportState.Removed.make({ organizationId: "org_prairie" })]
    expect(A.map(none, confirmStands)).toEqual([false, false])
    expect(A.map(none, hasGroupInForce)).toEqual([false, false])
  })

  it.effect(
    "with no session nothing is read: NotSignedIn",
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
      | RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { clientsAs } = yield* stagedAndMatched
      const { member } = yield* clientsAs(noSession)
      const answers = yield* Effect.all(
        [
          answer(member.ImportStatus.get(importId, { atLeast: [] })),
          answer(member.ImportStatus.snapshot(importId, { atLeast: [] })),
          member.ImportStatus.watch(importId).pipe(Stream.runCollect, answer)
        ],
        { concurrency: 1 }
      )
      expect(answers).toEqual(A.makeBy(3, () => ({ refused: "NotSignedIn" })))
    }, Effect.scoped)
  )

  it.effect(
    "a member of another organization reads every read of it as an import that does not exist, and so does anyone of one never staged",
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
      | RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { clientsAs, asAna, receipts } = yield* stagedAndMatched
      const { member } = yield* clientsAs(sessionAs(elena))
      const asked = yield* Effect.all(
        [
          answer(member.ImportStatus.get(importId, { atLeast: receipts })),
          answer(member.ImportStatus.snapshot(importId, { atLeast: [] })),
          answer(member.ImportStatus.list(importId, { atLeast: [] }))
        ],
        { concurrency: 1 }
      )
      expect(asked).toEqual(A.makeBy(3, () => notThere))
      // The live reads end at once with the same answer, before anything is sent.
      const followed = yield* Effect.all(
        [
          member.ImportStatus.watch(importId).pipe(Stream.runCollect, answer),
          member.ImportStatus.events(importId).pipe(Stream.runHead, answer)
        ],
        { concurrency: 1 }
      )
      expect(followed).toEqual(A.makeBy(2, () => notThere))
      // An import no file was staged for reads the same, to them and to a member of the first organization.
      const ofNone = yield* Effect.all(
        [
          answer(member.ImportStatus.get(neverStaged, { atLeast: [] })),
          answer(asAna.member.ImportStatus.get(neverStaged, { atLeast: [] })),
          asAna.member.ImportStatus.watch(neverStaged).pipe(Stream.runCollect, answer)
        ],
        { concurrency: 1 }
      )
      expect(ofNone).toEqual(A.makeBy(3, () => notThere))
    }, Effect.scoped)
  )

  it.effect(
    "both history reads refuse another organization and a member removed after sign-in",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | QueryError<typeof MySteps>
      | CommandIdReused,
      Scope.Scope
    > {
      const { clientsAs, remove, receipts } = yield* stagedAndMatched
      const other = yield* clientsAs(sessionAs(elena))
      const current = yield* clientsAs(sessionAs(priya))
      const first = yield* current.member.MySteps({ importId }, { atLeast: receipts })
      expect(first.entries).toEqual([])
      yield* remove(priya)
      const asked = yield* Effect.all(
        [
          answer(other.member.MySteps({ importId }, { atLeast: receipts })),
          answer(other.member.MyStepUnder({ importId, change: 1 }, { atLeast: receipts })),
          answer(current.member.MySteps({ importId }, { atLeast: receipts })),
          answer(current.member.MyStepUnder({ importId, change: 1 }, { atLeast: receipts }))
        ],
        { concurrency: 1 }
      )
      expect(asked).toEqual(A.makeBy(4, () => notThere))
    }, Effect.scoped)
  )

  it.effect(
    "a member removed while watching receives nothing more: the watch ends at the next change as for an import that does not exist",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | AlreadyStaged
      | ConsistencyTimeout
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | StatusReadError
      | CommandIdReused,
      Scope.Scope
    > {
      const { clientsAs, remove, asAna, receipts } = yield* stagedAndMatched
      const asPriya = yield* clientsAs(sessionAs(priya))
      yield* asPriya.member.ImportStatus.get(importId, { atLeast: receipts })
      const delivered = yield* Queue.unbounded<unknown>()
      const watching = yield* asPriya.member.ImportStatus.watch(importId).pipe(
        Stream.runForEach((frame) => Queue.offer(delivered, frame)),
        answer,
        Effect.forkScoped
      )
      const before = yield* Queue.take(delivered)
      expect(before).toMatchObject({ state: openAtOne })
      yield* remove(priya)
      yield* asAna.member.MatchColumn({ importId, columns: skuInB, saw: 1, opening: 0, step: O.none() })
      const ended = yield* Fiber.join(watching)
      expect(ended).toEqual(notThere)
      // The change that ended it was never delivered, and a new read by the removed member is refused too.
      const after = yield* Queue.clear(delivered)
      expect(after).toEqual([])
      const again = yield* answer(asPriya.member.ImportStatus.get(importId, { atLeast: [] }))
      expect(again).toEqual(notThere)
      // A member still in reads the change.
      const stillIn = yield* asAna.member.ImportStatus.get(importId)
      expect(stillIn).toMatchObject({ changes: 2, matching: 2 })
    }, Effect.scoped)
  )
})
