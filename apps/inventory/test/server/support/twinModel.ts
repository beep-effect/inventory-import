/**
 * What keeps the in-memory app's store twin and the catalog's model on the same import. The model's projection writes
 * rows of its own there, not the store twin's, so an upload writes both, and a confirm, a take-back or a reopen the model
 * took is landed in the store twin after it. The one thing not to break: the model goes first and the store twin gets
 * what the model staged or finished, never a judgement of its own, so both hold the same items.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemoryRef, confirmLanded, takeBackLanded } from "@inventory/catalog-domain/Catalog.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { DraftRowsMemory, comparedWith } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import type { DraftStoreShape } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import type { ImportCommandsShape } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { StageUploadShape } from "@inventory/catalog-domain/Import/StageUpload.port"
import { StageUpload } from "@inventory/catalog-domain/Import/StageUpload.port"
import { DraftStatus } from "@inventory/catalog-domain/Import/values/DraftStatus.value"
import { VersionedItems } from "@inventory/catalog-domain/Item/VersionedItems.port"
import { itemsOfRow, needsAtStart } from "@inventory/catalog-domain/Review/Review.rules"
import { CurrentActor } from "@inventory/kernel/Actor"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import { ImportCommandsOverCatalog, Models, StageUploadOverCatalog } from "../../../src/server/Models.service.ts"
import { itemsTakenBack, takeBackCounted } from "./model.ts"

/** The test clock moved on while `effect` waits for the model's projections, whose host polls on that clock. */
const whileTheClockMoves = <Success, Failure, Needs>(
  effect: Effect.Effect<Success, Failure, Needs>
): Effect.Effect<Success, Failure, Needs> =>
  Effect.raceFirst(effect, TestClock.adjust("25 millis").pipe(Effect.andThen(Effect.yieldNow), Effect.forever))

/**
 * How an upload becomes an import in the in-memory app: the store twin's draft, then the model's record of it, sent as
 * the Worker sends it. The model reviews it against the items the store twin holds at that moment.
 */
export const StageUploadOverTwins = Layer.effect(
  StageUpload,
  Effect.gen(function* () {
    const imports = yield* ImportStore
    const memory = yield* CatalogMemoryRef
    const drafts = yield* DraftRowsMemory
    const hosted = yield* StageUpload
    const stage: StageUploadShape["stage"] = Effect.fnUntraced(function* (input): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<StageUploadShape["stage"]>>
    > {
      const { actor, table, upload } = input
      const { items } = yield* Ref.get(memory)
      const storedItems = A.map(
        A.filter(items, (one) => one.organizationId === actor.organizationId),
        (one) => fieldsOf(one.item)
      )
      const compared = { table, storedItems, createdIds: [], suggestions: [] }
      yield* Ref.update(drafts.ref, (state) =>
        Struct.assign(state, { compared: HashMap.set(state.compared, upload.id, compared) })
      )
      yield* imports.finishUpload(upload, actor, needsAtStart({ table, itemsOf: itemsOfRow }))
      yield* whileTheClockMoves(hosted.stage(input))
    })
    return StageUpload.of({ stage })
  })
).pipe(Layer.provide(StageUploadOverCatalog))

/** The model's drafts in the in-memory app, compared with what the store twin holds now, as a press reads D1. */
const DraftsOverItems = Layer.effect(
  DraftStore,
  Effect.gen(function* () {
    const drafts = yield* DraftStore
    const items = yield* VersionedItems
    const both = comparedWith({
      drafts,
      read: ({ importId, keys }) =>
        Effect.flatMap(
          drafts.organizationOf(importId),
          O.match({
            onNone: () => Effect.succeed([]),
            onSome: (organizationId) => items.among({ organizationId: OrganizationId.make(organizationId), keys })
          })
        )
    })
    const compared: DraftStoreShape["compared"] = both.compared
    const comparedInFull: DraftStoreShape["comparedInFull"] = both.comparedInFull
    const organizationOf: DraftStoreShape["organizationOf"] = drafts.organizationOf
    const mySteps: DraftStoreShape["mySteps"] = drafts.mySteps
    const undoLevel: DraftStoreShape["undoLevel"] = drafts.undoLevel
    const facts: DraftStoreShape["facts"] = drafts.facts
    const itemsNamed: DraftStoreShape["itemsNamed"] = drafts.itemsNamed
    const read: DraftStoreShape["read"] = drafts.read
    const unwritten: DraftStoreShape["unwritten"] = drafts.unwritten
    const write: DraftStoreShape["write"] = drafts.write
    const dropExpiredUpload: DraftStoreShape["dropExpiredUpload"] = drafts.dropExpiredUpload
    return DraftStore.of({
      organizationOf,
      mySteps,
      undoLevel,
      facts,
      compared,
      comparedInFull,
      itemsNamed,
      read,
      unwritten,
      write,
      dropExpiredUpload
    })
  })
)

/**
 * The import's commands in the in-memory app: each is sent to the model as the Worker sends it, and what it did is then
 * landed in the store twin the routes read the draft and its items from. A confirm lands the plan the model staged for
 * it. A take-back lands once the model has walked the items, so its answer holds the counts.
 */
export const ImportCommandsOverTwins = Layer.effect(
  ImportCommands,
  Effect.gen(function* () {
    const hosted = yield* ImportCommands
    const memory = yield* CatalogMemoryRef
    const plans = yield* ConfirmPlanStore
    const models = yield* Models
    const pressing: Effect.Effect<Member> = Effect.serviceOption(CurrentActor).pipe(
      Effect.flatMap(Effect.fromOption),
      Effect.orDie
    )
    const confirm: ImportCommandsShape["confirm"] = Effect.fnUntraced(function* (input): Effect.fn.Return<
      Effect.Success<ReturnType<ImportCommandsShape["confirm"]>>,
      Effect.Error<ReturnType<ImportCommandsShape["confirm"]>>
    > {
      const { actor, commandId, importId } = input
      const taken = yield* hosted.confirm(input)
      const kept = yield* plans.get({ organizationId: actor.organizationId, commandId })
      const { plan } = yield* Effect.fromOption(kept).pipe(Effect.orDie)
      yield* confirmLanded({ memory, actor, importId, press: commandId, plan })
      return taken
    })
    const takeBack: ImportCommandsShape["takeBack"] = Effect.fnUntraced(function* (input): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<ImportCommandsShape["takeBack"]>>
    > {
      const { commandId, importId } = input
      yield* hosted.takeBack(input)
      const actor = yield* pressing
      yield* whileTheClockMoves(
        takeBackCounted({ importId, memberId: actor.id }).pipe(Effect.provideService(Models, models), Effect.scoped)
      )
      yield* takeBackLanded({ memory, actor, importId, press: commandId })
    })
    // The store twin's draft open again, one change on. One that is open already stays as it is.
    const opened = Effect.fnUntraced(function* (importId: ImportId): Effect.fn.Return<void> {
      const { organizationId } = yield* pressing
      yield* Ref.update(memory, (state) =>
        Struct.assign(state, {
          drafts: A.map(state.drafts, (entry) =>
            entry.organizationId === organizationId &&
            entry.draft.id === importId &&
            !DraftStatus.is.Open(entry.draft.status)
              ? Struct.assign(entry, {
                  draft: Struct.assign(entry.draft, { status: "Open", change: entry.draft.change + 1 } as const)
                })
              : entry
          )
        })
      )
    })
    const reopen: ImportCommandsShape["reopen"] = Effect.fnUntraced(function* (input): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<ImportCommandsShape["reopen"]>>
    > {
      const open = opened(input.importId)
      // Refused as open already, it was opened by another press, and the draft follows it all the same.
      yield* hosted.reopen(input).pipe(Effect.tapErrorTag("NotClosed", () => open))
      yield* open
    })
    const known: ImportCommandsShape["known"] = hosted.known
    const confirmInForce: ImportCommandsShape["confirmInForce"] = hosted.confirmInForce
    const reviewed: ImportCommandsShape["reviewed"] = hosted.reviewed
    const heldConfirm: ImportCommandsShape["heldConfirm"] = hosted.heldConfirm
    const confirmWaits: ImportCommandsShape["confirmWaits"] = hosted.confirmWaits
    const remove: ImportCommandsShape["remove"] = hosted.remove
    return ImportCommands.of({
      known,
      confirmInForce,
      reviewed,
      confirm,
      takeBack,
      heldConfirm,
      confirmWaits,
      reopen,
      remove
    })
  })
).pipe(Layer.provide(ImportCommandsOverCatalog.pipe(Layer.provide(DraftsOverItems))))

/**
 * Opens a taken back import again in the model, once its take-back is finished, and waits until its review reads it.
 * The route's own reopen then finds it open there, and the store twin's draft is opened after it.
 */
export const reopenedInTheModel = Effect.fn("test.reopenedInTheModel")(function* (input: {
  readonly importId: ImportId
  readonly member: Member
}): Effect.fn.Return<void, never, Models | Scope.Scope> {
  const { importId, member } = input
  const state = yield* whileTheClockMoves(itemsTakenBack({ importId, memberId: member.id }))
  const back = yield* state.pipe(O.filter(ImportState.guards.TakenBack), Effect.fromOption, Effect.orDie)
  const client = yield* (yield* Models).catalogMember
  const headers = R.singleton(actingAsHeader, member.id)
  const opened = yield* client
    .ReopenImport({ importId, seen: back.changes }, { commandId: `reopen-${importId}`, headers })
    .pipe(Effect.orDie)
  yield* whileTheClockMoves(client.ImportReview({ importId }, { atLeast: opened.commits, headers }).pipe(Effect.orDie))
}, Effect.scoped)
