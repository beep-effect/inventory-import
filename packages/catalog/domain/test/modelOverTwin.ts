/**
 * The catalog's model as the endpoints meet it when it holds every import and has written everything it took, for a test
 * that runs them over the import store's twin alone. What it is asked it reads from the twin, and a reopen moves the
 * twin's draft as the model's `DraftRows` does. It keeps no command: a confirm is taken, and a take-back and a removal
 * answer that nothing of the import stands here, so the twin's own writes do them. A test of what the model refuses, of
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
import { CatalogMemoryRef, catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import type { CatalogModelPorts } from "@inventory/catalog-domain/Catalog.ports"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmHeld } from "@inventory/catalog-domain/Confirm/values/ConfirmHeld.value"
import { ConfirmReplacement } from "@inventory/catalog-domain/Confirm/values/ConfirmReplacement.value"
import { reopenedLine } from "@inventory/catalog-domain/Draft/ImportActivity.rules"
import { skipKeyOf } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
import { outcomesPageOf } from "@inventory/catalog-domain/Draft/ImportResult.rules"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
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
import { NotImported } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import { ConfirmTaken } from "@inventory/catalog-domain/Import/values/ConfirmTaken.value"
import { DraftStatus } from "@inventory/catalog-domain/Import/values/DraftStatus.value"
import { LineKept } from "@inventory/catalog-domain/Import/values/LineKept.value"
import { TakeBackHeld } from "@inventory/catalog-domain/Import/values/TakeBackHeld.value"
import { ItemsOfRow } from "@inventory/catalog-domain/Review/ItemsOfRow.reference"
import { carryDecisions, needsAtStart, review, ruleFixes } from "@inventory/catalog-domain/Review/Review.rules"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import type { UploadCommandsShape } from "@inventory/catalog-domain/Upload/UploadCommands.port"
import { UploadCommands } from "@inventory/catalog-domain/Upload/UploadCommands.port"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { Activity } from "@inventory/kernel/Activity"
import { CurrentActor } from "@inventory/kernel/Actor"
import { ActivityId, OrganizationId } from "@inventory/kernel/Ids"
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
  // The stored items the press replaces, as they stand when it is sent: what the model's staged plan names.
  const confirm: ImportCommandsShape["confirm"] = Effect.fnUntraced(
    function* ({ actor, importId }): Effect.fn.Return<ConfirmTaken, StorageUnavailable | Cause.NoSuchElementError> {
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
  const takeBack: ImportCommandsShape["takeBack"] = () => Effect.fail(NotImported.make({}))
  const heldTakenBack: ImportCommandsShape["heldTakenBack"] = () => Effect.succeed(TakeBackHeld.Enum.NotHeld)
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
                    draft: Struct.assign(entry.draft, { status: "Open", revision: draft.revision + 1 } as const)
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
  const remove: ImportCommandsShape["remove"] = () => Effect.fail(NotOpen.make({}))
  return ImportCommands.of({
    known,
    confirmInForce,
    press,
    confirm,
    takeBack,
    heldTakenBack,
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
  const fixed: ImportResultStoreShape["fixed"] = Effect.fnUntraced(function* (asked): Effect.fn.Return<
    O.Option<FixedCounts>,
    StorageUnavailable
  > {
    const counts = yield* imports.fixed(asked.importId, OrganizationId.make(asked.organizationId))
    const last = yield* newest(asked)
    return last.pipe(
      O.filter((event) => event.batchId === asked.confirm),
      O.map(() => FixedCounts.make(counts))
    )
  })
  const outcomes: ImportResultStoreShape["outcomes"] = ({ importId, organizationId, after, take }) =>
    Effect.map(imports.outcomes(importId, OrganizationId.make(organizationId)), (rows) =>
      outcomesPageOf({ rows, after, take })
    )
  // The endpoints read the past of an import from the import store, never from here.
  const history: ImportResultStoreShape["history"] = () => Effect.succeed([])
  return ImportResultStore.of({ latest, fixed, outcomes, history })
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
