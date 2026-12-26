/**
 * The catalog's model as the endpoints meet it when it holds every import and has written everything it took, for a test
 * that runs them over the import store's twin alone. What it is asked it reads from the twin, and a reopen moves the
 * twin's draft as the model's `DraftRows` does. A confirm, a take-back and a removal are written into the twin at once,
 * in one step, where the model takes the press first and writes its items after. A test of what the model refuses, of
 * its waits or of its rows hosts the model itself.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { CatalogMemoryRef, catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import type { CatalogModelPorts } from "@inventory/catalog-domain/Catalog.ports"
import { confirmPlan, plannedItems } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmHeld } from "@inventory/catalog-domain/Confirm/values/ConfirmHeld.value"
import { ConfirmReplacement } from "@inventory/catalog-domain/Confirm/values/ConfirmReplacement.value"
import { reopenedLine } from "@inventory/catalog-domain/Draft/ImportActivity.rules"
import { skipKeyOf } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
import { outcomesPageOf } from "@inventory/catalog-domain/Draft/ImportResult.rules"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { BatchCounts, TakeBackCounts } from "@inventory/catalog-domain/Draft/values/ImportBatch.value"
import { StoredEvent } from "@inventory/catalog-domain/Draft/values/StoredEvent.value"
import type { StoredResult } from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import {
  FixedCounts,
  NotConfirmedResult,
  WrittenResult
} from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import { NotOpen } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ImportCommandsShape } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { StageUploadShape } from "@inventory/catalog-domain/Import/StageUpload.port"
import { StageUpload } from "@inventory/catalog-domain/Import/StageUpload.port"
import { TakeBackPreviewStoreMemory } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.memory"
import { HasItemsInForce } from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import { NotImported } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import { ConfirmTaken } from "@inventory/catalog-domain/Import/values/ConfirmTaken.value"
import { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { Confirmed } from "@inventory/catalog-domain/Import/values/Confirmed.value"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { DraftStatus } from "@inventory/catalog-domain/Import/values/DraftStatus.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { LineKept } from "@inventory/catalog-domain/Import/values/LineKept.value"
import { TakeBackWrite } from "@inventory/catalog-domain/Import/values/TakeBackWrite.value"
import { ItemsOfRow } from "@inventory/catalog-domain/Review/ItemsOfRow.reference"
import { carryDecisions, needsAtStart, review, ruleFixes } from "@inventory/catalog-domain/Review/Review.rules"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import type { UploadCommandsShape } from "@inventory/catalog-domain/Upload/UploadCommands.port"
import { UploadCommands } from "@inventory/catalog-domain/Upload/UploadCommands.port"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { Activity } from "@inventory/kernel/Activity"
import { CurrentActor } from "@inventory/kernel/Actor"
import { ActivityId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"

const commandsOverTwin = Effect.gen(function* () {
  const imports = yield* ImportStore
  const suggestions = yield* SuggestionStore
  const memory = yield* CatalogMemoryRef
  const itemsOf = yield* ItemsOfRow
  const random = yield* SecureRandom.SecureRandom
  const known: ImportCommandsShape["known"] = () => Effect.succeed(true)
  const confirmInForce: ImportCommandsShape["confirmInForce"] = ({ importId }) =>
    memory.pipe(
      Ref.get,
      Effect.map((state) =>
        O.map(
          A.findLast(state.confirms, (one) => one.importId === importId && O.isNone(one.takeBack)),
          (one) => one.id
        )
      )
    )
  const press: ImportCommandsShape["press"] = () => Effect.succeedNone
  // Every command the model takes is one change of the import.
  const changedOnce = (importId: ImportId) =>
    Ref.update(memory, (state) =>
      Struct.assign(state, {
        drafts: A.map(state.drafts, (entry) =>
          entry.draft.id === importId
            ? Struct.assign(entry, { draft: Struct.assign(entry.draft, { change: entry.draft.change + 1 }) })
            : entry
        )
      })
    )
  const taken = ConfirmTaken.make({ line: LineKept.Enum.WithTheWrite, replacements: [] })
  // A press's line in Activity, in the words the model's own lines use.
  const lineOf = Effect.fnUntraced(function* (input: {
    readonly actor: Member
    readonly action: string
  }): Effect.fn.Return<Activity> {
    const id = yield* random.uuidV4()
    const at = yield* DateTime.now
    return Activity.make({
      id: ActivityId.make(id),
      organizationId: input.actor.organizationId,
      actorId: input.actor.id,
      actorName: input.actor.name,
      action: input.action,
      detail: "",
      agent: O.none(),
      createdAt: at
    })
  })
  // Reviews the import as it is stored and writes its confirm. The answer names the stored items it replaces, as they
  // stood when it was sent: what the model's staged plan names.
  const confirm: ImportCommandsShape["confirm"] = Effect.fnUntraced(
    function* ({
      actor,
      commandId,
      importId
    }): Effect.fn.Return<ConfirmTaken, NotOpen | StorageUnavailable | Cause.NoSuchElementError> {
      const { confirms } = yield* Ref.get(memory)
      if (A.some(confirms, (one) => one.id === commandId)) return taken
      const draft = yield* Effect.flatMap(imports.find(importId, actor.organizationId), Effect.fromOption)
      const table = yield* imports.table(draft, actor.organizationId)
      const choices = yield* imports.choices(draft)
      const saved = yield* imports.decisions(importId, actor.organizationId)
      const created = yield* imports.createdRows(importId, actor.organizationId)
      const proposed = yield* suggestions.list(importId, actor.organizationId)
      const { items } = yield* Ref.get(memory)
      const stored = A.map(
        A.filter(items, (one) => one.organizationId === actor.organizationId),
        (one) => one.item
      )
      const current = review({
        formatters: englishReviewFormatters,
        table,
        choices,
        decisions: carryDecisions({ table, choices, decisions: saved.decisions, mode: ruleFixes, itemsOf }),
        storedItems: A.map(stored, fieldsOf),
        createdIds: A.map(created, (row) =>
          rowId({ rowNumber: row.rowNumber, part: row.part === 0 ? O.none() : O.some(row.part) })
        ),
        itemsOf,
        suggestions: proposed
      })
      const plan = confirmPlan({ draft: importId, review: current, authors: saved.authors })
      const itemIds = yield* Effect.forEach(
        A.filter(plannedItems(plan), PlannedRow.guards.Ready),
        () => Effect.map(random.uuidV4(), (id) => ItemId.make(id)),
        { concurrency: 1 }
      )
      const audit = yield* lineOf({ actor, action: "ImportedItems" })
      const written = yield* imports.commit(
        ConfirmWrite.make({
          draft: importId,
          fileName: draft.fileName,
          confirm: ConfirmId.make(commandId),
          stamp: O.none(),
          plan,
          itemIds,
          audit,
          expected: draft.revision,
          read: noItemsRead,
          line: LineKept.Enum.WithTheWrite,
          finishedLate: O.none()
        })
      )
      if (!Confirmed.guards.Confirmed(written)) return yield* NotOpen.make({})
      yield* changedOnce(importId)
      return ConfirmTaken.make({
        line: LineKept.Enum.WithTheWrite,
        replacements: A.filterMap(
          A.filter(plan.rows, PlannedRow.guards.Update),
          Filter.fromPredicateOption((row) =>
            O.map(
              A.findFirst(stored, (item) => skuKey(item) === skuKey(row.item)),
              (item) => ConfirmReplacement.make({ row: skipKeyOf(row), itemId: item.id, revision: item.revision })
            )
          )
        )
      })
    },
    Effect.catchTag("NoSuchElementError", () => StorageUnavailable.make({ during: "Read" }))
  )
  // The import as the person who presses holds it: none for a stranger's, or where nobody presses.
  const pressedOn = Effect.fnUntraced(function* (
    importId: ImportId
  ): Effect.fn.Return<O.Option<{ readonly actor: Member; readonly draft: Draft }>, StorageUnavailable> {
    const pressing = yield* Effect.serviceOption(CurrentActor)
    return yield* O.match(pressing, {
      onNone: () => Effect.succeedNone,
      onSome: (actor) =>
        Effect.map(
          imports.find(importId, actor.organizationId),
          O.map((draft) => ({ actor, draft }))
        )
    })
  })
  // Takes back every confirm of the import still in force, in one step.
  const takeBack: ImportCommandsShape["takeBack"] = Effect.fnUntraced(function* ({
    commandId,
    importId
  }): Effect.fn.Return<void, NotImported | StorageUnavailable> {
    const pressed = yield* pressedOn(importId)
    const { confirms } = yield* Ref.get(memory)
    // A press the model accepted is taken when it is sent again, whatever the import did since.
    if (A.some(confirms, (one) => O.exists(one.takeBack, (back) => back.id === commandId))) return
    const inForce = A.filter(confirms, (one) => one.importId === importId && O.isNone(one.takeBack))
    const holding = O.filter(pressed, () => A.isReadonlyArrayNonEmpty(inForce))
    const { actor, draft } = yield* Effect.fromOption(holding).pipe(Effect.mapError(() => NotImported.make({})))
    const audit = yield* lineOf({ actor, action: "TookBackAnImport" })
    yield* imports.takeBack(
      TakeBackWrite.make({
        draft: importId,
        fileName: draft.fileName,
        takeBack: commandId,
        confirms: A.map(inForce, (one) => one.id),
        audit,
        line: LineKept.Enum.WithTheWrite
      })
    )
    yield* changedOnce(importId)
  })
  const heldConfirm: ImportCommandsShape["heldConfirm"] = () => Effect.succeed(ConfirmHeld.cases.NotHeld.make({}))
  const reopen: ImportCommandsShape["reopen"] = Effect.fnUntraced(function* ({ importId }): Effect.fn.Return<void> {
    const id = yield* random.uuidV4()
    const at = yield* DateTime.now
    const actor = yield* Effect.serviceOption(CurrentActor)
    yield* Ref.update(memory, (state) => {
      const closed = A.findFirst(
        state.drafts,
        ({ draft }) => draft.id === importId && !DraftStatus.is.Open(draft.status)
      )
      return O.match(O.all({ actor, closed }), {
        onNone: () => state,
        onSome: ({ actor, closed: { draft } }) =>
          Struct.assign(state, {
            drafts: A.map(state.drafts, (entry) =>
              entry.draft.id === importId
                ? Struct.assign(entry, {
                    draft: Struct.assign(entry.draft, {
                      status: "Open",
                      change: draft.change + 1,
                      revision: draft.revision + 1
                    } as const)
                  })
                : entry
            ),
            activity: A.append(
              state.activity,
              Activity.make({
                id: ActivityId.make(id),
                organizationId: actor.organizationId,
                actorId: actor.id,
                actorName: actor.name,
                agent: O.none(),
                createdAt: at,
                ...reopenedLine({ fileName: draft.fileName, takenBack: DraftStatus.is.TakenBack(draft.status) })
              })
            )
          })
      })
    })
  })
  const remove: ImportCommandsShape["remove"] = Effect.fnUntraced(function* ({
    importId
  }): Effect.fn.Return<void, NotOpen | HasItemsInForce | StorageUnavailable> {
    const pressed = yield* pressedOn(importId)
    const { actor, draft } = yield* Effect.fromOption(pressed).pipe(Effect.mapError(() => NotOpen.make({})))
    const removed = yield* imports.removePastTheModel(draft, actor)
    if (!removed) return yield* HasItemsInForce.make({})
  })
  return ImportCommands.of({
    known,
    confirmInForce,
    press,
    confirm,
    takeBack,
    heldConfirm,
    reopen,
    remove
  })
})

const stageOverTwin = Effect.gen(function* () {
  const imports = yield* ImportStore
  const itemsOf = yield* ItemsOfRow
  const stage: StageUploadShape["stage"] = ({ upload, table, actor }) =>
    imports.finishUpload(upload, actor, needsAtStart({ table, itemsOf }))
  return StageUpload.of({ stage })
})

const uploadsOverTwin = Effect.sync(() => {
  const begun: UploadCommandsShape["begun"] = () => Effect.void
  const discarded: UploadCommandsShape["discarded"] = () => Effect.void
  return UploadCommands.of({ begun, discarded })
})

const resultsOverTwin = Effect.gen(function* () {
  const imports = yield* ImportStore
  const memory = yield* CatalogMemoryRef
  // The import's newest confirm, whether it was taken back since or not.
  const newest = Effect.fnUntraced(function* (asked: {
    readonly importId: string
    readonly organizationId: string
  }): Effect.fn.Return<O.Option<ImportEvent.Confirmed>, StorageUnavailable> {
    const events = yield* imports.history(asked.importId, OrganizationId.make(asked.organizationId))
    return A.last(A.filter(events, ImportEvent.guards.Confirmed))
  })
  const latest: ImportResultStoreShape["latest"] = Effect.fnUntraced(function* (asked): Effect.fn.Return<
    StoredResult,
    StorageUnavailable
  > {
    const organizationId = OrganizationId.make(asked.organizationId)
    const outcomes = yield* imports.outcomes(asked.importId, organizationId)
    const fixed = yield* imports.fixed(asked.importId, organizationId)
    const last = yield* newest(asked)
    return O.match(last, {
      onNone: (): StoredResult => NotConfirmedResult.make({}),
      onSome: (event): StoredResult =>
        WrittenResult.make({
          confirm: event.batchId,
          importedBy: event.by,
          importedAt: event.at,
          outcomes,
          fixed: FixedCounts.make(fixed)
        })
    })
  })
  const outcomes: ImportResultStoreShape["outcomes"] = ({ importId, organizationId, after, take }) =>
    Effect.map(imports.outcomes(importId, OrganizationId.make(organizationId)), (rows) =>
      outcomesPageOf({ rows, after, take })
    )
  // Every event the twin tells is written whole. One it says finished late is stamped two minutes after its press.
  const wroteAt = (event: ImportEvent): O.Option<DateTime.Utc> =>
    event.finishedLate ? event.at.pipe(DateTime.add({ minutes: 2 }), O.some) : O.none()
  const history: ImportResultStoreShape["history"] = Effect.fnUntraced(function* (asked): Effect.fn.Return<
    ReadonlyArray<StoredEvent>,
    StorageUnavailable
  > {
    const events = yield* imports.history(asked.importId, OrganizationId.make(asked.organizationId))
    const { confirms } = yield* Ref.get(memory)
    const takeBackOf = (confirm: string): O.Option<string> =>
      A.findFirst(confirms, (one) => one.id === confirm).pipe(
        O.flatMap((one) => one.takeBack),
        O.map((one) => one.id)
      )
    return A.getSomes(
      A.map(
        events,
        ImportEvent.match({
          Confirmed: (event): O.Option<StoredEvent> =>
            O.some(
              StoredEvent.cases.Confirmed.make({
                confirm: event.batchId,
                by: event.by,
                at: event.at,
                counts: O.some(BatchCounts.make(Struct.pick(event, ["created", "updated", "already", "notImported"]))),
                writtenAt: wroteAt(event)
              })
            ),
          TakenBack: (event): O.Option<StoredEvent> =>
            O.map(takeBackOf(event.batchId), (takeBack) =>
              StoredEvent.cases.TakenBack.make({
                takeBack,
                confirm: event.batchId,
                by: event.by,
                at: event.at,
                counts: O.some(TakeBackCounts.make(Struct.pick(event, ["removed", "restored", "kept"]))),
                finishedAt: wroteAt(event)
              })
            )
        })
      )
    )
  })
  return ImportResultStore.of({ latest, outcomes, history })
})

/** The model's ports over the twins a test already shares: its import store, its suggestions and their state. */
export const modelOverTwin: Layer.Layer<CatalogModelPorts, never, CatalogMemoryRef | ImportStore | SuggestionStore> =
  Layer.mergeAll(
    Layer.effect(ImportCommands, commandsOverTwin),
    Layer.effect(StageUpload, stageOverTwin),
    Layer.effect(UploadCommands, uploadsOverTwin),
    Layer.effect(ImportResultStore, resultsOverTwin),
    TakeBackPreviewStoreMemory
  ).pipe(Layer.provide(SecureRandom.layerWebCrypto))

/** Every port of the catalog in memory, with the model's over them: what a test of the endpoints runs on. */
export const catalogOverTwin: Layer.Layer<CatalogModelPorts | Layer.Success<typeof catalogMemory>> = modelOverTwin.pipe(
  Layer.provideMerge(catalogMemory)
)
